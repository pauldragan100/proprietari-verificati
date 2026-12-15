"use server";

import { after } from "next/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { audit, emailBlock, getCurrentUser, requireUser } from "@/lib/auth";
import { getL } from "@/lib/locale";
import type { FormState } from "@/components/form";
import { notify } from "@/lib/notifications";
import {
  BookingError,
  bookingErrorText,
  bookSlotTx,
  MAX_ACTIVE_VIEWINGS,
  MAX_ROUTE_STOPS,
  notifyBooked,
  notifyCancelled,
  notifyDecision,
  registerOpenHouseTx,
  withBooking,
  type BookedViewing,
} from "@/lib/viewings";
import { DAY, HOUR, fmtDateTime, isDay, localDay, localToUtc, parseHm } from "@/lib/time";
import { propertyPoint } from "@/lib/geo-route";
import { readRouteBasket, ROUTE_COOKIE } from "@/lib/route";

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);

function refresh() {
  revalidatePath("/vizionari");
  revalidatePath("/anunturi/[id]", "page");
}

// ——— Vizitator ———

/** Rezervă un interval liber. Cu `replaceId`, mută o vizionare existentă (reprogramare). */
export async function bookSlot(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await getCurrentUser();
  if (!user) return { error: L("Intră în cont ca să programezi o vizionare.", "Log in to book a viewing.") };
  const mustConfirm = emailBlock(user, L);
  if (mustConfirm) return { error: mustConfirm };
  const listingId = data.get("listingId");
  const start = Number(data.get("start"));
  const replaceId = data.get("replaceId");
  const note = String(data.get("note") ?? "").trim().slice(0, 500) || null;
  if (!isId(listingId) || !Number.isFinite(start)) return { error: L("Alege o oră.", "Pick a time.") };
  let booked: BookedViewing;
  try {
    booked = await withBooking(async (tx) => {
      if (isId(replaceId)) {
        const [old] = await tx`
          update viewings set status = 'cancelled', cancelled_by = ${user.id}, cancel_reason = 'reprogramată', updated_at = now()
          where id = ${replaceId} and visitor_id = ${user.id} and listing_id = ${listingId}
            and status in ('pending', 'confirmed') and kind = 'slot' and starts_at > now()
          returning id`;
        if (!old) throw new BookingError("past");
      }
      return bookSlotTx(tx, { listingId, visitorId: user.id, start, note, skipLimit: isId(replaceId) });
    });
  } catch (e) {
    if (e instanceof BookingError) return { error: bookingErrorText(e.code, L) };
    throw e;
  }
  await audit(user.id, isId(replaceId) ? "vizionare.mutata" : "vizionare.rezervata", booked.id);
  after(async () => {
    if (isId(replaceId)) await notifyCancelled(replaceId, user.id, booked.startsAt);
    else await notifyBooked([booked.id]);
  });
  refresh();
  redirect(`/vizionari?ok=${booked.status === "confirmed" ? "confirmata" : "trimisa"}`);
}

export async function joinOpenHouse(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await getCurrentUser();
  if (!user) return { error: L("Intră în cont ca să te înscrii.", "Log in to sign up.") };
  const mustConfirm = emailBlock(user, L);
  if (mustConfirm) return { error: mustConfirm };
  const id = data.get("openHouseId");
  if (!isId(id)) return { error: L("Open house inexistent.", "Open house not found.") };
  let booked: BookedViewing;
  try {
    booked = await withBooking((tx) => registerOpenHouseTx(tx, { openHouseId: id, visitorId: user.id }));
  } catch (e) {
    if (e instanceof BookingError) return { error: bookingErrorText(e.code, L) };
    throw e;
  }
  await audit(user.id, "open_house.inscriere", id);
  after(() => notifyBooked([booked.id]));
  refresh();
  redirect("/vizionari?ok=open_house");
}

/** Anulare de către oricare dintre cei doi. */
export async function cancelViewing(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await requireUser();
  const id = data.get("id");
  const reason = String(data.get("reason") ?? "").trim().slice(0, 300) || null;
  if (!isId(id)) return { error: L("Vizionare inexistentă.", "Viewing not found.") };
  const [v] = await sql<{ id: string }[]>`
    update viewings set status = 'cancelled', cancelled_by = ${user.id}, cancel_reason = ${reason}, updated_at = now()
    where id = ${id} and (visitor_id = ${user.id} or owner_id = ${user.id})
      and status in ('pending', 'confirmed') and ends_at > now()
    returning id`;
  if (!v) return { error: L("Vizionarea nu mai poate fi anulată.", "This viewing can no longer be cancelled.") };
  await audit(user.id, "vizionare.anulata", id);
  after(() => notifyCancelled(id, user.id));
  refresh();
  return { ok: L("Vizionarea a fost anulată. Celălalt a fost anunțat.", "The viewing was cancelled and the other person has been told.") };
}

// ——— Proprietar ———

export async function decideViewing(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await requireUser();
  const id = data.get("id");
  const accept = data.get("decision") === "accept";
  const reason = String(data.get("reason") ?? "").trim().slice(0, 300) || null;
  if (!isId(id)) return { error: L("Vizionare inexistentă.", "Viewing not found.") };
  const [v] = await sql<{ id: string }[]>`
    update viewings set status = ${accept ? "confirmed" : "declined"}, cancel_reason = ${accept ? null : reason},
           cancelled_by = ${accept ? null : user.id}, updated_at = now()
    where id = ${id} and owner_id = ${user.id} and status = 'pending' and starts_at > now()
    returning id`;
  if (!v) return { error: L("Cererea nu mai este activă.", "This request is no longer open.") };
  await audit(user.id, accept ? "vizionare.acceptata" : "vizionare.refuzata", id);
  after(() => notifyDecision(id));
  refresh();
  return { ok: accept ? L("Confirmată. Vizitatorul a primit adresa.", "Confirmed. The visitor now has the address.") : L("Refuzată. Vizitatorul a fost anunțat.", "Declined. The visitor has been told.") };
}

async function ownListing(userId: string, listingId: unknown) {
  if (!isId(listingId)) return null;
  const [l] = await sql<{ id: string; title: string; propertyId: string }[]>`
    select id, title, property_id from listings where id = ${listingId} and owner_id = ${userId} and status <> 'removed'`;
  return l ?? null;
}

export async function saveViewingSettings(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await requireUser(["owner", "admin"]);
  const l = await ownListing(user.id, data.get("listingId"));
  if (!l) return { error: L("Anunț inexistent.", "Listing not found.") };

  const slotMinutes = Number(data.get("slotMinutes"));
  const bufferMinutes = Number(data.get("bufferMinutes"));
  const minNoticeHours = Number(data.get("minNoticeHours"));
  if (![15, 20, 30, 45, 60].includes(slotMinutes)) return { error: L("Durata vizionării nu e validă.", "Invalid viewing length.") };
  if (![0, 5, 10, 15, 30].includes(bufferMinutes)) return { error: L("Pauza nu e validă.", "Invalid break.") };
  if (![0, 1, 2, 3, 6, 12, 24, 48].includes(minNoticeHours)) return { error: L("Preavizul nu e valid.", "Invalid notice.") };

  const hours: { weekday: number; startMin: number; endMin: number }[] = [];
  for (let w = 1; w <= 7; w++) {
    if (data.get(`on_${w}`) !== "on") continue;
    for (const k of ["", "2"]) {
      const fromRaw = data.get(`from${k}_${w}`);
      const toRaw = data.get(`to${k}_${w}`);
      if (k === "2" && !fromRaw && !toRaw) continue;
      const a = parseHm(fromRaw);
      const b = parseHm(toRaw);
      if (a == null || b == null || b <= a) return { error: L("Verifică orele: „până la” trebuie să fie după „de la”.", "Check the times: “to” must be after “from”.") };
      if (b - a < slotMinutes) return { error: L("Un interval e mai scurt decât o vizionare.", "One window is shorter than a viewing.") };
      hours.push({ weekday: w, startMin: a, endMin: b });
    }
  }
  const blockAdd = data.get("blockAdd");
  const unblock = data.getAll("unblock").filter(isDay);
  const enabled = data.get("enabled") === "on";
  const autoConfirm = data.get("autoConfirm") === "on";

  await sql.begin(async (tx) => {
    await tx`
      insert into viewing_settings (listing_id, enabled, slot_minutes, buffer_minutes, auto_confirm, min_notice_hours)
      values (${l.id}, ${enabled}, ${slotMinutes}, ${bufferMinutes}, ${autoConfirm}, ${minNoticeHours})
      on conflict (listing_id) do update set enabled = excluded.enabled, slot_minutes = excluded.slot_minutes,
        buffer_minutes = excluded.buffer_minutes, auto_confirm = excluded.auto_confirm,
        min_notice_hours = excluded.min_notice_hours, updated_at = now()`;
    await tx`delete from viewing_hours where listing_id = ${l.id}`;
    for (const h of hours)
      await tx`insert into viewing_hours (listing_id, weekday, start_min, end_min) values (${l.id}, ${h.weekday}, ${h.startMin}, ${h.endMin})`;
    if (isDay(blockAdd)) await tx`insert into viewing_blocked_days (listing_id, day) values (${l.id}, ${blockAdd}) on conflict do nothing`;
    if (unblock.length) await tx`delete from viewing_blocked_days where listing_id = ${l.id} and day = any(${unblock}::date[])`;
  });
  await audit(user.id, "vizionari.setari", l.id);
  // Coordonatele pentru trasee se calculează din timp, nu la prima căutare.
  after(() => propertyPoint(l.propertyId).catch(() => undefined));
  revalidatePath(`/proprietar/anunt/${l.id}/vizionari`);
  revalidatePath(`/anunturi/${l.id}`);
  return {
    ok: hours.length
      ? L("Salvat. Cumpărătorii pot rezerva acum singuri orele libere.", "Saved. Buyers can now book free times themselves.")
      : L("Salvat. Nu ai nicio zi bifată, deci nu se pot face rezervări.", "Saved. No days are ticked, so nobody can book."),
  };
}

export async function createOpenHouse(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await requireUser(["owner", "admin"]);
  const l = await ownListing(user.id, data.get("listingId"));
  if (!l) return { error: L("Anunț inexistent.", "Listing not found.") };
  const day = data.get("day");
  const from = parseHm(data.get("from"));
  const to = parseHm(data.get("to"));
  const capRaw = String(data.get("capacity") ?? "").trim();
  const capacity = capRaw ? Number(capRaw) : null;
  const note = String(data.get("note") ?? "").trim().slice(0, 500) || null;
  if (!isDay(day) || from == null || to == null || to <= from) return { error: L("Alege ziua și intervalul orar.", "Pick the day and time window.") };
  if (to - from > 6 * 60) return { error: L("Un open house durează cel mult 6 ore.", "An open house can last at most 6 hours.") };
  if (capacity != null && (!Number.isInteger(capacity) || capacity < 1 || capacity > 500)) return { error: L("Numărul de locuri nu e valid.", "Invalid number of places.") };
  const startsAt = localToUtc(day, from);
  const endsAt = localToUtc(day, to);
  if (startsAt.getTime() < Date.now() + HOUR) return { error: L("Alege o oră din viitor (cel puțin peste o oră).", "Pick a future time (at least an hour from now).") };
  if (startsAt.getTime() > Date.now() + 90 * DAY) return { error: L("Cel mult 90 de zile înainte.", "At most 90 days ahead.") };

  const [clash] = await sql`
    select 1 from viewings where owner_id = ${user.id} and kind = 'slot' and status in ('pending', 'confirmed')
      and starts_at < ${endsAt} and ends_at > ${startsAt}
    union all
    select 1 from open_houses where owner_id = ${user.id} and status = 'scheduled' and starts_at < ${endsAt} and ends_at > ${startsAt}`;
  if (clash) return { error: L("Ai deja o vizionare sau un open house în acest interval.", "You already have a viewing or open house at that time.") };

  const [o] = await sql<{ id: string }[]>`
    insert into open_houses (listing_id, owner_id, starts_at, ends_at, capacity, note)
    values (${l.id}, ${user.id}, ${startsAt}, ${endsAt}, ${capacity}, ${note}) returning id`;
  await audit(user.id, "open_house.creat", o.id);
  // Cei care au salvat anunțul la favorite află primii.
  after(async () => {
    const fans = await sql<{ userId: string }[]>`select user_id from favorites where listing_id = ${l.id} and user_id <> ${user.id}`;
    for (const f of fans)
      await notify(f.userId, {
        kind: "open_house.nou",
        ro: { title: `Open house: ${l.title}`, body: `Proprietarul organizează un open house ${fmtDateTime(startsAt, "ro")}. Înscrie-te din anunț.` },
        en: { title: `Open house: ${l.title}`, body: `The owner is holding an open house on ${fmtDateTime(startsAt, "en")}. Sign up on the listing.` },
        link: `/anunturi/${l.id}`,
      });
  });
  revalidatePath(`/proprietar/anunt/${l.id}/vizionari`);
  revalidatePath(`/anunturi/${l.id}`);
  return { ok: L("Open house creat. Apare în anunț, iar cei care l-au salvat au fost anunțați.", "Open house created. It shows on the listing and people who saved it have been told.") };
}

export async function cancelOpenHouse(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await requireUser(["owner", "admin"]);
  const id = data.get("id");
  if (!isId(id)) return { error: L("Open house inexistent.", "Open house not found.") };
  const [o] = await sql<{ id: string; listingId: string; startsAt: Date; title: string }[]>`
    update open_houses o set status = 'cancelled' from listings l
    where o.id = ${id} and o.owner_id = ${user.id} and o.status = 'scheduled' and l.id = o.listing_id
    returning o.id, o.listing_id, o.starts_at, l.title`;
  if (!o) return { error: L("Open house-ul nu mai e activ.", "This open house is no longer active.") };
  const visitors = await sql<{ visitorId: string }[]>`
    update viewings set status = 'cancelled', cancelled_by = ${user.id}, cancel_reason = 'open house anulat', updated_at = now()
    where open_house_id = ${o.id} and status in ('pending', 'confirmed') returning visitor_id`;
  await audit(user.id, "open_house.anulat", o.id);
  after(async () => {
    for (const v of visitors)
      await notify(v.visitorId, {
        kind: "open_house.anulat",
        ro: { title: `Open house anulat: ${o.title}`, body: `Open house-ul de ${fmtDateTime(o.startsAt, "ro")} a fost anulat. Poți rezerva o vizionare individuală din anunț.` },
        en: { title: `Open house cancelled: ${o.title}`, body: `The open house on ${fmtDateTime(o.startsAt, "en")} was cancelled. You can book an individual viewing on the listing.` },
        link: `/anunturi/${o.listingId}`,
      });
  });
  revalidatePath(`/proprietar/anunt/${o.listingId}/vizionari`);
  refresh();
  return { ok: L(`Anulat. ${visitors.length} vizitatori au fost anunțați.`, `Cancelled. ${visitors.length} visitors have been told.`) };
}

// ——— Traseu ———

const readRoute = readRouteBasket;

async function writeRoute(ids: string[]) {
  (await cookies()).set(ROUTE_COOKIE, ids.join(","), { path: "/", maxAge: 60 * 60 * 24 * 30, sameSite: "lax", httpOnly: true });
}

export async function toggleRouteStop(data: FormData) {
  const id = data.get("listingId");
  if (!isId(id)) return;
  const ids = await readRoute();
  const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(0, MAX_ROUTE_STOPS);
  await writeRoute(next);
  revalidatePath("/vizionari/traseu");
  revalidatePath(`/anunturi/${id}`);
  if (data.get("go") === "1") redirect("/vizionari/traseu");
}

export async function clearRoute() {
  await writeRoute([]);
  revalidatePath("/vizionari/traseu");
}

type PostedStop = { id: string; start: number; oh?: string; t?: number };

/** Programează tot traseul propus, într-o singură tranzacție: ori toate vizionările, ori niciuna. */
export async function bookRoute(_: FormState, data: FormData): Promise<FormState> {
  const L = await getL();
  const user = await getCurrentUser();
  if (!user) return { error: L("Intră în cont ca să programezi traseul.", "Log in to book the route.") };
  const mustConfirm = emailBlock(user, L);
  if (mustConfirm) return { error: mustConfirm };
  const day = data.get("day");
  const mode = data.get("mode") === "pe_jos" ? "pe_jos" : "masina";
  let stops: PostedStop[];
  try {
    stops = JSON.parse(String(data.get("stops")));
  } catch {
    return { error: L("Traseul nu e valid.", "Invalid route.") };
  }
  const basket = await readRoute();
  if (
    !isDay(day) || !Array.isArray(stops) || stops.length === 0 || stops.length > MAX_ROUTE_STOPS ||
    stops.some((s) => !isId(s.id) || !basket.includes(s.id) || !Number.isFinite(s.start) || localDay(s.start) !== day || (s.oh && !isId(s.oh)) || (s.t != null && !Number.isFinite(s.t)))
  )
    return { error: L("Traseul nu e valid. Reîncarcă pagina.", "Invalid route. Please reload the page.") };

  let booked: BookedViewing[];
  try {
    booked = await withBooking(async (tx) => {
      const [{ n }] = await tx<{ n: number }[]>`
        select count(*)::int as n from viewings where visitor_id = ${user.id} and status in ('pending', 'confirmed') and starts_at > now()`;
      if (n + stops.length > MAX_ACTIVE_VIEWINGS) throw new BookingError("limit");
      const [r] = await tx<{ id: string }[]>`
        insert into viewing_routes (visitor_id, day, travel_mode, plan) values (${user.id}, ${day}, ${mode}, ${tx.json(stops as never)}) returning id`;
      const out: BookedViewing[] = [];
      for (const s of stops)
        out.push(
          s.oh
            ? await registerOpenHouseTx(tx, { openHouseId: s.oh, listingId: s.id, visitorId: user.id, at: s.start, routeId: r.id, skipLimit: true })
            : await bookSlotTx(tx, { listingId: s.id, visitorId: user.id, start: s.start, routeId: r.id, skipLimit: true }),
        );
      return out;
    });
  } catch (e) {
    if (e instanceof BookingError)
      return {
        error:
          e.code === "taken" || e.code === "full"
            ? L("Între timp cineva a ocupat una dintre ore. Reîncarcă pagina pentru un traseu nou.", "Someone has just taken one of the times. Reload the page for a new route.")
            : bookingErrorText(e.code, L),
      };
    throw e;
  }
  await audit(user.id, "traseu.programat", booked[0]?.id, { n: booked.length });
  await writeRoute(basket.filter((id) => !stops.some((s) => s.id === id)));
  after(() => notifyBooked(booked.map((b) => b.id), { visitorSummary: true }));
  refresh();
  redirect("/vizionari?ok=traseu");
}
