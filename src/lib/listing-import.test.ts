import { test } from "node:test";
import assert from "node:assert/strict";
import { isPrivateIp, parseAmount, parseListingHtml, priceFromText, specsFromText } from "./listing-import";

test("parseAmount citește formate românești", () => {
  assert.equal(parseAmount("118.000"), 118000);
  assert.equal(parseAmount("118 000 €"), 118000);
  assert.equal(parseAmount("650,50"), 650);
  assert.equal(parseAmount(750), 750);
  assert.equal(parseAmount("fără"), null);
});

test("prețul din text", () => {
  assert.equal(priceFromText("Preț: 650 € / lună"), 650);
  assert.equal(priceFromText("cer 118.000 EUR negociabil"), 118000);
  assert.equal(priceFromText("EUR 95 000"), 95000);
  assert.equal(priceFromText("fără preț"), null);
});

test("camere, suprafață, etaj, an", () => {
  const s = specsFromText("Apartament 2 camere, 54 mp utili, etaj 3/8, bloc din 1985");
  assert.deepEqual(s, { rooms: 2, areaM2: 54, floor: "3/8", yearBuilt: 1985 });
  assert.equal(specsFromText("Garsonieră 32 m²").rooms, 1);
  assert.equal(specsFromText("Suprafață utilă: 71,5 mp").areaM2, 71.5);
  assert.equal(specsFromText("etaj parter").floor, "parter");
});

test("pagină cu JSON-LD și og:image", () => {
  const html = `<!doctype html><html><head>
    <title>Apartament de închiriat - site</title>
    <meta property="og:title" content="Apartament de inchiriat ultracentral, Universitate &amp; mobilat">
    <meta property="og:image" content="https://cdn.example.ro/poze/a1_1200x900.jpg">
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[
      {"@type":"Organization","name":"Site","logo":"https://cdn.example.ro/logo.png"},
      {"@type":"Product","name":"Apartament 2 camere ultracentral Universitate","description":"Apartament mobilat, 2 camere, 58 mp, etaj 4/7. Liber imediat.",
       "image":["https://cdn.example.ro/poze/a1.jpg","https://cdn.example.ro/poze/a2.jpg"],
       "offers":{"@type":"Offer","price":"750","priceCurrency":"EUR"}}]}</script>
  </head><body><img src="/static/icon.png"><img data-src="https://cdn.example.ro/poze/a3.webp?w=1200"></body></html>`;
  const r = parseListingHtml(html, "https://www.example.ro/oferta/apartament-de-inchiriat-ultracentral-276116134");
  assert.equal(r.title, "Apartament 2 camere ultracentral Universitate");
  assert.equal(r.priceEur, 750);
  assert.equal(r.mode, "inchiriere");
  assert.equal(r.kind, "apartament");
  assert.equal(r.rooms, 2);
  assert.equal(r.areaM2, 58);
  assert.equal(r.floor, "4/7");
  assert.deepEqual(r.photoUrls, ["https://cdn.example.ro/poze/a1.jpg", "https://cdn.example.ro/poze/a2.jpg", "https://cdn.example.ro/poze/a3.webp?w=1200"]);
});

test("prețul în lei din JSON-LD nu e luat drept euro", () => {
  const html = `<script type="application/ld+json">{"@type":"Offer","price":"500000","priceCurrency":"RON"}</script><title>Casă de vânzare</title>`;
  const r = parseListingHtml(html, "https://x.ro/a");
  assert.equal(r.priceEur, null);
  assert.equal(r.mode, "vanzare");
  assert.equal(r.kind, "casa");
});

test("pagină fără date structurate: doar og și text", () => {
  const html = `<meta property="og:title" content="Vând apartament 3 camere Titan"><meta name="description" content="3 camere, 72 m2, preț 129.000 €">`;
  const r = parseListingHtml(html, "https://x.ro/anunt");
  assert.equal(r.rooms, 3);
  assert.equal(r.areaM2, 72);
  assert.equal(r.priceEur, 129000);
  assert.equal(r.mode, "vanzare");
});

test("adrese IP private refuzate", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"])
    assert.equal(isPrivateIp(ip), true, ip);
  for (const ip of ["8.8.8.8", "185.53.12.1", "2a00:1450:4001::1"]) assert.equal(isPrivateIp(ip), false, ip);
});
