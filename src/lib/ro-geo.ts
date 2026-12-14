// Județele României (plus Municipiul București), cu reședința și coordonatele aproximative ale acesteia.
// Folosite la formulare, filtre și pe hartă (poziții aproximative, niciodată adresa exactă).

export type County = { name: string; seat: string; lat: number; lng: number };

export const BUCURESTI = "București";

export const COUNTIES: County[] = [
  { name: "Alba", seat: "Alba Iulia", lat: 46.07, lng: 23.58 },
  { name: "Arad", seat: "Arad", lat: 46.18, lng: 21.31 },
  { name: "Argeș", seat: "Pitești", lat: 44.86, lng: 24.87 },
  { name: "Bacău", seat: "Bacău", lat: 46.57, lng: 26.91 },
  { name: "Bihor", seat: "Oradea", lat: 47.07, lng: 21.93 },
  { name: "Bistrița-Năsăud", seat: "Bistrița", lat: 47.13, lng: 24.49 },
  { name: "Botoșani", seat: "Botoșani", lat: 47.75, lng: 26.67 },
  { name: "Brăila", seat: "Brăila", lat: 45.27, lng: 27.96 },
  { name: "Brașov", seat: "Brașov", lat: 45.65, lng: 25.61 },
  { name: BUCURESTI, seat: BUCURESTI, lat: 44.436, lng: 26.1 },
  { name: "Buzău", seat: "Buzău", lat: 45.15, lng: 26.82 },
  { name: "Călărași", seat: "Călărași", lat: 44.2, lng: 27.33 },
  { name: "Caraș-Severin", seat: "Reșița", lat: 45.3, lng: 21.89 },
  { name: "Cluj", seat: "Cluj-Napoca", lat: 46.77, lng: 23.59 },
  { name: "Constanța", seat: "Constanța", lat: 44.18, lng: 28.63 },
  { name: "Covasna", seat: "Sfântu Gheorghe", lat: 45.86, lng: 25.79 },
  { name: "Dâmbovița", seat: "Târgoviște", lat: 44.93, lng: 25.46 },
  { name: "Dolj", seat: "Craiova", lat: 44.32, lng: 23.8 },
  { name: "Galați", seat: "Galați", lat: 45.44, lng: 28.05 },
  { name: "Giurgiu", seat: "Giurgiu", lat: 43.9, lng: 25.97 },
  { name: "Gorj", seat: "Târgu Jiu", lat: 45.04, lng: 23.27 },
  { name: "Harghita", seat: "Miercurea Ciuc", lat: 46.36, lng: 25.8 },
  { name: "Hunedoara", seat: "Deva", lat: 45.88, lng: 22.9 },
  { name: "Ialomița", seat: "Slobozia", lat: 44.56, lng: 27.36 },
  { name: "Iași", seat: "Iași", lat: 47.16, lng: 27.59 },
  { name: "Ilfov", seat: "Buftea", lat: 44.56, lng: 26.1 },
  { name: "Maramureș", seat: "Baia Mare", lat: 47.66, lng: 23.58 },
  { name: "Mehedinți", seat: "Drobeta-Turnu Severin", lat: 44.63, lng: 22.66 },
  { name: "Mureș", seat: "Târgu Mureș", lat: 46.54, lng: 24.56 },
  { name: "Neamț", seat: "Piatra Neamț", lat: 46.93, lng: 26.37 },
  { name: "Olt", seat: "Slatina", lat: 44.43, lng: 24.37 },
  { name: "Prahova", seat: "Ploiești", lat: 44.94, lng: 26.02 },
  { name: "Sălaj", seat: "Zalău", lat: 47.19, lng: 23.06 },
  { name: "Satu Mare", seat: "Satu Mare", lat: 47.79, lng: 22.89 },
  { name: "Sibiu", seat: "Sibiu", lat: 45.79, lng: 24.15 },
  { name: "Suceava", seat: "Suceava", lat: 47.65, lng: 26.26 },
  { name: "Teleorman", seat: "Alexandria", lat: 43.97, lng: 25.33 },
  { name: "Timiș", seat: "Timișoara", lat: 45.75, lng: 21.23 },
  { name: "Tulcea", seat: "Tulcea", lat: 45.18, lng: 28.8 },
  { name: "Vâlcea", seat: "Râmnicu Vâlcea", lat: 45.1, lng: 24.37 },
  { name: "Vaslui", seat: "Vaslui", lat: 46.64, lng: 27.73 },
  { name: "Vrancea", seat: "Focșani", lat: 45.7, lng: 27.18 },
];

export const COUNTY_NAMES = COUNTIES.map((c) => c.name);
export const isCounty = (v: unknown): v is string => typeof v === "string" && COUNTY_NAMES.includes(v);

export const BUCHAREST_SECTORS = ["Sector 1", "Sector 2", "Sector 3", "Sector 4", "Sector 5", "Sector 6"] as const;
export const isSector = (v: unknown): v is string => typeof v === "string" && (BUCHAREST_SECTORS as readonly string[]).includes(v);

/** Orașele cele mai căutate, pentru scurtăturile din pagina principală. */
export const POPULAR = [
  { county: BUCURESTI, city: BUCURESTI },
  { county: "Cluj", city: "Cluj-Napoca" },
  { county: "Timiș", city: "Timișoara" },
  { county: "Iași", city: "Iași" },
  { county: "Brașov", city: "Brașov" },
  { county: "Constanța", city: "Constanța" },
  { county: "Ilfov", city: "Ilfov" },
];

/** „București” se scrie „Bucharest” în engleză; restul numelor rămân la fel. */
export function cityName(name: string, locale: "ro" | "en"): string {
  return locale === "en" && name === BUCURESTI ? "Bucharest" : name;
}

/** Locul afișat pe card și în anunț: „București, Sector 3”, „Cluj-Napoca, jud. Cluj”. */
export function placeText(
  p: { county: string | null; locality: string | null; sector: string | null },
  locale: "ro" | "en",
): string {
  const county = p.county ?? BUCURESTI;
  if (county === BUCURESTI) return p.sector ? `${cityName(BUCURESTI, locale)}, ${p.sector}` : cityName(BUCURESTI, locale);
  const loc = p.locality && p.locality !== county ? p.locality : null;
  const countyTxt = locale === "en" ? `${county} County` : `jud. ${county}`;
  return loc ? `${loc}, ${countyTxt}` : countyTxt;
}
