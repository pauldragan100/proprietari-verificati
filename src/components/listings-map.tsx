"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type MapPin = { id: string; lat: number; lng: number; label: string; title: string };

/**
 * Harta cu prețurile anunțurilor (OpenStreetMap). Pozițiile sunt aproximative (oraș sau sector):
 * adresa exactă a proprietarului nu apare nicăieri.
 */
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export default function ListingsMap({ pins, center, zoom = 7 }: { pins: MapPin[]; center: [number, number]; zoom?: number }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: import("leaflet").Map | undefined;
    let cancelled = false;
    (async () => {
      const L = await import("leaflet");
      if (cancelled || !box.current) return;
      map = L.map(box.current, { scrollWheelZoom: false, keyboard: false }).setView(center, zoom);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      const bounds: [number, number][] = [];
      for (const p of pins) {
        const icon = L.divIcon({
          className: "pv-pin",
          // Harta e o vedere vizuală în plus față de listă: pinii nu intră în ordinea tastaturii (lista e alternativa accesibilă).
          html: `<a href="/anunturi/${p.id}" tabindex="-1" title="${esc(p.title)}">${esc(p.label)}</a>`,
          iconSize: undefined,
        });
        L.marker([p.lat, p.lng], { icon, title: p.title, keyboard: false }).addTo(map);
        bounds.push([p.lat, p.lng]);
      }
      if (bounds.length > 1) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
      // Nimic focusabil într-o zonă ascunsă cititoarelor de ecran (WCAG 4.1.2).
      box.current.setAttribute("tabindex", "-1");
      box.current.querySelectorAll("a, button, [tabindex]").forEach((el) => el.setAttribute("tabindex", "-1"));
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [pins, center, zoom]);

  return <div ref={box} aria-hidden="true" className="h-full w-full" />;
}
