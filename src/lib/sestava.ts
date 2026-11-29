// Kosovnica (izvoz iz administrativnega sistema) in STEP drevo: skupni tipi in primerjava.

/** Vrstica kosovnice. Ista šifra se ponovi pod različnimi nadrejenimi, zato jo določa `pot`. */
export type KosVrstica = {
  pot: string;
  stars: string | null;
  nivo: number;
  sifra: string;
  proiz: string;
  vrsta: string;
  oznaka: string;
  naziv: string;
  klasifikat: string;
  /** Količina na nadrejeni sestav. */
  kolicina: number;
  /** Količina v celem izdelku (zmnožek po drevesu). */
  skupaj: number;
};

/** Izdelek (PRODUCT) iz STEP; `kosov` = število pojavitev v celem sestavu. */
export type StepDel = { oznaka: string; naziv: string; proiz: string; kosov: number; koren: boolean };

/** Podatki datoteke - odtis pove, ali se je datoteka po potrditvi ujemanja spremenila. */
export type VirDatoteke = { ime: string; cas: string; odtis: string };

export type Sestava = {
  step: (VirDatoteke & { deli: StepDel[] }) | null;
  kosovnica: (VirDatoteke & { vrstice: KosVrstica[] }) | null;
  napake: string[];
};

export type UjemanjeStatus = "ujema" | "kolicina" | "razlicica" | "kosovnica" | "step" | "brez_oznake";

export const UJEMANJE: Record<UjemanjeStatus, { label: string; cls: string; opis: string }> = {
  ujema: { label: "Ujema se", cls: "bg-ok-50 text-ok-600", opis: "Isti del in količina v obeh datotekah" },
  kolicina: { label: "Druga količina", cls: "bg-warn-50 text-warn-700", opis: "Del je v obeh, količina je različna" },
  razlicica: { label: "Druga različica", cls: "bg-warn-50 text-warn-700", opis: "Oznaka se razlikuje v zadnjih dveh števkah" },
  kosovnica: { label: "Ni v STEP", cls: "bg-nok-50 text-nok-600", opis: "Vrstica ima oznako dokumenta, v STEP je ni" },
  step: { label: "Ni v kosovnici", cls: "bg-nok-50 text-nok-600", opis: "Del iz STEP nima vrstice v kosovnici" },
  brez_oznake: { label: "Brez oznake", cls: "bg-ink-100 text-ink-600", opis: "Vijaki, elektrika in drugo brez oznake dokumenta" },
};

export type UjemanjeVrstica = {
  kljuc: string;
  status: UjemanjeStatus;
  oznaka: string;
  oznakaStep: string;
  proiz: string;
  naziv: string;
  kosKosovnica: number | null;
  kosStep: number | null;
};

const OZNAKA = /M(?:TC|LU)\d{9}/;
/** "mtc324009902_1" -> "MTC324009902" */
export const oznakaDela = (s: string) => {
  const v = s.trim().toUpperCase();
  return OZNAKA.exec(v)?.[0] ?? v;
};

type Skupina = { v: KosVrstica; kosov: number; poti: string[] };

/** Primerja kosovnico in STEP po oznaki dokumenta, nato po proizvodni šifri. */
export function primerjaj(vrstice: KosVrstica[], deli: StepDel[]): UjemanjeVrstica[] {
  const poPoti = new Map(vrstice.map((v) => [v.pot, v]));
  const kljucK = (v: KosVrstica) => (v.oznaka ? oznakaDela(v.oznaka) : v.proiz || v.sifra);
  const skupine = new Map<string, Skupina>();
  for (const v of vrstice) {
    const k = kljucK(v);
    const s = skupine.get(k) ?? { v, kosov: 0, poti: [] };
    s.poti.push(v.pot);
    // barvan del in njegov surovec imata isto oznako - štejemo samo zgornjega
    let podvojen = false;
    for (let st = v.stars ? poPoti.get(v.stars) : undefined; st; st = st.stars ? poPoti.get(st.stars) : undefined) {
      if (kljucK(st) === k) podvojen = true;
    }
    if (!podvojen) s.kosov += v.skupaj;
    skupine.set(k, s);
  }

  const poOznaki = new Map(deli.map((d) => [oznakaDela(d.oznaka), d]));
  const poProiz = new Map(deli.filter((d) => d.proiz).map((d) => [d.proiz, d]));
  const porabljeni = new Set<StepDel>();
  const out: UjemanjeVrstica[] = [];
  const dodaj = (k: string, s: Skupina, d: StepDel | undefined, status: UjemanjeStatus) => {
    if (d) porabljeni.add(d);
    out.push({
      kljuc: `k:${k}`,
      status,
      oznaka: s.v.oznaka,
      oznakaStep: d?.oznaka ?? "",
      proiz: s.v.proiz,
      naziv: s.v.naziv,
      kosKosovnica: Math.round(s.kosov * 1e4) / 1e4,
      kosStep: d?.kosov ?? null,
    });
  };

  // najprej natančna ujemanja, šele nato različice (da različica ne vzame dela s pravo vrstico)
  const brez: [string, Skupina][] = [];
  for (const [k, s] of skupine) {
    const d = (s.v.oznaka ? poOznaki.get(k) : undefined) ?? (s.v.proiz ? poProiz.get(s.v.proiz) : undefined);
    if (d && !porabljeni.has(d)) dodaj(k, s, d, Math.abs(d.kosov - s.kosov) < 0.001 ? "ujema" : "kolicina");
    else brez.push([k, s]);
  }
  for (const [k, s] of brez) {
    const r = OZNAKA.test(k)
      ? deli.find((d) => !porabljeni.has(d) && OZNAKA.test(oznakaDela(d.oznaka)) && oznakaDela(d.oznaka).slice(0, 10) === k.slice(0, 10))
      : undefined;
    dodaj(k, s, r, r ? "razlicica" : s.v.oznaka ? "kosovnica" : "brez_oznake");
  }
  for (const d of deli) {
    // koren STEP je celoten izdelek - v kosovnici pogosto nima oznake dokumenta
    if (porabljeni.has(d) || d.koren) continue;
    out.push({ kljuc: `s:${d.oznaka}`, status: "step", oznaka: "", oznakaStep: d.oznaka, proiz: d.proiz, naziv: d.naziv, kosKosovnica: null, kosStep: d.kosov });
  }
  return out;
}
