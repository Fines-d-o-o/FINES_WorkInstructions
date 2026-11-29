// AI trening - klici iz brskalnika na lokalni API (/api/trening). Vsak klic nosi žeton prijave.
import { db } from "./supabase";
import type { AiKoda, AiModel, Ocena, Polizdelki, TreningIndeks } from "./trening";
import type { Sestava } from "./sestava";
import type { KljucPrompta, Potrditev } from "./treningStreznik";

export async function zeton(): Promise<string> {
  const { data } = await db().auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error("Ni prijave.");
  return t;
}

async function odgovor<T>(r: Response): Promise<T> {
  const j = (await r.json().catch(() => ({}))) as T & { napaka?: string };
  if (!r.ok || j.napaka) throw new Error(j.napaka ?? `Napaka strežnika (${r.status}).`);
  return j;
}

export async function naloziIndeks(): Promise<{ indeks: TreningIndeks; zeton: string }> {
  const t = await zeton();
  const r = await fetch("/api/trening", { headers: { Authorization: `Bearer ${t}` }, cache: "no-store" });
  return { indeks: await odgovor<TreningIndeks>(r), zeton: t };
}

export async function shraniOceno(model: string, ai: AiKoda, poskus: string, ocena: Ocena, del: string) {
  const r = await fetch("/api/trening", {
    method: "POST",
    headers: { Authorization: `Bearer ${await zeton()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ akcija: "ocena", model, del, ai, poskus, ocena }),
  });
  await odgovor(r);
}

export async function ustvariModel(id: string, naziv: string, opis: string, ai: AiKoda[], datoteke: File[]) {
  const f = new FormData();
  f.set("id", id);
  f.set("naziv", naziv);
  f.set("opis", opis);
  f.set("ai", ai.join(","));
  for (const d of datoteke) f.append("datoteke", d);
  const r = await fetch("/api/trening", { method: "POST", headers: { Authorization: `Bearer ${await zeton()}` }, body: f });
  await odgovor(r);
}

/** URL izhodne datoteke poskusa (video, slika, JSON ...). */
export const urlDatoteke = (pot: string, t: string) =>
  `/api/trening/datoteka?pot=${encodeURIComponent(pot)}&t=${encodeURIComponent(t)}`;

async function akcija<T>(telo: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api/trening", {
    method: "POST",
    headers: { Authorization: `Bearer ${await zeton()}`, "Content-Type": "application/json" },
    body: JSON.stringify(telo),
  });
  return odgovor<T>(r);
}

/** Doda STEP / kosovnico obstoječemu modelu. */
export async function dodajVhod(model: string, datoteke: File[]) {
  const f = new FormData();
  f.set("akcija", "vhod");
  f.set("id", model);
  for (const d of datoteke) f.append("datoteke", d);
  const r = await fetch("/api/trening", { method: "POST", headers: { Authorization: `Bearer ${await zeton()}` }, body: f });
  await odgovor(r);
}

/** Navodila prvega prompta. */
export const shraniPrompt = (k: KljucPrompta, komentar: string) => akcija({ akcija: "prompt", ...k, komentar });
export const odstraniPrilogo = (k: KljucPrompta, ime: string) => akcija({ akcija: "odstrani-prilogo", ...k, ime });

/** Doda slike in datoteke k promptu. */
export async function dodajPriloge(k: KljucPrompta, datoteke: File[]) {
  const f = new FormData();
  f.set("akcija", "priloge");
  f.set("id", k.model);
  f.set("del", k.del);
  f.set("ai", k.ai);
  f.set("poskus", k.poskus);
  for (const d of datoteke) f.append("datoteke", d);
  await odgovor(await fetch("/api/trening", { method: "POST", headers: { Authorization: `Bearer ${await zeton()}` }, body: f }));
}

/** STEP drevo in kosovnica modela. */
export async function naloziSestavo(model: string): Promise<Sestava> {
  const r = await fetch(`/api/trening?sestava=${encodeURIComponent(model)}`, { headers: { Authorization: `Bearer ${await zeton()}` }, cache: "no-store" });
  return odgovor<Sestava>(r);
}

export const shraniAi = (ai: AiModel[]) => akcija({ akcija: "ai", ai });
export const shraniAiModela = (model: string, ai: AiKoda[]) => akcija({ akcija: "ai-modela", model, ai });
/** Naziv in opis modela (mapa ostane ista). */
export const shraniPodatkeModela = (model: string, naziv: string, opis: string) => akcija({ akcija: "uredi-model", model, naziv, opis });
export const shraniPolizdelke = (model: string, polizdelki: Polizdelki) => akcija({ akcija: "polizdelki", model, polizdelki });
/** Objavi model in odklene družino za generiranje. */
export const potrdiDruzino = (potrditev: Potrditev) => akcija<{ druzina: string; videov: number }>({ akcija: "potrdi", potrditev });

/** Družino, dodeljeno zahtevi, zapiše tudi v njen model (samo lokalni strežnik). */
export const uskladiZahtevo = (id: number) => akcija({ akcija: "uskladi-zahtevo", id });

/** Objavi trening na produkcijo (samo lokalni strežnik). */
export const objaviTrening = () => akcija<{ modelov: number; poskusov: number; datotek: number }>({ akcija: "objavi" });

/** Zahtevo AI generiranja videov prenese v nov model treninga (samo lokalni strežnik) in ustvari sličico iz STEP. */
export const zahtevaVTrening = (id: number) =>
  akcija<{ koda: string; datotek: number; slikaNapaka: string | null }>({ akcija: "zahteva", id });

/** (Ponovno) ustvari sličico modela iz STEP (samo lokalni strežnik). */
export const ustvariSliko = (model: string) => akcija<{ ok: true }>({ akcija: "slika", model });

/** Ali aplikacija teče na lokalnem strežniku (mapa trening/ in lokalne akcije). */
export async function jeLokalno(): Promise<boolean> {
  try {
    const r = await fetch("/api/trening?stanje=1", { cache: "no-store" });
    const j = (await r.json()) as { lokalno?: boolean };
    return !!j.lokalno;
  } catch {
    return false;
  }
}
