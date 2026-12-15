import { test } from "node:test";
import assert from "node:assert/strict";
import { labeledFacts, pricePerM2, sanitizeExtra } from "./listing-facts";

test("etichetele din anunțurile românești", () => {
  const text = `Apartament 2 camere Pipera
Suprafață construită: 78 mp
Regim înălțime: P+10
Nr. băi: 2
Sistem încălzire: centrală proprie
Stare: renovat
Disponibil din: 1 ianuarie
Agenție: Exemplu Imobiliare SRL
Garanție 2 chirii. Comision 50%.
Aer condiționat, loc de parcare subteran, balcon închis, mobilat complet.`;
  const f = labeledFacts(text);
  assert.equal(f.builtAreaM2, 78);
  assert.equal(f.totalFloors, 10);
  assert.equal(f.bathrooms, 2);
  assert.equal(f.heating, "centrală proprie");
  assert.equal(f.condition, "renovat");
  assert.equal(f.availability, "1 ianuarie");
  assert.equal(f.agencyName, "Exemplu Imobiliare SRL");
  assert.equal(f.sellerType, "agentie");
  assert.ok(f.depositInfo?.includes("Garanție"));
  assert.ok(f.commissionInfo?.includes("Comision"));
  assert.deepEqual(f.amenities, ["aer condiționat", "parcare", "balcon", "mobilat"]);
});

test("proprietar, fără etichete", () => {
  const f = labeledFacts("Vând direct de la proprietar, fără comision. Centrală proprie, o baie, liber imediat.");
  assert.equal(f.sellerType, "proprietar");
  assert.equal(f.heating, "centrală proprie");
  assert.equal(f.bathrooms, 1);
  assert.equal(f.availability, "imediat");
  assert.equal(f.builtAreaM2, undefined);
});

test("€/m² și curățarea câmpurilor venite din afară", () => {
  assert.equal(pricePerM2(120000, "60"), 2000);
  assert.equal(pricePerM2(null, 60), null);
  const x = sanitizeExtra({ bathrooms: 99, heating: "  gaz  ", amenities: ["a", 3, ""], photoUrls: ["javascript:alert(1)", "https://x.ro/a.jpg"], evil: "x" });
  assert.deepEqual(x, { heating: "gaz", amenities: ["a"], photoUrls: ["https://x.ro/a.jpg"] });
});
