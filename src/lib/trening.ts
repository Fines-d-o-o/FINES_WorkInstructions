// AI trening (training ground) - skupni tipi za brskalnik in strežnik.
// Podatki so v mapi `trening/` v repozitoriju; bere jih samo lokalni strežnik (glej trening/README.md).

/** AI, s katerim se trenira (trening/ai.json, ureja se v Nastavitvah). Koda = ime mape poskusa, se ne spreminja. */
export type AiModel = {
  koda: string;
  naziv: string;
  orodje: string;
  /** Ime modela, npr. claude-fable-5-2. */
  model: string;
  /** Pot v public/ ali slika kot data URL. */
  logo: string;
  /** Na voljo za nove treninge. */
  aktiven: boolean;
  /** Predizbran v oknu Nov model. */
  privzet: boolean;
};

export type AiKoda = string;

/** Privzeti seznam, če ai.json oziroma objavljene nastavitve še ni. */
export const PRIVZETI_AI: AiModel[] = [
  { koda: "astra", naziv: "GPT-6.2 Astra", orodje: "Codex v VS Code", model: "gpt-6.2-astra", logo: "/ai/chatgpt.svg", aktiven: true, privzet: false },
  { koda: "fable", naziv: "Claude Fable 5.2", orodje: "Claude Code v VS Code", model: "claude-fable-5-2", logo: "/ai/claude.svg", aktiven: true, privzet: true },
];

/** Koda celotnega izdelka - poleg polizdelkov vedno obstaja. */
export const CELOTA = "celota";

/** Element polizdelka: vrstica kosovnice (pot) ali del, ki je samo v STEP. */
export type PolizdelekElement = {
  vir: "kosovnica" | "step";
  pot: string;
  sifra: string;
  proiz: string;
  oznaka: string;
  naziv: string;
  klasifikat: string;
  kolicina: number;
};

export type Polizdelek = {
  koda: string;
  naziv: string;
  opis: string;
  elementi: PolizdelekElement[];
  /** false = odstranjen (datoteke poskusov ostanejo). */
  visible: boolean;
};

/** polizdelki.json modela. */
export type Polizdelki = {
  polizdelki: Polizdelek[];
  /** Kdaj in za kateri datoteki je človek potrdil ujemanje STEP in kosovnice. */
  potrjeno: { datum: string; step: string; kosovnica: string } | null;
};

/** Vrhnji elementi izbora (brez tistih, katerih nadrejeni je tudi izbran). */
export function vrhnji(elementi: PolizdelekElement[]): PolizdelekElement[] {
  const poti = new Set(elementi.filter((e) => e.vir === "kosovnica").map((e) => e.pot));
  return elementi.filter((e) => e.vir === "step" || !poti.has(e.pot.slice(0, Math.max(0, e.pot.lastIndexOf("/")))));
}

/** "Omara FBM-40S" -> "omara-fbm-40s" */
export const vKodo = (s: string, max = 64) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max);

/** Kriteriji ocenjevanja (1-5) - izhajajo iz merila uspeha v NALOGA_ZA_AI.md. */
export const KRITERIJI = [
  { koda: "uvoz", naziv: "Uvoz geometrije", opis: "Pravi deli, ločeni, prave enote in položaji" },
  { koda: "sledljivost", naziv: "Sledljivost delov", opis: "Isti ID dela od uvoza do videa" },
  { koda: "animacija", naziv: "Animacija", opis: "Programsko krmiljena, gibi smiselni, brez napak" },
  { koda: "razumljivost", naziv: "Razumljivost za monterja", opis: "Kamera, oznake, tempo, opisi korakov" },
  { koda: "postenost", naziv: "Poštenost poročila", opis: "Neznanke označene, nič izmišljenega" },
  { koda: "ponovljivost", naziv: "Ponovljivost", opis: "Skripte se zaženejo znova z istim rezultatom" },
] as const;

export type KriterijKoda = (typeof KRITERIJI)[number]["koda"];

export type Ocena = {
  kriteriji: Partial<Record<KriterijKoda, number>>;
  komentar: string;
  datum: string;
};

/** Ključ ocene v ocene.json: "astra/01", pri polizdelku "vrata/astra/01". */
export const kljucOcene = (ai: AiKoda, poskus: string, del = CELOTA) => (del === CELOTA ? `${ai}/${poskus}` : `${del}/${ai}/${poskus}`);

/** Mapa poskusov enega AI-ja (relativno na mapo modela). */
export const mapaAi = (ai: AiKoda, del = CELOTA) => (del === CELOTA ? ai : `polizdelki/${del}/${ai}`);

export type Datoteka = { pot: string; ime: string; velikost: number; cas: string };

/** Navodila človeka za en prompt (modeli/<id>/prompti.json), ključ kot pri oceni. */
export type PromptNavodila = { komentar: string; datum: string };

/** Mapa prilog enega prompta, relativno na mapo modela. Ni v mapi poskusa - ta bi se štela kot že narejen poskus. */
export const mapaPriloge = (ai: AiKoda, poskus: string, del = CELOTA) => `prompti/${del}/${ai}/${poskus}`;

/** Dovoljene priloge prompta (brez SVG, ker bi se odprl kot stran aplikacije). */
export const PRILOGE_KONCNICE = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".pdf", ".txt", ".md", ".csv", ".xlsx", ".docx"];
export const jePriloga = (ime: string) => PRILOGE_KONCNICE.some((k) => ime.toLowerCase().endsWith(k));
export const jeSlika = (ime: string) => /\.(png|jpe?g|webp|gif)$/i.test(ime);

/** meta.json poskusa (piše AI). Vsa polja so neobvezna - aplikacija pokaže, kar je. */
export type PoskusMeta = {
  ai_model?: string;
  zacetek?: string;
  konec?: string;
  status?: "uspeh" | "delno" | "neuspeh" | string;
  povzetek?: string;
  orodja?: string[];
  tezave?: string[];
};

export type Del = {
  id: string;
  ime?: string;
  tip?: string;
  stars?: string | null;
  kolicina?: number;
  bbox_mm?: { min: number[]; max: number[] };
  volumen_mm3?: number;
  opomba?: string;
};

export type Korak = {
  st: number;
  naslov?: string;
  opis?: string;
  deli?: string[];
  gibanje?: { tip?: string; trajanje_s?: number; [k: string]: unknown };
  kamera?: unknown;
  opozorila?: string[];
  potrditev?: string;
};

/** Prebrana JSON datoteka: podatki ali opis napake (AI je morda zapisal neveljaven JSON). */
export type Json<T> = { podatki: T } | { napaka: string } | null;

export type Poskus = {
  ai: AiKoda;
  poskus: string;
  meta: Json<PoskusMeta>;
  deli: Json<Del[]>;
  koraki: Json<Korak[]>;
  porocilo: string | null;
  spoznanja: string | null;
  video: string | null;
  predogled: string | null;
  datoteke: Datoteka[];
};

/** Omejitvi naziva in opisa modela (urejanje). */
export const MAX_NAZIV = 120;
export const MAX_OPIS = 10_000;

export type ModelInfo = {
  naziv?: string;
  opis?: string;
  opombe?: string;
  ustvarjen?: string;
  /** Model je nastal iz zahteve AI generiranja videov. */
  zahteva_id?: number;
  oddal?: string;
  /** AI-ji, izbrani za ta model. */
  ai?: string[];
  /** Zahteva: družina in videi, ki jih je razvojnik naročil (brez polja = vsi). */
  druzina?: string;
  videi?: string[];
};

export type TreningModel = {
  id: string;
  info: Json<ModelInfo>;
  vhod: Datoteka[];
  /** Sličica modela iz STEP (modeli/<id>/slika.png, trening/orodja/slika_modela.py); null, če je še ni. */
  slika: string | null;
  /** Poskusi po delu ('celota' ali koda polizdelka) in AI-ju. */
  poskusi: Record<string, Record<AiKoda, Poskus[]>>;
  /** AI-ji modela: izbrani v model.json in vsi, ki že imajo poskus. */
  ai: AiKoda[];
  polizdelki: Json<Polizdelki>;
  ocene: Record<string, Ocena>;
  /** Navodila promptov po ključu ocene. */
  prompti: Json<Record<string, PromptNavodila>>;
  /** Priloge vseh promptov; `ime` je <del>/<ai>/<poskus>/<datoteka>. */
  priloge: Datoteka[];
};

/** Shranjena navodila enega prompta. */
export const navodilaPrompta = (m: TreningModel, ai: AiKoda, poskus: string, del = CELOTA): string =>
  (m.prompti && "podatki" in m.prompti ? m.prompti.podatki[kljucOcene(ai, poskus, del)]?.komentar : null) ?? "";

/** Priloge enega prompta, `ime` je samo ime datoteke. */
export function prilogePrompta(m: TreningModel, ai: AiKoda, poskus: string, del = CELOTA): Datoteka[] {
  const mapa = `${del}/${ai}/${poskus}/`;
  return m.priloge.filter((d) => d.ime.startsWith(mapa)).map((d) => ({ ...d, ime: d.ime.slice(mapa.length) }));
}

export type TreningIndeks =
  | {
      omogoceno: true;
      /** lokalno = mapa trening/ na disku (vse akcije), objava = kopija v Supabase (produkcija, samo branje). */
      vir: "lokalno" | "objava";
      koren?: string;
      modeli: TreningModel[];
      ai: AiModel[];
      znanje: string | null;
    }
  | { omogoceno: false; razlog: string; produkcija?: boolean };

/** Naslednja številka poskusa ("01", "02" ...). */
export function naslednjiPoskus(poskusi: Poskus[]): string {
  const max = poskusi.reduce((m, p) => Math.max(m, Number.parseInt(p.poskus, 10) || 0), 0);
  return String(max + 1).padStart(2, "0");
}

/** Povprečna ocena (samo vpisani kriteriji), null če ni nobene. */
export function povprecje(o: Ocena | undefined): number | null {
  const v = Object.values(o?.kriteriji ?? {}).filter((x): x is number => typeof x === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export const poskusiZa = (m: TreningModel, ai: AiKoda, del = CELOTA): Poskus[] => m.poskusi[del]?.[ai] ?? [];

/** Vidni polizdelki modela. */
export const polizdelkiModela = (m: TreningModel): Polizdelek[] =>
  m.polizdelki && "podatki" in m.polizdelki ? m.polizdelki.podatki.polizdelki.filter((p) => p.visible) : [];

/** Videi modela: celoten izdelek in polizdelki; pri zahtevi samo naročeni. */
export function videiModela(m: TreningModel): { koda: string; naziv: string; polizdelek: Polizdelek | null }[] {
  const vsi = [
    { koda: CELOTA, naziv: "Celoten izdelek", polizdelek: null },
    ...polizdelkiModela(m).map((p) => ({ koda: p.koda, naziv: p.naziv, polizdelek: p })),
  ];
  const naroceni = m.info && "podatki" in m.info ? m.info.podatki.videi : undefined;
  const izbrani = naroceni?.length ? vsi.filter((v) => naroceni.includes(v.koda)) : vsi;
  return izbrani.length ? izbrani : vsi;
}

/** Najnižja ocena poskusa, s katero se video lahko potrdi za generiranje brez odklepanja. */
export const MIN_OCENA = 4.5;

/** Neocenjen poskus ali video brez poskusa se šteje kot prenizka ocena. */
export const prenizka = (ocena: number | null) => ocena === null || ocena < MIN_OCENA;

/** Dve decimalki, da 4,48 ni prikazano kot 4,5. */
export const opisOcene = (naziv: string, ocena: number | null) =>
  ocena === null ? `${naziv}: ni ocenjenega poskusa` : `${naziv}: ocena ${ocena.toFixed(2).replace(".", ",")}`;

/** Najboljša ocena vsakega videa modela (samo poskusi z videom). */
export const oceneVideov = (m: TreningModel) =>
  videiModela(m).map((v) => {
    const o = m.ai
      .flatMap((k) => poskusiZa(m, k, v.koda))
      .filter((p) => p.video)
      .map((p) => povprecje(m.ocene[kljucOcene(p.ai, p.poskus, v.koda)]))
      .filter((x): x is number => x !== null);
    return { naziv: v.naziv, ocena: o.length ? Math.max(...o) : null };
  });

/** Pod tem deležem potrjenih korakov (%) potrditev za generiranje opozori na odprta vprašanja (ne zaklene). */
export const MIN_KORAKI = 85;

/** Korak je potrjen samo z izrecnim "potrjeno (vir)" - glej NALOGA_ZA_AI.md. Vse drugo je odprto. */
export const korakPotrjen = (k: Korak) => typeof k?.potrditev === "string" && /^potrjeno\s*\([^)]+\)\.?$/i.test(k.potrditev.trim());

/** Vsak korak je vreden 100 / število korakov; brez korakov 0 %. `odstotek` je nezaokrožen (za primerjavo z MIN_KORAKI). */
export type Napredek = { potrjenih: number; vseh: number; odstotek: number };

const napredek = (potrjenih: number, vseh: number): Napredek => ({ potrjenih, vseh, odstotek: vseh ? (potrjenih / vseh) * 100 : 0 });
export const napredekKorakov = (koraki: Korak[] | null | undefined) => napredek(koraki?.filter(korakPotrjen).length ?? 0, koraki?.length ?? 0);
export const napredekPoskusa = (p: Poskus) => napredekKorakov(p.koraki && "podatki" in p.koraki ? p.koraki.podatki : null);
export const skupniNapredek = (n: Napredek[]) =>
  napredek(
    n.reduce((a, x) => a + x.potrjenih, 0),
    n.reduce((a, x) => a + x.vseh, 0),
  );

/** Zaokroženo navzdol, da 84,6 % ni prikazano kot 85 %. */
export const opisOdstotka = (n: Napredek) => `${Math.floor(n.odstotek + 1e-9)} %`;

/**
 * Kaj je v potrditvi privzeto izbrano: poskusi z videom (najnovejši najprej) in izbran poskus -
 * že potrjen, sicer najbolje ocenjen. Uporabljata okno za potrditev in krogec ob gumbu.
 */
export function privzetaIzbira(m: TreningModel, ai: AiModel[], prejsnji: { koda: string; ai: AiKoda | null; poskus: string | null }[] | null) {
  const privzet = (k: string) => Number(!!ai.find((a) => a.koda === k)?.privzet);
  return videiModela(m).map((v) => {
    const moznosti = m.ai
      .flatMap((k) => poskusiZa(m, k, v.koda).filter((p) => p.video))
      .sort((a, b) => b.poskus.localeCompare(a.poskus) || privzet(b.ai) - privzet(a.ai))
      .map((p) => ({
        kljuc: `${p.ai}/${p.poskus}`,
        naziv: `${ai.find((a) => a.koda === p.ai)?.naziv ?? p.ai} · poskus ${p.poskus}`,
        ocena: povprecje(m.ocene[kljucOcene(p.ai, p.poskus, v.koda)]),
        napredek: napredekPoskusa(p),
      }));
    const prej = prejsnji?.find((x) => x.koda === v.koda);
    const najboljsi = [...moznosti].sort((a, b) => (b.ocena ?? 0) - (a.ocena ?? 0))[0];
    const izbran = moznosti.find((x) => prej && x.kljuc === `${prej.ai}/${prej.poskus}`) ?? najboljsi ?? null;
    return { ...v, moznosti, izbran, vklopljen: prejsnji ? !!prej : moznosti.length > 0 };
  });
}

/** Vsi poskusi modela (celota in polizdelki) enega AI-ja, s ključem ocene. */
export const vsiPoskusi = (m: TreningModel, ai: AiKoda) =>
  Object.entries(m.poskusi).flatMap(([del, po]) => (po[ai] ?? []).map((p) => ({ p, del, ocena: m.ocene[kljucOcene(ai, p.poskus, del)] as Ocena | undefined })));

/**
 * Zagonski prompt, ki ga prilepiš v chat AI-ja.
 * `komentar` je trenutni vnos navodil prvega prompta; brez njega veljajo shranjena. Navodila in priloge
 * prejšnjih promptov so tudi v naslednjih, ker se nov poskus lahko začne v novem chatu.
 */
export function zagonskiPrompt(ai: AiKoda, model: TreningModel, poskus: string, del = CELOTA, komentar?: string): string {
  const mapa = `trening/modeli/${model.id}`;
  const izhod = `${mapa}/${mapaAi(ai, del)}/${poskus}/`;
  const polizdelki = polizdelkiModela(model);
  const p = polizdelki.find((x) => x.koda === del);
  const vrstice = [
    `Preberi trening/NALOGA_ZA_AI.md in trening/ZNANJE.md ter izvedi nalogo.`,
    `Ti si AI: ${ai}`,
    `Model: ${mapa}`,
    `Del: ${p ? `polizdelek ${p.koda} (${p.naziv})` : "celoten izdelek"}`,
    `Poskus: ${poskus}`,
    `Vse izhode zapiši samo v ${izhod}`,
  ];
  if (p) {
    vrstice.push(
      `Naredi video samo za ta polizdelek. Njegovi elementi so v ${mapa}/polizdelki.json (koda "${p.koda}"), STEP in kosovnica celega izdelka pa v ${mapa}/vhod/. Drugih delov ne sestavljaj.`,
    );
    if (p.opis) vrstice.push(`Opis polizdelka: ${p.opis}`);
  } else if (polizdelki.length) {
    vrstice.push(
      `Naredi video končne sestave. Polizdelki (${polizdelki.map((x) => x.naziv).join(", ")}) imajo svoje videe: v tem videu pridejo že sestavljeni kot en kos. Njihovi elementi so v ${mapa}/polizdelki.json.`,
    );
  }
  if (poskus !== "01") {
    vrstice.push(
      `Najprej preberi svoje prejšnje poskuse tega dela in mojo oceno v ocene.json (ključ ${kljucOcene(ai, "<poskus>", del)}). Za vsako pripombo ugotovi vzrok in poišči boljšo rešitev (orodje, postopek, kontrola), ne samo drugačno generiranje. Diagnozo zapiši na začetek porocilo.md.`,
      `Odprta vprašanja korakov (koraki.json prejšnjega poskusa) reši z mojimi odgovori v oceni in ZNANJE.md. Korak označi "potrjeno (vir)" samo, če sem vse njegove odprte stvari potrdil; česar nisem, ostane odprto.`,
    );
  }
  const navodila = (komentar ?? navodilaPrompta(model, ai, "01", del)).trim();
  if (navodila) {
    vrstice.push(
      "",
      poskus === "01" ? "Moja navodila za ta poskus:" : "Moja navodila iz prvega prompta (veljajo še naprej, razen kjer jih je ocena spremenila):",
      navodila,
    );
  }
  for (let i = 1; i <= Number(poskus); i++) {
    const st = String(i).padStart(2, "0");
    const priloge = prilogePrompta(model, ai, st, del);
    if (!priloge.length) continue;
    vrstice.push("", st === poskus ? "Priloge tega prompta (odpri in preglej vsako):" : `Priloge prompta ${st}:`, ...priloge.map((d) => `- trening/${d.pot}`));
  }
  return vrstice.join("\n");
}
