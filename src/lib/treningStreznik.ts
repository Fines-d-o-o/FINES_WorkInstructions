// AI trening - samo strežnik (Node). Bere in piše mapo `trening/` v repozitoriju.
import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import {
  CELOTA,
  PRIVZETI_AI,
  type AiKoda,
  type AiModel,
  type Datoteka,
  type Json,
  type ModelInfo,
  type Ocena,
  type Polizdelki,
  type PromptNavodila,
  type Poskus,
  type TreningIndeks,
  type TreningModel,
  kljucOcene,
  MIN_OCENA,
  MAX_NAZIV,
  MAX_OPIS,
  mapaAi,
  mapaPriloge,
  jePriloga,
  opisOcene,
  prenizka,
  polizdelkiModela,
  povprecje,
  vKodo,
  videiModela,
  vrhnji,
  vsiPoskusi,
} from "./trening";
import { beriSestavo } from "./sestavaStreznik";
import type { Druzina, DruzinaVideo } from "./druzine";

export const KOREN = path.join(process.cwd(), "trening");
const MODELI = path.join(KOREN, "modeli");

/** Na Vercelu mape ni - training ground deluje samo na lokalnem strežniku. */
export function razlogIzklopa(): string | null {
  if (process.env.VERCEL) return "AI trening deluje samo na lokalnem strežniku (ne na Vercelu).";
  return null;
}

// ---------- dostop ----------

const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KLJUC_SB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const preverjeni = new Map<string, number>();

/**
 * Preveri, da ima prijavljeni dostop do strani AI trening (Supabase žeton + wi_ima_stran).
 * Žeton pride v glavi Authorization ali v parametru `t` (za <video> in <img>, ki ne pošiljata glav).
 * Strežnik teče na 0.0.0.0, zato brez tega preverjanja CAD podatke vidi vsak v omrežju.
 */
export async function preveriDostop(req: Request): Promise<string | null> {
  const glava = req.headers.get("authorization");
  const zeton = glava?.startsWith("Bearer ") ? glava.slice(7) : new URL(req.url).searchParams.get("t");
  if (!zeton) return "Ni prijave.";
  const velja = preverjeni.get(zeton);
  if (velja && velja > Date.now()) return null;
  if (!URL_SB || !KLJUC_SB) return "Supabase ni nastavljen (.env.local).";

  const sb = createClient(URL_SB, KLJUC_SB, {
    global: { headers: { Authorization: `Bearer ${zeton}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await sb.auth.getUser(zeton);
  const email = data.user?.email;
  if (error || !email) return "Prijava ni veljavna.";
  const { data: ima, error: e2 } = await sb.rpc("wi_ima_stran", { p_href: "/admin/trening" });
  if (e2?.code === "PGRST202" || e2?.code === "42883") {
    // migracija 007 še ni zagnana - velja stari seznam adminov
    const { data: admini } = await sb.from("wi_admini").select("id").eq("visible", true).ilike("email", email).limit(1);
    if (!admini?.length) return "Nimaš dostopa do AI treninga.";
  } else if (e2 || !ima) return "Nimaš dostopa do AI treninga.";
  preverjeni.set(zeton, Date.now() + 5 * 60_000);
  return null;
}

// ---------- poti ----------

const VARNO_IME = /^[a-z0-9][a-z0-9_-]{0,63}$/;

export const jeVarnoIme = (ime: string) => VARNO_IME.test(ime);

/** Relativna pot znotraj `trening/` -> absolutna; null, če bi ušla iz mape. */
export function varnaPot(relativna: string): string | null {
  const abs = path.resolve(KOREN, relativna);
  return abs.startsWith(KOREN + path.sep) ? abs : null;
}

const rel = (abs: string) => path.relative(KOREN, abs).split(path.sep).join("/");

async function obstaja(p: string) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function mape(p: string): Promise<string[]> {
  try {
    const vnosi = await fs.readdir(p, { withFileTypes: true });
    return vnosi.filter((v) => v.isDirectory() && !v.name.startsWith(".") && !v.name.startsWith("_")).map((v) => v.name).sort();
  } catch {
    return [];
  }
}

/** Vse datoteke v mapi (rekurzivno, največ `max`), brez skritih map in virtualnih okolij. */
async function datoteke(p: string, max = 300): Promise<Datoteka[]> {
  const out: Datoteka[] = [];
  const PRESKOCI = new Set(["node_modules", ".venv", "venv", "__pycache__", ".git"]);
  async function hodi(mapa: string) {
    let vnosi;
    try {
      vnosi = await fs.readdir(mapa, { withFileTypes: true });
    } catch {
      return;
    }
    for (const v of vnosi) {
      if (out.length >= max || v.name.startsWith(".") || PRESKOCI.has(v.name)) continue;
      const abs = path.join(mapa, v.name);
      if (v.isDirectory()) await hodi(abs);
      else if (v.isFile()) {
        const st = await fs.stat(abs);
        out.push({ pot: rel(abs), ime: path.relative(p, abs).split(path.sep).join("/"), velikost: st.size, cas: st.mtime.toISOString() });
      }
    }
  }
  await hodi(p);
  return out.sort((a, b) => a.ime.localeCompare(b.ime));
}

async function beriJson<T>(p: string): Promise<Json<T>> {
  let besedilo: string;
  try {
    besedilo = await fs.readFile(p, "utf8");
  } catch {
    return null;
  }
  try {
    return { podatki: JSON.parse(besedilo.replace(/^﻿/, "")) as T };
  } catch (e) {
    return { napaka: `Neveljaven JSON: ${(e as Error).message}` };
  }
}

/** deli.json / koraki.json sta lahko seznam ali objekt { deli: [...] } / { koraki: [...] }. */
function seznam<T>(j: Json<unknown>, kljuc: string): Json<T[]> {
  if (!j || "napaka" in j) return j as Json<T[]>;
  const d = j.podatki as Record<string, unknown>;
  const arr = Array.isArray(d) ? d : Array.isArray(d?.[kljuc]) ? d[kljuc] : null;
  return arr ? { podatki: arr as T[] } : { napaka: `Pričakovan seznam ali objekt s poljem "${kljuc}".` };
}

const MAX_BESEDILO = 200_000;

async function beriBesedilo(p: string): Promise<string | null> {
  try {
    return (await fs.readFile(p, "utf8")).slice(0, MAX_BESEDILO);
  } catch {
    return null;
  }
}

async function beriPoskus(ai: AiKoda, mapa: string, poskus: string): Promise<Poskus> {
  const p = path.join(mapa, poskus);
  const vse = await datoteke(p);
  const najdi = (...imena: string[]) => {
    for (const ime of imena) {
      const d = vse.find((x) => x.ime.toLowerCase() === ime);
      if (d) return d.pot;
    }
    return null;
  };
  return {
    ai,
    poskus,
    meta: await beriJson(path.join(p, "meta.json")),
    deli: seznam(await beriJson(path.join(p, "deli.json")), "deli"),
    koraki: seznam(await beriJson(path.join(p, "koraki.json")), "koraki"),
    porocilo: await beriBesedilo(path.join(p, "porocilo.md")),
    spoznanja: await beriBesedilo(path.join(p, "spoznanja.md")),
    video: najdi("video.mp4", "video.webm"),
    predogled: najdi("predogled.png", "predogled.jpg"),
    datoteke: vse,
  };
}

// ---------- AI-ji (trening/ai.json) ----------

const AI_JSON = path.join(KOREN, "ai.json");
/** Imena map v modelu, ki ne smejo biti koda AI-ja. */
const REZERVIRANO = new Set(["vhod", "polizdelki", "prompti", CELOTA]);

export const jeKodaAi = (v: unknown): v is AiKoda => typeof v === "string" && jeVarnoIme(v) && !REZERVIRANO.has(v);

export async function beriAi(): Promise<AiModel[]> {
  const j = await beriJson<AiModel[]>(AI_JSON);
  if (j && "napaka" in j) throw new Error(`ai.json: ${j.napaka}`);
  return j?.podatki.filter((a) => jeKodaAi(a.koda)) ?? PRIVZETI_AI;
}

/** Shrani nastavitve AI-jev. Obstoječega AI-ja ni mogoče odstraniti (samo izklopiti), ker je koda ime mape poskusov. */
export async function shraniAi(vnos: unknown) {
  if (!Array.isArray(vnos)) throw new Error("Neveljaven seznam AI.");
  const novi: AiModel[] = (vnos as Partial<AiModel>[]).map((a) => {
    const niz = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
    if (!jeKodaAi(a.koda)) throw new Error(`Koda AI "${a.koda}" ni veljavna (male črke, številke, - ali _).`);
    if (!niz(a.naziv, 80)) throw new Error(`Vpiši ime za AI "${a.koda}".`);
    const logo = niz(a.logo, 300_000);
    if (logo && !/^\/ai\/[\w.-]+$/.test(logo) && !/^data:image\/(png|jpeg|svg\+xml|webp);base64,/.test(logo)) throw new Error(`Logo za "${a.koda}" ni veljavna slika.`);
    return { koda: a.koda, naziv: niz(a.naziv, 80), orodje: niz(a.orodje, 80), model: niz(a.model, 80), logo, aktiven: !!a.aktiven, privzet: !!a.privzet && !!a.aktiven };
  });
  if (new Set(novi.map((a) => a.koda)).size !== novi.length) throw new Error("Kode AI morajo biti različne.");
  for (const s of await beriAi()) if (!novi.some((a) => a.koda === s.koda)) throw new Error(`AI "${s.koda}" ni mogoče odstraniti, samo izklopiti.`);
  await zapisiJson(AI_JSON, novi);
}

async function beriModel(id: string, aiji: AiModel[]): Promise<TreningModel> {
  const m = path.join(MODELI, id);
  const info = await beriJson<ModelInfo>(path.join(m, "model.json"));
  const polizdelki = await beriJson<Polizdelki>(path.join(m, "polizdelki.json"));
  const poskusi: TreningModel["poskusi"] = {};
  for (const del of [CELOTA, ...(await mape(path.join(m, "polizdelki")))]) {
    poskusi[del] = {};
    for (const { koda } of aiji) {
      const mapa = path.join(m, mapaAi(koda, del));
      const p = await Promise.all((await mape(mapa)).map((x) => beriPoskus(koda, mapa, x)));
      if (p.length) poskusi[del][koda] = p;
    }
  }
  const izbrani = info && "podatki" in info ? (info.podatki.ai ?? []) : [];
  const imaPoskus = (k: string) => Object.values(poskusi).some((po) => po[k]?.length);
  const ai = aiji.filter((a) => izbrani.includes(a.koda) || imaPoskus(a.koda)).map((a) => a.koda);
  const ocene = await beriJson<Record<string, Ocena>>(path.join(m, "ocene.json"));
  return {
    id,
    info,
    vhod: await datoteke(path.join(m, "vhod")),
    slika: (await obstaja(path.join(m, "slika.png"))) ? `modeli/${id}/slika.png` : null,
    poskusi,
    ai: ai.length ? ai : aiji.filter((a) => a.aktiven && a.privzet).map((a) => a.koda),
    polizdelki,
    ocene: ocene && "podatki" in ocene ? ocene.podatki : {},
    prompti: await beriJson<Record<string, PromptNavodila>>(path.join(m, "prompti.json")),
    priloge: await datoteke(path.join(m, "prompti"), 5000),
  };
}

export async function beriIndeks(): Promise<TreningIndeks> {
  const razlog = razlogIzklopa();
  if (razlog) return { omogoceno: false, razlog };
  if (!(await obstaja(KOREN))) return { omogoceno: false, razlog: "Mapa trening/ ne obstaja v projektu." };
  const ai = await beriAi();
  const modeli = await Promise.all((await mape(MODELI)).map((id) => beriModel(id, ai)));
  return { omogoceno: true, vir: "lokalno", koren: KOREN, modeli, ai, znanje: await beriBesedilo(path.join(KOREN, "ZNANJE.md")) };
}

// ---------- pisanje (samo aplikacija: ocene, model, polizdelki, AI-ji) ----------

async function zapisiJson(p: string, podatki: unknown) {
  const zacasna = `${p}.${process.pid}.tmp`;
  await fs.writeFile(zacasna, `${JSON.stringify(podatki, null, 2)}\n`, "utf8");
  await fs.rename(zacasna, p);
}

export async function shraniOceno(model: string, kljuc: string, ocena: Ocena) {
  const p = path.join(MODELI, model, "ocene.json");
  const obstojece = await beriJson<Record<string, Ocena>>(p);
  if (obstojece && "napaka" in obstojece) throw new Error(`ocene.json: ${obstojece.napaka}`);
  await zapisiJson(p, { ...(obstojece?.podatki ?? {}), [kljuc]: ocena });
}

export type VhodnaDatoteka = { ime: string; podatki: Buffer };

const PYTHON = path.join(KOREN, "okolje", "fable", process.platform === "win32" ? "venv312/Scripts/python.exe" : "venv312/bin/python");
const SKRIPTA_SLIKA = path.join(KOREN, "orodja", "slika_modela.py");

/**
 * Sličica modela iz STEP (trening/orodja/slika_modela.py v okolju trening/okolje/fable).
 * Vrne null ob uspehu, sicer opis napake (npr. okolje ni nameščeno).
 */
export async function ustvariSliko(id: string): Promise<string | null> {
  if (!jeVarnoIme(id)) return "Neveljaven model.";
  if (!(await obstaja(PYTHON))) return `Ni Python okolja (${path.relative(process.cwd(), PYTHON)}) - sličico ustvari ročno s trening/orodja/slika_modela.py.`;
  const { execFile } = await import("node:child_process");
  return new Promise((resolve) => {
    execFile(PYTHON, [SKRIPTA_SLIKA, id], { cwd: process.cwd(), timeout: 5 * 60_000, windowsHide: true }, (napaka, _izhod, err) => {
      if (!napaka) return resolve(null);
      const zadnja = String(err || napaka.message).trim().split(/\r?\n/).pop();
      resolve(`Sličice ni bilo mogoče ustvariti: ${zadnja}`);
    });
  });
}

async function zapisiVhod(m: string, vhod: VhodnaDatoteka[]) {
  for (const f of vhod) {
    const deli = f.ime.split("/").map((d) => path.basename(d).replace(/[^\w.\- ]/g, "_")).filter((d) => d && d !== "." && d !== "..");
    if (!deli.length) continue;
    const cilj = path.join(m, "vhod", ...deli);
    await fs.mkdir(path.dirname(cilj), { recursive: true });
    await fs.writeFile(cilj, f.podatki);
  }
}

/** Ustvari mapo modela (model.json, vhod/, mape izbranih AI) in shrani datoteke v vhod/ (podmape dovoljene, npr. slike/x.png). */
export async function ustvariModel(id: string, info: ModelInfo, vhod: VhodnaDatoteka[]) {
  const m = path.join(MODELI, id);
  if (await obstaja(m)) throw new Error(`Model "${id}" že obstaja.`);
  const aiji = await beriAi();
  const ai = aiji.filter((a) => (info.ai ? info.ai.includes(a.koda) : a.aktiven && a.privzet)).map((a) => a.koda);
  if (!ai.length) throw new Error("Izberi vsaj en AI za trening.");
  await fs.mkdir(path.join(m, "vhod"), { recursive: true });
  for (const koda of ai) await fs.mkdir(path.join(m, koda), { recursive: true });
  await zapisiJson(path.join(m, "model.json"), { ...info, ai });
  await zapisiVhod(m, vhod);
}

async function mapaModela(id: string) {
  const m = path.join(MODELI, id);
  if (!jeVarnoIme(id) || !(await obstaja(m))) throw new Error("Model ne obstaja.");
  return m;
}

/** Doda STEP / kosovnico obstoječemu modelu (datoteko z istim imenom zamenja). */
export async function dodajVhod(id: string, vhod: VhodnaDatoteka[]) {
  await zapisiVhod(await mapaModela(id), vhod);
}

/** AI-ji modela; AI s poskusi vedno ostane viden (glej beriModel). */
export async function shraniAiModela(id: string, ai: unknown) {
  const p = path.join(await mapaModela(id), "model.json");
  const znani = (await beriAi()).map((a) => a.koda);
  const izbrani = znani.filter((k) => Array.isArray(ai) && ai.includes(k));
  if (!izbrani.length) throw new Error("Izberi vsaj en AI.");
  const info = await beriJson<ModelInfo>(p);
  if (info && "napaka" in info) throw new Error(`model.json: ${info.napaka}`);
  await zapisiJson(p, { ...(info?.podatki ?? {}), ai: izbrani });
}

/** Naziv in opis modela; ime mape (ID) se ne spreminja. Naziv je tudi v bloku polizdelkov v ZNANJE.md. */
export async function shraniPodatkeModela(id: string, vnos: { naziv?: unknown; opis?: unknown }) {
  const p = path.join(await mapaModela(id), "model.json");
  const naziv = String(vnos.naziv ?? "").trim();
  const opis = String(vnos.opis ?? "").trim();
  if (!naziv) throw new Error("Vpiši naziv modela.");
  if (naziv.length > MAX_NAZIV) throw new Error(`Naziv je predolg (največ ${MAX_NAZIV} znakov).`);
  if (opis.length > MAX_OPIS) throw new Error("Opis je predolg (največ 10.000 znakov).");
  const info = await beriJson<ModelInfo>(p);
  if (info && "napaka" in info) throw new Error(`model.json: ${info.napaka}`);
  await zapisiJson(p, { ...(info?.podatki ?? {}), naziv, opis });
  await osveziZnanje();
}

/** STEP drevo in kosovnica modela (samo imena in količine, brez geometrije). */
export async function sestavaModela(id: string) {
  const m = await mapaModela(id);
  const dat = await datoteke(path.join(m, "vhod"));
  return beriSestavo(dat.map((d) => ({ abs: path.join(m, "vhod", d.ime), ime: d.ime, cas: d.cas, velikost: d.velikost })));
}

export async function shraniPolizdelke(id: string, vnos: unknown) {
  const m = await mapaModela(id);
  const v = vnos as Partial<Polizdelki> | null;
  if (!v || !Array.isArray(v.polizdelki)) throw new Error("Neveljavna definicija polizdelkov.");
  const niz = (x: unknown, max = 200) => String(x ?? "").slice(0, max);
  const cisti: Polizdelki = {
    potrjeno: v.potrjeno ? { datum: niz(v.potrjeno.datum, 40), step: niz(v.potrjeno.step, 400), kosovnica: niz(v.potrjeno.kosovnica, 400) } : null,
    polizdelki: v.polizdelki.map((p) => {
      if (!jeKodaAi(p.koda)) throw new Error(`Koda polizdelka "${p.koda}" ni veljavna.`);
      if (!niz(p.naziv).trim()) throw new Error("Vpiši naziv polizdelka.");
      return {
        koda: p.koda,
        naziv: niz(p.naziv).trim(),
        opis: niz(p.opis, 2000).trim(),
        visible: p.visible !== false,
        elementi: (p.elementi ?? []).map((e) => ({
          vir: e.vir === "step" ? ("step" as const) : ("kosovnica" as const),
          pot: niz(e.pot, 400),
          sifra: niz(e.sifra),
          proiz: niz(e.proiz),
          oznaka: niz(e.oznaka),
          naziv: niz(e.naziv),
          klasifikat: niz(e.klasifikat),
          kolicina: Number(e.kolicina) || 0,
        })),
      };
    }),
  };
  if (new Set(cisti.polizdelki.map((p) => p.koda)).size !== cisti.polizdelki.length) throw new Error("Kode polizdelkov morajo biti različne.");
  await zapisiJson(path.join(m, "polizdelki.json"), cisti);
  await osveziZnanje();
}

const ZNANJE_OD = "<!-- POLIZDELKI:ZACETEK (piše aplikacija, ne urejaj ročno) -->";
const ZNANJE_DO = "<!-- POLIZDELKI:KONEC -->";

/** Definicije polizdelkov vseh modelov zapiše v označen blok v ZNANJE.md; ostalo besedilo ostane nedotaknjeno. */
async function osveziZnanje() {
  const p = path.join(KOREN, "ZNANJE.md");
  const besedilo = await fs.readFile(p, "utf8").catch(() => "# Znanje training grounda\n");
  const aiji = await beriAi();
  const bloki: string[] = [];
  for (const id of await mape(MODELI)) {
    const m = await beriModel(id, aiji);
    const info = m.info && "podatki" in m.info ? m.info.podatki : null;
    const pol = polizdelkiModela(m);
    // model iz zahteve podeduje definicijo družine - v znanju je že pri izvornem modelu
    if (!pol.length || info?.zahteva_id) continue;
    bloki.push(
      `### ${info?.naziv ?? id} (\`modeli/${id}/polizdelki.json\`)`,
      "",
      `- PRAVILO: Število videov: ${pol.length + 1} - celoten izdelek in polizdelke ${pol.map((x) => x.naziv).join(", ")}. (vir: definicija polizdelkov)`,
      ...pol.map((x) => {
        const v = vrhnji(x.elementi);
        const opis = v.slice(0, 12).map((e) => `${e.naziv} (${[e.proiz, e.oznaka].filter(Boolean).join(", ") || e.pot})`).join("; ");
        return `- PRAVILO: Polizdelek **${x.naziv}** (${x.elementi.length} elementov): ${opis}${v.length > 12 ? `; in še ${v.length - 12}` : ""}.${x.opis ? ` ${x.opis.replace(/\s+/g, " ")}` : ""}`;
      }),
      "",
    );
  }
  const blok = bloki.length
    ? [
        ZNANJE_OD,
        "## Polizdelki po modelih",
        "",
        "Pri drugi različici iste družine so šifre drugačne: ustrezen sklop poišči po nazivu, klasifikatu in mestu v kosovnici. Če ni enoličen, ga označi kot `ni znano / zahteva potrditev`.",
        "",
        ...bloki,
        ZNANJE_DO,
      ].join("\n")
    : "";
  const a = besedilo.indexOf(ZNANJE_OD);
  const b = besedilo.indexOf(ZNANJE_DO);
  let novo = besedilo;
  if (a >= 0 && b > a) novo = blok ? besedilo.slice(0, a) + blok + besedilo.slice(b + ZNANJE_DO.length) : besedilo.slice(0, a).trimEnd() + "\n\n" + besedilo.slice(b + ZNANJE_DO.length).trimStart();
  else if (blok) {
    const cad = besedilo.indexOf("\n## CAD uvoz");
    novo = cad >= 0 ? `${besedilo.slice(0, cad + 1)}${blok}\n\n${besedilo.slice(cad + 1)}` : `${besedilo.trimEnd()}\n\n${blok}\n`;
  }
  if (novo !== besedilo) await fs.writeFile(p, novo, "utf8");
}

// ---------- navodila promptov (prompti.json, prompti/<del>/<ai>/<poskus>/) ----------

export type KljucPrompta = { model: string; del: string; ai: string; poskus: string };

/** Preveri ključ; spreminja se lahko samo prompt, iz katerega poskus še ni nastal. */
async function preveriPrompt({ model, del, ai, poskus }: KljucPrompta) {
  const m = await mapaModela(model);
  if (!jeVarnoIme(del) || !/^\d{2,3}$/.test(poskus) || !(await beriAi()).some((a) => a.koda === ai)) throw new Error("Neveljaven del / AI / poskus.");
  if (await obstaja(path.join(m, mapaAi(ai, del), poskus))) throw new Error(`Poskus ${poskus} je že začet - klikni Osveži.`);
  return m;
}

export async function shraniPrompt(k: KljucPrompta, komentar: unknown) {
  const p = path.join(await preveriPrompt(k), "prompti.json");
  const obstojece = await beriJson<Record<string, PromptNavodila>>(p);
  if (obstojece && "napaka" in obstojece) throw new Error(`prompti.json: ${obstojece.napaka}`);
  const besedilo = String(komentar ?? "").trim();
  if (besedilo.length > 10_000) throw new Error("Navodila so predolga (največ 10.000 znakov).");
  await zapisiJson(p, { ...obstojece?.podatki, [kljucOcene(k.ai, k.poskus, k.del)]: { komentar: besedilo, datum: new Date().toISOString() } });
}

const MAX_PRILOGA = 20 * 1024 ** 2;

/** Doda priloge prompta; datoteka z enakim imenom dobi pripono -2, -3 ... */
export async function dodajPriloge(k: KljucPrompta, files: File[]) {
  const m = await preveriPrompt(k);
  if (!files.length) throw new Error("Ni datotek (ali so prazne).");
  for (const f of files) {
    if (!jePriloga(f.name)) throw new Error(`${f.name}: vrsta datoteke ni dovoljena (slike, PDF, besedilo, Excel, Word).`);
    if (f.size > MAX_PRILOGA) throw new Error(`${f.name}: datoteka je večja od 20 MB.`);
  }
  const mapa = path.join(m, mapaPriloge(k.ai, k.poskus, k.del));
  await fs.mkdir(mapa, { recursive: true });
  for (const f of files) {
    const kon = path.extname(f.name).toLowerCase();
    const ime = vKodo(path.basename(f.name, path.extname(f.name))) || "priloga";
    const { podatki } = await izFile(f);
    for (let i = 1; ; i++) {
      try {
        await fs.writeFile(path.join(mapa, `${ime}${i > 1 ? `-${i}` : ""}${kon}`), podatki, { flag: "wx" });
        break;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
      }
    }
  }
}

export async function odstraniPrilogo(k: KljucPrompta, ime: string) {
  const m = await preveriPrompt(k);
  if (!/^[a-z0-9][a-z0-9.-]*$/.test(ime) || !jePriloga(ime)) throw new Error("Neveljavna priloga.");
  await fs.rm(path.join(m, mapaPriloge(k.ai, k.poskus, k.del), ime), { force: true });
}

export async function izFile(f: File): Promise<VhodnaDatoteka> {
  return { ime: f.name, podatki: Buffer.from(await f.arrayBuffer()) };
}

// ---------- Supabase z žetonom prijavljenega uporabnika (RLS velja kot v brskalniku) ----------

export function zetonIz(req: Request): string | null {
  const glava = req.headers.get("authorization");
  return glava?.startsWith("Bearer ") ? glava.slice(7) : new URL(req.url).searchParams.get("t");
}

function sbZa(zeton: string) {
  if (!URL_SB || !KLJUC_SB) throw new Error("Supabase ni nastavljen (.env.local).");
  return createClient(URL_SB, KLJUC_SB, {
    global: { headers: { Authorization: `Bearer ${zeton}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const BUCKET_TRENING = "wi_trening";
const BUCKET_VHOD = "wi_ai_vhod";

function sbNapaka(e: { message: string; code?: string } | null, kje: string) {
  if (!e) return;
  if (/column/i.test(e.message) && /slika/i.test(e.message)) {
    throw new Error("Stolpec za sličico ne obstaja - zaženi migracijo supabase/migrations/005_ai_slika_modela.sql.");
  }
  if (/wi_ai_druzine/.test(e.message) || /no unique or exclusion constraint/i.test(e.message) || (/column/i.test(e.message) && /\b(podatki|del|druzina_id|videi|videi_podatki)\b/.test(e.message))) {
    throw new Error("Baza še nima družin in polizdelkov - zaženi migracijo supabase/migrations/006_ai_proces.sql.");
  }
  if (e.code === "42P01" || /does not exist|schema cache/i.test(e.message)) {
    throw new Error("Tabele AI orodij ne obstajajo - zaženi migracijo supabase/migrations/004_ai_orodja.sql.");
  }
  throw new Error(`${kje}: ${e.message}`);
}

const VRSTA_VSEBINE: Record<string, string> = { ".mp4": "video/mp4", ".webm": "video/webm", ".png": "image/png", ".jpg": "image/jpeg" };

/**
 * Objavi trening na produkcijo: modeli, poskusi (meta, deli, koraki, poročila, ocene) in ZNANJE.md v tabele,
 * video in predogled v bucket wi_trening. Datoteke, ki so že naložene z isto velikostjo, preskoči.
 */
export async function objaviNaProdukcijo(zeton: string, samoModel?: string) {
  const sb = sbZa(zeton);
  const indeks = await beriIndeks();
  if (!indeks.omogoceno) throw new Error(indeks.razlog);
  const zdaj = new Date().toISOString();
  let poskusov = 0;
  let datotek = 0;

  // migracijo preveri pred prvim zapisom, da objava ne ostane na pol
  const { error: e0 } = await sb.from("wi_ai_poskusi").select("del").limit(1);
  sbNapaka(e0, "Poskusi");

  const modeli = indeks.modeli.filter((m) => !samoModel || m.id === samoModel);
  for (const m of modeli) {
    const info = m.info && "podatki" in m.info ? m.info.podatki : null;
    const { data: vrstica, error } = await sb
      .from("wi_ai_modeli")
      .upsert(
        {
          koda: m.id,
          naziv: info?.naziv ?? m.id, opis: info?.opis ?? null, zahteva_id: info?.zahteva_id ?? null,
          podatki: { ai: m.ai, videi: info?.videi ?? null, polizdelki: m.polizdelki && "podatki" in m.polizdelki ? m.polizdelki.podatki : null },
          objavljeno_at: zdaj,
          visible: true,
        },
        { onConflict: "koda" },
      )
      .select("id")
      .single();
    sbNapaka(error, `Model ${m.id}`);
    const modelId = (vrstica as { id: number }).id;

    // sličica modela (iz STEP) -> <model>/slika.png v bucketu
    if (m.slika) {
      const abs = varnaPot(m.slika);
      const st = abs ? await fs.stat(abs) : null;
      if (abs && st) {
        const cilj = `${m.id}/slika.png`;
        const { data: obst } = await sb.storage.from(BUCKET_TRENING).list(m.id, { search: "slika.png" });
        if (Number(obst?.find((o) => o.name === "slika.png")?.metadata?.size ?? -1) !== st.size) {
          const { error: e } = await sb.storage.from(BUCKET_TRENING).upload(cilj, await fs.readFile(abs), { upsert: true, contentType: "image/png" });
          sbNapaka(e, `Nalaganje ${cilj}`);
          datotek++;
        }
        const { error: e1 } = await sb.from("wi_ai_modeli").update({ slika: cilj }).eq("id", modelId);
        sbNapaka(e1, `Sličica ${m.id}`);
      }
    }

    for (const { koda } of indeks.ai) {
      for (const { p, del, ocena } of vsiPoskusi(m, koda)) {
        const mapa = `${m.id}/${mapaAi(koda, del)}/${p.poskus}`;
        const { data: obstojece } = await sb.storage.from(BUCKET_TRENING).list(mapa);
        const velikosti = new Map((obstojece ?? []).map((o) => [o.name, Number(o.metadata?.size ?? -1)]));

        const nalozi = async (pot: string | null): Promise<{ pot: string; velikost: number } | null> => {
          if (!pot) return null;
          const abs = varnaPot(pot);
          if (!abs) return null;
          const ime = path.basename(abs);
          const cilj = `${mapa}/${ime}`;
          const st = await fs.stat(abs);
          if (velikosti.get(ime) !== st.size) {
            const { error: e } = await sb.storage
              .from(BUCKET_TRENING)
              .upload(cilj, await fs.readFile(abs), {
                upsert: true,
                contentType: VRSTA_VSEBINE[path.extname(ime).toLowerCase()] ?? "application/octet-stream",
              });
            sbNapaka(e, `Nalaganje ${cilj}`);
            datotek++;
          }
          return { pot: cilj, velikost: st.size };
        };

        const video = await nalozi(p.video);
        const predogled = await nalozi(p.predogled);
        const { error: e2 } = await sb.from("wi_ai_poskusi").upsert(
          {
            model_id: modelId,
            del,
            ai: koda,
            poskus: p.poskus,
            meta: p.meta && "podatki" in p.meta ? p.meta.podatki : null,
            deli: p.deli && "podatki" in p.deli ? p.deli.podatki : null,
            koraki: p.koraki && "podatki" in p.koraki ? p.koraki.podatki : null,
            porocilo: p.porocilo,
            spoznanja: p.spoznanja,
            video: video?.pot ?? null,
            video_velikost: video?.velikost ?? null,
            predogled: predogled?.pot ?? null,
            ocena: ocena ?? null,
            visible: true,
          },
          { onConflict: "model_id,del,ai,poskus" },
        );
        sbNapaka(e2, `Poskus ${mapa}`);
        poskusov++;
      }
    }
  }

  const { error: e3 } = await sb.from("wi_ai_besedila").upsert({ kljuc: "znanje", vsebina: indeks.znanje, visible: true }, { onConflict: "kljuc" });
  sbNapaka(e3, "ZNANJE.md");
  const { error: e4 } = await sb.from("wi_ai_nastavitve").upsert({ kljuc: "ai_modeli", vrednost: indeks.ai, visible: true }, { onConflict: "kljuc" });
  sbNapaka(e4, "Nastavitve AI");
  return { modelov: modeli.length, poskusov, datotek };
}

export type Potrditev = { model: string; druzina: string; opis: string; videi: { koda: string; ai: string | null; poskus: string | null }[];
  /** Vodja je kljub oceni pod MIN_OCENA izrecno odklenil potrditev. */
  odklenjeno?: boolean;
};

/**
 * Potrdi model za generiranje: objavi ga in njegovo družino odklene za razvojnike
 * (posnetek polizdelkov, izbranih videov in znanja). Družina z istim imenom se posodobi.
 */
export async function potrdiDruzino(zeton: string, v: Potrditev) {
  const sb = sbZa(zeton);
  const naziv = String(v.druzina ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (!naziv) throw new Error("Vpiši ali izberi družino.");
  const { data: obst, error: e1 } = await sb.from("wi_ai_druzine").select("id, naziv");
  sbNapaka(e1, "Družine");

  const indeks = await beriIndeks();
  if (!indeks.omogoceno) throw new Error(indeks.razlog);
  const m = indeks.modeli.find((x) => x.id === v.model);
  if (!m) throw new Error("Model ne obstaja.");
  const mozni = videiModela(m);
  const videi: DruzinaVideo[] = [];
  for (const i of Array.isArray(v.videi) ? v.videi : []) {
    const d = mozni.find((x) => x.koda === i.koda);
    if (!d) throw new Error(`Video "${i.koda}" ne obstaja.`);
    const p = i.ai && i.poskus ? m.poskusi[d.koda]?.[i.ai]?.find((x) => x.poskus === i.poskus) : undefined;
    const pot = (x: string | null | undefined) => (p && x ? `${m.id}/${mapaAi(p.ai, d.koda)}/${p.poskus}/${path.basename(x)}` : null);
    videi.push({
      koda: d.koda,
      naziv: d.naziv,
      opis: d.polizdelek?.opis ?? "",
      elementi: d.polizdelek?.elementi ?? [],
      ai: p?.ai ?? null,
      poskus: p?.poskus ?? null,
      video: pot(p?.video),
      predogled: pot(p?.predogled),
      ocena: p ? povprecje(m.ocene[kljucOcene(p.ai, p.poskus, d.koda)]) : null,
    });
  }
  if (!videi.length) throw new Error("Izberi vsaj en video.");
  const nizki = videi.filter((x) => prenizka(x.ocena));
  if (nizki.length && v.odklenjeno !== true) {
    throw new Error(`Ocena je nižja od ${String(MIN_OCENA).replace(".", ",")} (${nizki.map((x) => opisOcene(x.naziv, x.ocena)).join(", ")}). Najprej odkleni potrditev.`);
  }

  await objaviNaProdukcijo(zeton, m.id);
  const { data: mv, error: e2 } = await sb.from("wi_ai_modeli").select("id").eq("koda", m.id).single();
  sbNapaka(e2, "Model");
  const { data: upor } = await sb.auth.getUser(zeton);
  const vsi = m.ai.flatMap((k) => vsiPoskusi(m, k));
  const vrstica = {
    naziv,
    opis: String(v.opis ?? "").trim().slice(0, 2000) || null,
    objavljena: true,
    model_id: (mv as { id: number }).id,
    model_koda: m.id,
    videi,
    znanje: indeks.znanje,
    povzetek: {
      poskusov: vsi.length,
      ocenjenih: vsi.filter((x) => povprecje(x.ocena) !== null).length,
      ai: indeks.ai.filter((a) => m.ai.includes(a.koda)).map((a) => a.naziv),
    } satisfies Druzina["povzetek"],
    slika: m.slika ? `${m.id}/slika.png` : null,
    objavil: upor.user?.email ?? null,
    objavljeno_at: new Date().toISOString(),
    visible: true,
  };
  const obstojeca = ((obst ?? []) as { id: number; naziv: string }[]).find((d) => d.naziv.toLowerCase() === naziv.toLowerCase());
  const { error: e3 } = obstojeca
    ? await sb.from("wi_ai_druzine").update(vrstica).eq("id", obstojeca.id)
    : await sb.from("wi_ai_druzine").insert(vrstica);
  sbNapaka(e3, "Družina");
  // zahteva izven družine, iz katere je model nastal, se s potrditvijo poveže z družino
  const zid = m.info && "podatki" in m.info ? m.info.podatki.zahteva_id : undefined;
  if (zid) {
    const { data: d, error: e4 } = await sb.from("wi_ai_druzine").select("id").eq("naziv", naziv).single();
    sbNapaka(e4, "Družina");
    const { error: e5 } = await sb.from("wi_ai_zahteve").update({ druzina_id: (d as { id: number }).id }).eq("id", zid).is("druzina_id", null);
    sbNapaka(e5, "Zahteva");
  }
  return { druzina: naziv, videov: videi.length };
}

/**
 * Zahteva AI generiranja videov -> nov model v treningu: prenese datoteke iz bucketa wi_ai_vhod v
 * trening/modeli/<koda>/vhod/ (step/, kosovnica/, slike/), opis gre v model.json, zahteva dobi status v_delu.
 */
export async function zahtevaVTrening(zeton: string, zahtevaId: number) {
  const sb = sbZa(zeton);
  const { data: z, error } = await sb.from("wi_ai_zahteve").select("id, naziv, opis, oddal, model_koda, videi, videi_podatki, wi_ai_druzine(naziv)").eq("id", zahtevaId).single();
  sbNapaka(error, "Zahteva");
  const zahteva = z as unknown as {
    id: number;
    naziv: string;
    opis: string | null;
    oddal: string;
    model_koda: string | null;
    videi: string[];
    videi_podatki: DruzinaVideo[] | null;
    wi_ai_druzine: { naziv: string } | null;
  };
  if (zahteva.model_koda) throw new Error(`Zahteva je že v treningu (model ${zahteva.model_koda}).`);

  const { data: dat, error: e2 } = await sb
    .from("wi_ai_zahteve_datoteke")
    .select("vrsta, ime, pot")
    .eq("zahteva_id", zahtevaId)
    .eq("visible", true);
  sbNapaka(e2, "Datoteke zahteve");

  const MAPA: Record<string, string> = { step: "step", kosovnica: "kosovnica", slika: "slike", drugo: "drugo" };
  const vhod: VhodnaDatoteka[] = [];
  for (const d of (dat ?? []) as { vrsta: string; ime: string; pot: string }[]) {
    const { data: blob, error: e3 } = await sb.storage.from(BUCKET_VHOD).download(d.pot);
    sbNapaka(e3, `Prenos ${d.ime}`);
    vhod.push({ ime: `${MAPA[d.vrsta] ?? "drugo"}/${d.ime}`, podatki: Buffer.from(await blob!.arrayBuffer()) });
  }

  const koda = `z${zahteva.id}-${vKodo(zahteva.naziv, 50) || "model"}`;
  await ustvariModel(
    koda,
    {
      naziv: zahteva.naziv,
      opis: zahteva.opis ?? "",
      ustvarjen: new Date().toISOString(),
      zahteva_id: zahteva.id,
      oddal: zahteva.oddal,
      druzina: zahteva.wi_ai_druzine?.naziv,
      videi: zahteva.videi?.length ? zahteva.videi : undefined,
    },
    vhod,
  );
  await definicijaIzZahteve(koda, zahteva.videi_podatki);
  const { error: e4 } = await sb.from("wi_ai_zahteve").update({ status: "v_delu", model_koda: koda }).eq("id", zahtevaId);
  sbNapaka(e4, "Status zahteve");
  return { koda, datotek: vhod.length };
}

/** Definicija polizdelkov iz potrjene družine - AI po njej poišče ustrezne sklope v novem STEP. */
async function definicijaIzZahteve(koda: string, videi: DruzinaVideo[] | null) {
  const pol = (videi ?? []).filter((x) => x.koda !== CELOTA);
  if (!pol.length) return;
  await shraniPolizdelke(koda, {
    potrjeno: null,
    polizdelki: pol.map((x) => ({ koda: x.koda, naziv: x.naziv, opis: x.opis, elementi: x.elementi, visible: true })),
  });
}

/** Zahtevi, ki je že v treningu, je bila dodeljena družina: ime in (če je model še nima) definicija gresta v model. */
export async function uskladiZahtevo(zeton: string, zahtevaId: number) {
  const { data, error } = await sbZa(zeton).from("wi_ai_zahteve").select("model_koda, videi, videi_podatki, wi_ai_druzine(naziv)").eq("id", zahtevaId).single();
  sbNapaka(error, "Zahteva");
  const z = data as unknown as { model_koda: string | null; videi: string[]; videi_podatki: DruzinaVideo[] | null; wi_ai_druzine: { naziv: string } | null };
  if (!z.model_koda) return;
  const m = await mapaModela(z.model_koda);
  const p = path.join(m, "model.json");
  const info = await beriJson<ModelInfo>(p);
  if (info && "napaka" in info) throw new Error(`model.json: ${info.napaka}`);
  const lastna = await obstaja(path.join(m, "polizdelki.json"));
  // z lastno definicijo modela se kode videov družine ne ujemajo nujno - izbor videov ostane
  await zapisiJson(p, { ...info?.podatki, druzina: z.wi_ai_druzine?.naziv, ...(lastna || !z.videi.length ? {} : { videi: z.videi }) });
  if (!lastna) await definicijaIzZahteve(z.model_koda, z.videi_podatki);
}
