import "server-only";
import { sql } from "./db";
import { generateSlots, type HoursRule, type Interval } from "./slots";
import { DAY, HOUR, MIN, fmtDateTime, localDay } from "./time";
import { notify } from "./notifications";

export const BOOKING_DAYS = 21;
export const OPEN_HOUSE_VISIT_MIN = 20;
/** Câte vizionări active poate avea un vizitator (protecție anti-agenți/spam). */
export const MAX_ACTIVE_VIEWINGS = 15;
export const MAX_ROUTE_STOPS = 6;

type Db = typeof sql;

export type ViewingSettings = {
  enabled: boolean;
  slotMinutes: number;
  bufferMinutes: number;
  autoConfirm: boolean;
  minNoticeHours: number;
};
export const DEFAULT_SETTINGS: ViewingSettings = { enabled: true, slotMinutes: 30, bufferMinutes: 0, autoConfirm: false, minNoticeHours: 3 };
/** Propunerea cu care pornește formularul proprietarului: seara în timpul săptămânii, dimineața sâmbăta. */
export const SUGGESTED_HOURS: HoursRule[] = [
  ...[1, 2, 3, 4, 5].map((w) => ({ weekday: w, startMin: 17 * 60 + 30, endMin: 20 * 60 })),
  { weekday: 6, startMin: 10 * 60, endMin: 14 * 60 },
];

export type ViewingConfig = { settings: ViewingSettings; hours: HoursRule[]; blocked: string[]; configured: boolean };

export async function viewingConfig(listingId: string, db: Db = sql): Promise<ViewingConfig> {
  const [[s], hours, blocked] = await Promise.all([
    db<ViewingSettings[]>`select enabled, slot_minutes, buffer_minutes, auto_confirm, min_notice_hours from viewing_settings where listing_id = ${listingId}`,
    db<HoursRule[]>`select weekday, start_min, end_min from viewing_hours where listing_id = ${listingId} order by weekday, start_min`,
    db<{ day: string }[]>`select to_char(day, 'YYYY-MM-DD') as day from viewing_blocked_days where listing_id = ${listingId} and day >= current_date - 1 order by day`,
  ]);
  return { settings: s ?? DEFAULT_SETTINGS, hours: [...hours], blocked: blocked.map((b) => b.day), configured: Boolean(s) };
}

/** Ce are deja proprietarul în calendar (la toate locuințele lui): vizionări și open house-uri. */
async function ownerBusy(db: Db, ownerId: string, from: Date, to: Date): Promise<Interval[]> {
  const rows = await db<{ s: Date; e: Date }[]>`
    select starts_at as s, ends_at as e from viewings
      where owner_id = ${ownerId} and kind = 'slot' and status in ('pending', 'confirmed') and ends_at > ${from} and starts_at < ${to}
    union all
    select starts_at, ends_at from open_houses
      where owner_id = ${ownerId} and status = 'scheduled' and ends_at > ${from} and starts_at < ${to}`;
  return rows.map((r) => ({ start: r.s.getTime(), end: r.e.getTime() }));
}

async function visitorBusy(db: Db, visitorId: string, from: Date, to: Date): Promise<Interval[]> {
  const rows = await db<{ s: Date; e: Date }[]>`
    select starts_at as s, ends_at as e from viewings
    where visitor_id = ${visitorId} and status in ('pending', 'confirmed') and ends_at > ${from} and starts_at < ${to}`;
  return rows.map((r) => ({ start: r.s.getTime(), end: r.e.getTime() }));
}

type ListingInfo = { id: string; ownerId: string; status: string; title: string; propertyId: string };

async function listingInfo(db: Db, listingId: string): Promise<ListingInfo | null> {
  const [l] = await db<ListingInfo[]>`select id, owner_id, status, title, property_id from listings where id = ${listingId}`;
  return l ?? null;
}

/** Intervalele pe care le poate rezerva vizitatorul (sau oricine, dacă visitorId e null). */
export async function freeSlots(
  listingId: string,
  visitorId: string | null,
  opts: { days?: number; now?: number; db?: Db } = {},
): Promise<Interval[]> {
  const db = opts.db ?? sql;
  const now = opts.now ?? Date.now();
  const days = opts.days ?? BOOKING_DAYS;
  const l = await listingInfo(db, listingId);
  if (!l || l.status !== "published") return [];
  const cfg = await viewingConfig(listingId, db);
  if (!cfg.settings.enabled || cfg.hours.length === 0) return [];
  const from = new Date(now - HOUR);
  const to = new Date(now + (days + 1) * DAY);
  const busy = [
    ...(await ownerBusy(db, l.ownerId, from, to)),
    ...(visitorId ? await visitorBusy(db, visitorId, from, to) : []),
  ];
  return generateSlots({
    now,
    days,
    hours: cfg.hours,
    blocked: new Set(cfg.blocked),
    slotMinutes: cfg.settings.slotMinutes,
    bufferMinutes: cfg.settings.bufferMinutes,
    minNoticeHours: cfg.settings.minNoticeHours,
    busy,
  });
}

export type OpenHouse = {
  id: string;
  listingId: string;
  startsAt: Date;
  endsAt: Date;
  capacity: number | null;
  note: string | null;
  status: string;
  taken: number;
  mine: boolean;
};

export async function openHousesFor(listingId: string, visitorId: string | null, includePast = false): Promise<OpenHouse[]> {
  return sql<OpenHouse[]>`
    select o.id, o.listing_id, o.starts_at, o.ends_at, o.capacity, o.note, o.status,
           (select count(*)::int from viewings v where v.open_house_id = o.id and v.status in ('pending', 'confirmed')) as taken,
           exists(select 1 from viewings v where v.open_house_id = o.id and v.visitor_id = ${visitorId} and v.status in ('pending', 'confirmed')) as mine
    from open_houses o
    where o.listing_id = ${listingId} and o.status = 'scheduled'
      ${includePast ? sql`` : sql`and o.ends_at > now()`}
    order by o.starts_at`;
}

export class BookingError extends Error {
  constructor(public code: "inactive" | "own" | "taken" | "full" | "past" | "limit" | "closed" | "already") {
    super(code);
  }
}

export function bookingErrorText(code: BookingError["code"], L: (ro: string, en: string) => string): string {
  return {
    inactive: L("Anunțul nu mai este activ.", "This listing is no longer active."),
    own: L("Acesta e anunțul tău.", "This is your own listing."),
    taken: L("Intervalul tocmai a fost ocupat. Alege altul.", "That time has just been taken. Please pick another."),
    full: L("Nu mai sunt locuri la acest open house.", "This open house is full."),
    past: L("Ora a trecut deja.", "That time has already passed."),
    limit: L(`Ai deja ${MAX_ACTIVE_VIEWINGS} vizionări programate. Anulează din ele ca să rezervi altele.`, `You already have ${MAX_ACTIVE_VIEWINGS} viewings booked. Cancel some to book more.`),
    closed: L("Proprietarul nu primește programări acum.", "The owner is not taking bookings right now."),
    already: L("Ai deja o vizionare programată la această locuință. O poți muta din pagina Vizionări.", "You already have a viewing booked for this home. You can move it on the Viewings page."),
  }[code];
}

async function checkVisitorLimit(db: Db, visitorId: string, adding: number) {
  const [{ n }] = await db<{ n: number }[]>`
    select count(*)::int as n from viewings where visitor_id = ${visitorId} and status in ('pending', 'confirmed') and starts_at > now()`;
  if (n + adding > MAX_ACTIVE_VIEWINGS) throw new BookingError("limit");
}

export type BookedViewing = { id: string; listingId: string; ownerId: string; status: "pending" | "confirmed"; startsAt: Date; endsAt: Date; kind: "slot" | "open_house" };

/**
 * Rezervă un interval. Se rulează într-o tranzacție: blocăm calendarul proprietarului, recalculăm
 * intervalele libere și abia apoi scriem, ca două persoane să nu prindă aceeași oră.
 */
export async function bookSlotTx(
  tx: Db,
  a: { listingId: string; visitorId: string; start: number; routeId?: string | null; note?: string | null; skipLimit?: boolean },
): Promise<BookedViewing> {
  const l = await listingInfo(tx, a.listingId);
  if (!l || l.status !== "published") throw new BookingError("inactive");
  if (l.ownerId === a.visitorId) throw new BookingError("own");
  if (a.start <= Date.now()) throw new BookingError("past");
  if (!a.skipLimit) await checkVisitorLimit(tx, a.visitorId, 1);
  const [dup] = await tx`select 1 from viewings where listing_id = ${l.id} and visitor_id = ${a.visitorId} and status in ('pending', 'confirmed') and ends_at > now()`;
  if (dup) throw new BookingError("already");
  await tx`select pg_advisory_xact_lock(hashtext(${l.ownerId}))`;
  const cfg = await viewingConfig(a.listingId, tx);
  if (!cfg.settings.enabled) throw new BookingError("closed");
  const slots = await freeSlots(a.listingId, a.visitorId, { db: tx });
  const slot = slots.find((s) => s.start === a.start);
  if (!slot) throw new BookingError("taken");
  const status = cfg.settings.autoConfirm ? "confirmed" : "pending";
  const [v] = await tx<BookedViewing[]>`
    insert into viewings (listing_id, owner_id, visitor_id, kind, route_id, starts_at, ends_at, status, note)
    values (${l.id}, ${l.ownerId}, ${a.visitorId}, 'slot', ${a.routeId ?? null}, ${new Date(slot.start)}, ${new Date(slot.end)}, ${status}, ${a.note ?? null})
    returning id, listing_id, owner_id, status, starts_at, ends_at, kind`;
  return v;
}

/** Înscriere la open house (confirmată imediat, cât timp mai sunt locuri). `at` = ora la care vine, dintr-un traseu. */
export async function registerOpenHouseTx(
  tx: Db,
  a: { openHouseId: string; visitorId: string; at?: number; routeId?: string | null; skipLimit?: boolean; listingId?: string },
): Promise<BookedViewing> {
  const [o] = await tx<{ id: string; listingId: string; ownerId: string; startsAt: Date; endsAt: Date; capacity: number | null; status: string; listingStatus: string }[]>`
    select o.id, o.listing_id, o.owner_id, o.starts_at, o.ends_at, o.capacity, o.status, l.status as listing_status
    from open_houses o join listings l on l.id = o.listing_id where o.id = ${a.openHouseId} for update of o`;
  if (!o || o.status !== "scheduled" || o.listingStatus !== "published" || (a.listingId && a.listingId !== o.listingId)) throw new BookingError("inactive");
  if (o.ownerId === a.visitorId) throw new BookingError("own");
  if (o.endsAt.getTime() <= Date.now()) throw new BookingError("past");
  if (!a.skipLimit) await checkVisitorLimit(tx, a.visitorId, 1);
  const [{ n }] = await tx<{ n: number }[]>`
    select count(*)::int as n from viewings where open_house_id = ${o.id} and status in ('pending', 'confirmed')`;
  if (o.capacity != null && n >= o.capacity) throw new BookingError("full");
  const [mine] = await tx`select 1 from viewings where open_house_id = ${o.id} and visitor_id = ${a.visitorId} and status in ('pending', 'confirmed')`;
  if (mine) throw new BookingError("taken");
  const start = Math.max(a.at ?? o.startsAt.getTime(), o.startsAt.getTime(), Date.now());
  const end = a.at ? Math.min(start + OPEN_HOUSE_VISIT_MIN * MIN, o.endsAt.getTime()) : o.endsAt.getTime();
  const [v] = await tx<BookedViewing[]>`
    insert into viewings (listing_id, owner_id, visitor_id, kind, open_house_id, route_id, starts_at, ends_at, status)
    values (${o.listingId}, ${o.ownerId}, ${a.visitorId}, 'open_house', ${o.id}, ${a.routeId ?? null}, ${new Date(start)}, ${new Date(end)}, 'confirmed')
    returning id, listing_id, owner_id, status, starts_at, ends_at, kind`;
  return v;
}

export async function withBooking<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
  return sql.begin((tx) => fn(tx as unknown as Db)) as Promise<T>;
}

// ——— Liste ———

export type ViewingRow = {
  id: string;
  listingId: string;
  listingTitle: string;
  kind: "slot" | "open_house";
  status: "pending" | "confirmed" | "declined" | "cancelled";
  startsAt: Date;
  endsAt: Date;
  routeId: string | null;
  openHouseId: string | null;
  note: string | null;
  openHouseNote: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  otherName: string;
  conversationId: string | null;
  address: string;
  county: string;
  locality: string | null;
  sector: string | null;
  propertyId: string;
  lat: number | null;
  lng: number | null;
  geocodeStatus: string | null;
  coverId: string | null;
};

const viewingSelect = (userCol: "visitor_id" | "owner_id", userId: string, past: boolean) => sql<ViewingRow[]>`
  select v.id, v.listing_id, l.title as listing_title, v.kind, v.status, v.starts_at, v.ends_at, v.route_id, v.open_house_id,
         v.note, (select oh.note from open_houses oh where oh.id = v.open_house_id) as open_house_note, v.cancel_reason, v.cancelled_by,
         split_part(${userCol === "visitor_id" ? sql`o.full_name` : sql`vis.full_name`}, ' ', 1) as other_name,
         (select c.id from conversations c where c.listing_id = v.listing_id and c.buyer_id = v.visitor_id) as conversation_id,
         p.address, p.county, p.locality, p.sector, p.id as property_id, p.lat, p.lng, p.geocode_status,
         (select ph.id from listing_photos ph where ph.listing_id = l.id order by position limit 1) as cover_id
  from viewings v
  join listings l on l.id = v.listing_id
  join properties p on p.id = l.property_id
  join users o on o.id = v.owner_id
  join users vis on vis.id = v.visitor_id
  where ${userCol === "visitor_id" ? sql`v.visitor_id` : sql`v.owner_id`} = ${userId}
    ${past
      ? sql`and (v.ends_at <= now() or v.status in ('declined', 'cancelled')) and v.starts_at > now() - interval '60 days'`
      : sql`and v.ends_at > now() and v.status in ('pending', 'confirmed')`}
  order by v.starts_at ${past ? sql`desc` : sql`asc`}
  limit 100`;

export const visitorViewings = (userId: string, past = false) => viewingSelect("visitor_id", userId, past);
export const ownerViewings = (userId: string, past = false) => viewingSelect("owner_id", userId, past);

/** La open house înscrierea e automată, deci adresa exactă apare abia cu o zi înainte. */
export const OPEN_HOUSE_ADDRESS_HOURS = 24;

/**
 * Adresa exactă se vede doar după confirmare, și doar de cei doi.
 * Open house: abia cu 24 de ore înainte, ca o înscriere să nu fie o cale de a colecta adrese.
 */
export const canSeeAddress = (v: { status: string; kind: string; startsAt: Date }, now = Date.now()) =>
  v.status === "confirmed" && (v.kind !== "open_house" || v.startsAt.getTime() - now <= OPEN_HOUSE_ADDRESS_HOURS * HOUR);

// ——— Notificări ———

const fmtBoth = (d: Date) => ({ ro: fmtDateTime(d, "ro"), en: fmtDateTime(d, "en") });

type ViewingInfo = {
  id: string; status: string; kind: string; startsAt: Date; endsAt: Date; listingTitle: string; listingId: string;
  ownerId: string; visitorId: string; ownerFirst: string; visitorFirst: string; address: string;
  locality: string | null; sector: string | null; county: string; cancelReason: string | null;
};

async function viewingInfo(id: string): Promise<ViewingInfo | null> {
  const [v] = await sql<ViewingInfo[]>`
    select v.id, v.status, v.kind, v.starts_at, v.ends_at, l.title as listing_title, l.id as listing_id, v.owner_id, v.visitor_id,
           split_part(o.full_name, ' ', 1) as owner_first, split_part(vis.full_name, ' ', 1) as visitor_first,
           p.address, p.locality, p.sector, p.county, v.cancel_reason
    from viewings v join listings l on l.id = v.listing_id join properties p on p.id = l.property_id
    join users o on o.id = v.owner_id join users vis on vis.id = v.visitor_id
    where v.id = ${id}`;
  return v ?? null;
}

const fullAddress = (v: { address: string; sector: string | null; locality: string | null; county: string }) =>
  [v.address, v.sector, v.locality && v.locality !== v.county ? v.locality : null, v.county].filter(Boolean).join(", ");

/** După o rezervare nouă: proprietarul află imediat; vizitatorul primește confirmarea cu adresa. */
export async function notifyBooked(ids: string[], opts: { visitorSummary?: boolean } = {}) {
  const infos = (await Promise.all(ids.map(viewingInfo))).filter(Boolean) as ViewingInfo[];
  for (const v of infos) {
    const t = fmtBoth(v.startsAt);
    if (v.kind === "open_house") {
      await notify(v.ownerId, {
        kind: "open_house.inscriere",
        ro: { title: `Înscriere la open house: ${v.listingTitle}`, body: `${v.visitorFirst} vine la open house (${t.ro}).` },
        en: { title: `Open house sign-up: ${v.listingTitle}`, body: `${v.visitorFirst} is coming to the open house (${t.en}).` },
        link: "/vizionari?rol=proprietar",
        email: false,
      });
    } else if (v.status === "pending") {
      await notify(v.ownerId, {
        kind: "vizionare.cerere",
        ro: { title: `Cerere de vizionare: ${v.listingTitle}`, body: `${v.visitorFirst} vrea să vină ${t.ro}. Acceptă sau refuză din pagina Vizionări.` },
        en: { title: `Viewing request: ${v.listingTitle}`, body: `${v.visitorFirst} would like to come on ${t.en}. Accept or decline it on the Viewings page.` },
        link: "/vizionari?rol=proprietar",
      });
    } else {
      await notify(v.ownerId, {
        kind: "vizionare.noua",
        ro: { title: `Vizionare programată: ${v.listingTitle}`, body: `${v.visitorFirst} vine la vizionare ${t.ro}.` },
        en: { title: `Viewing booked: ${v.listingTitle}`, body: `${v.visitorFirst} is coming for a viewing on ${t.en}.` },
        link: "/vizionari?rol=proprietar",
      });
    }
  }
  if (!infos.length) return;
  const visitorId = infos[0].visitorId;
  const line = (v: ViewingInfo, lang: "ro" | "en") =>
    `• ${fmtBoth(v.startsAt)[lang]} · ${v.listingTitle}${
      canSeeAddress(v)
        ? ` · ${fullAddress(v)}`
        : v.status === "confirmed"
          ? lang === "ro" ? " · adresa exactă vine cu o zi înainte" : " · the exact address comes a day before"
          : lang === "ro" ? " · așteaptă confirmarea proprietarului" : " · waiting for the owner to confirm"
    }`;
  if (opts.visitorSummary || infos.length > 1) {
    await notify(visitorId, {
      kind: "traseu.programat",
      ro: { title: `Traseul tău de vizionări (${infos.length})`, body: ["Am programat vizionările în ordinea cu cel mai puțin drum:", ...infos.map((v) => line(v, "ro"))].join("\n") },
      en: { title: `Your viewing route (${infos.length})`, body: ["Your viewings are booked in the order with the least travel:", ...infos.map((v) => line(v, "en"))].join("\n") },
      link: "/vizionari",
    });
    return;
  }
  const v = infos[0];
  const t = fmtBoth(v.startsAt);
  await notify(visitorId, canSeeAddress(v)
    ? {
        kind: "vizionare.confirmata",
        ro: { title: `Vizionare confirmată: ${v.listingTitle}`, body: `Te așteaptă ${v.ownerFirst} ${t.ro}.\nAdresa: ${fullAddress(v)}` },
        en: { title: `Viewing confirmed: ${v.listingTitle}`, body: `${v.ownerFirst} expects you on ${t.en}.\nAddress: ${fullAddress(v)}` },
        link: "/vizionari",
      }
    : v.status === "confirmed"
      ? {
          kind: "open_house.confirmat",
          ro: { title: `Ești înscris: ${v.listingTitle}`, body: `Open house ${t.ro}. Adresa exactă o primești cu o zi înainte.` },
          en: { title: `You are signed up: ${v.listingTitle}`, body: `Open house on ${t.en}. You will get the exact address a day before.` },
          link: "/vizionari",
        }
    : {
        kind: "vizionare.trimisa",
        ro: { title: `Cerere trimisă: ${v.listingTitle}`, body: `Ai cerut vizionarea de ${t.ro}. Primești adresa când confirmă proprietarul.` },
        en: { title: `Request sent: ${v.listingTitle}`, body: `You asked for a viewing on ${t.en}. You will get the address once the owner confirms.` },
        link: "/vizionari",
        email: false,
      });
}

export async function notifyDecision(id: string) {
  const v = await viewingInfo(id);
  if (!v) return;
  const t = fmtBoth(v.startsAt);
  await notify(v.visitorId, v.status === "confirmed"
    ? {
        kind: "vizionare.confirmata",
        ro: { title: `Vizionare confirmată: ${v.listingTitle}`, body: `${v.ownerFirst} a confirmat vizionarea de ${t.ro}.\nAdresa: ${fullAddress(v)}` },
        en: { title: `Viewing confirmed: ${v.listingTitle}`, body: `${v.ownerFirst} confirmed the viewing on ${t.en}.\nAddress: ${fullAddress(v)}` },
        link: "/vizionari",
      }
    : {
        kind: "vizionare.refuzata",
        ro: { title: `Vizionare refuzată: ${v.listingTitle}`, body: `${v.ownerFirst} nu poate ${t.ro}.${v.cancelReason ? ` Motiv: ${v.cancelReason}` : ""} Alege altă oră din anunț.` },
        en: { title: `Viewing declined: ${v.listingTitle}`, body: `${v.ownerFirst} can't make it on ${t.en}.${v.cancelReason ? ` Reason: ${v.cancelReason}` : ""} Pick another time on the listing.` },
        link: `/anunturi/${v.listingId}`,
      });
}

export async function notifyCancelled(id: string, byUserId: string, rescheduledTo?: Date) {
  const v = await viewingInfo(id);
  if (!v) return;
  const t = fmtBoth(v.startsAt);
  const toOwner = byUserId === v.visitorId;
  const target = toOwner ? v.ownerId : v.visitorId;
  const who = toOwner ? v.visitorFirst : v.ownerFirst;
  const reason = v.cancelReason && !rescheduledTo ? v.cancelReason : null;
  if (rescheduledTo) {
    const n = fmtBoth(rescheduledTo);
    await notify(target, {
      kind: "vizionare.reprogramata",
      ro: { title: `Vizionare mutată: ${v.listingTitle}`, body: `${who} a mutat vizionarea de ${t.ro} pe ${n.ro}.` },
      en: { title: `Viewing moved: ${v.listingTitle}`, body: `${who} moved the viewing from ${t.en} to ${n.en}.` },
      link: toOwner ? "/vizionari?rol=proprietar" : "/vizionari",
    });
    return;
  }
  await notify(target, {
    kind: "vizionare.anulata",
    ro: { title: `Vizionare anulată: ${v.listingTitle}`, body: `${who} a anulat vizionarea de ${t.ro}.${reason ? ` Motiv: ${reason}` : ""}` },
    en: { title: `Viewing cancelled: ${v.listingTitle}`, body: `${who} cancelled the viewing on ${t.en}.${reason ? ` Reason: ${reason}` : ""}` },
    link: toOwner ? "/vizionari?rol=proprietar" : `/anunturi/${v.listingId}`,
  });
}

// ——— Remindere ———

let lastRun = 0;

/**
 * Trimite reamintirile scadente: cu o zi înainte și cu 2 ore înainte, ambelor părți.
 * Se poate apela oricât de des: fiecare reamintire pleacă o singură dată.
 * Rulează din /api/cron/vizionari (apelat din oră în oră) și, rar, la vizitele pe site.
 */
export async function runReminders(opts: { throttleMs?: number } = {}): Promise<{ day: number; hour: number }> {
  if (opts.throttleMs && Date.now() - lastRun < opts.throttleMs) return { day: 0, hour: 0 };
  lastRun = Date.now();
  // Reamintirea de o zi nu are sens dacă programarea s-a făcut chiar în ultimele 24 de ore.
  const dayDue = await sql<{ id: string }[]>`
    update viewings set reminded_day_at = now()
    where status = 'confirmed' and reminded_day_at is null
      and starts_at > now() and starts_at <= now() + interval '24 hours'
      and created_at <= starts_at - interval '24 hours'
    returning id`;
  const hourDue = await sql<{ id: string }[]>`
    update viewings set reminded_hour_at = now()
    where status = 'confirmed' and reminded_hour_at is null
      and starts_at > now() and starts_at <= now() + interval '2 hours'
      and created_at <= starts_at - interval '2 hours'
    returning id`;
  for (const [rows, soon] of [[dayDue, false], [hourDue, true]] as const) {
    for (const { id } of rows) {
      const v = await viewingInfo(id);
      if (!v) continue;
      const t = fmtBoth(v.startsAt);
      const when = soon ? { ro: "în curând", en: "soon" } : { ro: "mâine", en: "tomorrow" };
      await notify(v.visitorId, {
        kind: "vizionare.reamintire",
        ro: { title: `Reamintire: vizionare ${when.ro}`, body: `${v.listingTitle}\n${t.ro}\nAdresa: ${fullAddress(v)}\nDacă nu mai poți ajunge, anulează din pagina Vizionări.` },
        en: { title: `Reminder: viewing ${when.en}`, body: `${v.listingTitle}\n${t.en}\nAddress: ${fullAddress(v)}\nIf you can't make it, cancel it on the Viewings page.` },
        link: "/vizionari",
      });
      // La open house proprietarul nu primește câte un mesaj pentru fiecare vizitator.
      if (v.kind === "slot") {
        await notify(v.ownerId, {
          kind: "vizionare.reamintire",
          ro: { title: `Reamintire: vizionare ${when.ro}`, body: `${v.visitorFirst} vine la ${v.listingTitle}, ${t.ro}.` },
          en: { title: `Reminder: viewing ${when.en}`, body: `${v.visitorFirst} is coming to ${v.listingTitle}, ${t.en}.` },
          link: "/vizionari?rol=proprietar",
        });
      }
    }
  }
  return { day: dayDue.length, hour: hourDue.length };
}

/** Pentru afișare: intervalele libere grupate pe zile. */
export function groupByDay(slots: Interval[]): { day: string; slots: Interval[] }[] {
  const out = new Map<string, Interval[]>();
  for (const s of slots) {
    const d = localDay(s.start);
    if (!out.has(d)) out.set(d, []);
    out.get(d)!.push(s);
  }
  return [...out.entries()].map(([day, s]) => ({ day, slots: s }));
}
