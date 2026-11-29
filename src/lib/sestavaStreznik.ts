// Branje STEP (drevo in imena, brez geometrije) in Excel kosovnice - samo strežnik.
import { promises as fs } from "node:fs";
import * as XLSX from "xlsx";
import type { KosVrstica, Sestava, StepDel } from "./sestava";

/** Niz iz STEP: prelom vrstice, podvojen narekovaj in kodirani znaki (\X2\0161\X0\ = š). */
function besedilo(s: string): string {
  return s
    .replace(/[\r\n]+/g, "")
    .replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, h: string) => (h.match(/.{4}/g) ?? []).map((x) => String.fromCharCode(Number.parseInt(x, 16))).join(""))
    .replace(/\\X\\([0-9A-F]{2})/gi, (_, h: string) => String.fromCharCode(Number.parseInt(h, 16)))
    .replace(/\\S\\(.)/g, (_, c: string) => String.fromCharCode(c.charCodeAt(0) + 128))
    .replace(/''/g, "'")
    .trim();
}

export function beriStep(vsebina: string): StepDel[] {
  const produkti = new Map<string, { id: string; naziv: string }>();
  const formacije = new Map<string, { produkt: string; proiz: string }>();
  const definicije = new Map<string, string>();
  const otroci = new Map<string, string[]>();
  const imaStarsa = new Set<string>();
  const re =
    /#(\d+)\s*=\s*(PRODUCT|PRODUCT_DEFINITION|PRODUCT_DEFINITION_FORMATION|PRODUCT_DEFINITION_FORMATION_WITH_SPECIFIED_SOURCE|NEXT_ASSEMBLY_USAGE_OCCURRENCE)\s*\(((?:'[^']*'|[^;'])*)\)\s*;/g;
  for (const m of vsebina.matchAll(re)) {
    const nizi = [...m[3].matchAll(/'((?:[^']|'')*)'/g)].map((x) => besedilo(x[1]));
    const sklici = [...m[3].replace(/'(?:[^']|'')*'/g, "").matchAll(/#(\d+)/g)].map((x) => x[1]);
    if (m[2] === "PRODUCT") produkti.set(m[1], { id: nizi[0] ?? "", naziv: nizi[2] || nizi[1] || "" });
    else if (m[2] === "PRODUCT_DEFINITION") definicije.set(m[1], sklici[0]);
    else if (m[2] === "NEXT_ASSEMBLY_USAGE_OCCURRENCE") {
      if (sklici.length < 2) continue;
      otroci.set(sklici[0], [...(otroci.get(sklici[0]) ?? []), sklici[1]]);
      imaStarsa.add(sklici[1]);
    } else formacije.set(m[1], { produkt: sklici[0], proiz: nizi[0] ?? "" });
  }

  const kosov = new Map<string, number>();
  const hodi = (d: string, pot: string[]) => {
    if (pot.includes(d)) return; // pokvarjen STEP s ciklom
    kosov.set(d, (kosov.get(d) ?? 0) + 1);
    for (const o of otroci.get(d) ?? []) hodi(o, [...pot, d]);
  };
  for (const d of definicije.keys()) if (!imaStarsa.has(d)) hodi(d, []);

  const poOznaki = new Map<string, StepDel>();
  for (const [d, f] of definicije) {
    const form = formacije.get(f);
    const p = form && produkti.get(form.produkt);
    const n = kosov.get(d);
    if (!p || !n) continue;
    const obst = poOznaki.get(p.id);
    if (obst) obst.kosov += n;
    else
      poOznaki.set(p.id, {
        oznaka: p.id,
        naziv: p.naziv,
        proiz: /^\d{3}-/.test(form.proiz) ? form.proiz : "",
        kosov: n,
        koren: !imaStarsa.has(d) && otroci.has(d),
      });
  }
  return [...poOznaki.values()];
}

/** "1,00" / "1.234,5" / 1 -> število */
function stevilo(v: unknown): number {
  if (typeof v === "number") return v;
  const s = String(v ?? "").trim();
  return Number(s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s) || 0;
}

/** Standardni izvoz kosovnice: vrstica z glavo "Nivo | Šifra | Proiz.šifra | ...", drevo po stolpcu Nivo. */
export function beriKosovnico(podatki: Buffer): KosVrstica[] {
  const wb = XLSX.read(podatki, { type: "buffer" });
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" });
  const niz = (v: unknown) => String(v ?? "").trim();
  const iGlava = aoa.findIndex((r) => niz(r[0]) === "Nivo" && r.some((c) => niz(c) === "Naziv"));
  if (iGlava < 0) throw new Error("Kosovnica nima vrstice z naslovi (Nivo, Šifra, Naziv ...).");
  const glava = aoa[iGlava].map(niz);
  for (const ime of ["Šifra", "Naziv", "Količina"]) if (!glava.includes(ime)) throw new Error(`V kosovnici manjka stolpec "${ime}".`);
  const c = (r: unknown[], ime: string) => niz(r[glava.indexOf(ime)]);

  const out: KosVrstica[] = [];
  const sklad: KosVrstica[] = [];
  const stevec = new Map<string, number>();
  for (const r of aoa.slice(iGlava + 1)) {
    const nivo = Number(r[0]);
    if (!Number.isInteger(nivo) || nivo < 1) continue;
    while (sklad.length && sklad[sklad.length - 1].nivo >= nivo) sklad.pop();
    const stars = sklad[sklad.length - 1] ?? null;
    const osnova = `${stars ? `${stars.pot}/` : ""}${c(r, "Šifra")}`;
    const n = (stevec.get(osnova) ?? 0) + 1;
    stevec.set(osnova, n);
    // koren ima v izvozu količino 0,00
    const kolicina = stevilo(r[glava.indexOf("Količina")]) || (stars ? 0 : 1);
    const v: KosVrstica = {
      pot: n > 1 ? `${osnova}#${n}` : osnova,
      stars: stars?.pot ?? null,
      nivo,
      sifra: c(r, "Šifra"),
      proiz: c(r, "Proiz.šifra"),
      vrsta: c(r, "Vrsta"),
      oznaka: c(r, "Oznaka dokumenta"),
      naziv: c(r, "Naziv"),
      klasifikat: c(r, "Klasifikat"),
      kolicina,
      skupaj: Math.round(kolicina * (stars?.skupaj ?? 1) * 1e4) / 1e4,
    };
    out.push(v);
    sklad.push(v);
  }
  if (!out.length) throw new Error("Kosovnica nima vrstic.");
  return out;
}

// STEP je velik - drevo si zapomnimo za vsako datoteko (zadnja različica)
const spomin = new Map<string, { odtis: string; deli: StepDel[] }>();

/** Prebere najnovejši STEP in najnovejšo kosovnico modela. */
export async function beriSestavo(datoteke: { abs: string; ime: string; cas: string; velikost: number }[]): Promise<Sestava> {
  const najnovejsa = (re: RegExp) => datoteke.filter((d) => re.test(d.ime)).sort((a, b) => b.cas.localeCompare(a.cas))[0];
  const out: Sestava = { step: null, kosovnica: null, napake: [] };
  const s = najnovejsa(/\.(stp|step)$/i);
  const k = najnovejsa(/\.xlsx?$/i);
  if (s) {
    const odtis = `${s.ime}|${s.velikost}|${s.cas}`;
    try {
      let vnos = spomin.get(s.abs);
      if (vnos?.odtis !== odtis) {
        vnos = { odtis, deli: beriStep(await fs.readFile(s.abs, "latin1")) };
        spomin.set(s.abs, vnos);
      }
      if (!vnos.deli.length) out.napake.push(`${s.ime}: v STEP ni najdenih delov (PRODUCT).`);
      out.step = { ime: s.ime, cas: s.cas, odtis, deli: vnos.deli };
    } catch (e) {
      out.napake.push(`${s.ime}: ${(e as Error).message}`);
    }
  }
  if (k) {
    try {
      out.kosovnica = { ime: k.ime, cas: k.cas, odtis: `${k.ime}|${k.velikost}|${k.cas}`, vrstice: beriKosovnico(await fs.readFile(k.abs)) };
    } catch (e) {
      out.napake.push(`${k.ime}: ${(e as Error).message}`);
    }
  }
  return out;
}
