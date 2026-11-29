// Družine, ki jih je vodja razvoja v AI treningu potrdil za generiranje (Supabase: wi_ai_druzine).
// Seznam je prost (ni vezan na družine v Production). Zaklep preverja tudi baza (trigger na wi_ai_zahteve).
import { db, napaka } from "./supabase";
import type { PolizdelekElement } from "./trening";

/** Video družine: celoten izdelek ('celota') ali polizdelek, s posnetkom definicije in primerom iz treninga. */
export type DruzinaVideo = {
  koda: string;
  naziv: string;
  opis: string;
  elementi: PolizdelekElement[];
  ai: string | null;
  poskus: string | null;
  video: string | null;
  predogled: string | null;
  ocena: number | null;
};

export type Druzina = {
  id: number;
  naziv: string;
  opis: string | null;
  objavljena: boolean;
  model_koda: string | null;
  videi: DruzinaVideo[];
  znanje: string | null;
  povzetek: { poskusov: number; ocenjenih: number; ai: string[] } | null;
  slika: string | null;
  objavil: string | null;
  objavljeno_at: string | null;
};

/** Vse družine, tudi zaklenjene. */
export async function naloziDruzine(): Promise<Druzina[]> {
  const { data, error } = await db()
    .from("wi_ai_druzine")
    .select("id, naziv, opis, objavljena, model_koda, videi, znanje, povzetek, slika, objavil, objavljeno_at")
    .eq("visible", true)
    .order("naziv");
  napaka(error);
  return (data ?? []) as Druzina[];
}

/** Podpisani URL-ji sličic, predogledov in videov (6 ur). */
export async function urljiDruzin(druzine: Druzina[]): Promise<Record<string, string>> {
  const poti = [...new Set(druzine.flatMap((d) => [d.slika, ...d.videi.flatMap((v) => [v.video, v.predogled])]).filter((x): x is string => !!x))];
  if (!poti.length) return {};
  const { data, error } = await db().storage.from("wi_trening").createSignedUrls(poti, 6 * 3600);
  napaka(error);
  const urlji: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) urlji[d.path] = d.signedUrl;
  return urlji;
}

/** Zaklene družino: razvojniki zanjo ne morejo več oddati zahteve. */
export async function zakleniDruzino(id: number) {
  const { error } = await db().from("wi_ai_druzine").update({ objavljena: false }).eq("id", id);
  napaka(error);
}

/** Nova zaklenjena družina (npr. iz zahteve izven družine). */
export async function ustvariDruzino(naziv: string): Promise<number> {
  const { data, error } = await db()
    .from("wi_ai_druzine")
    .insert({ naziv: naziv.trim().replace(/\s+/g, " ") })
    .select("id")
    .single();
  if (error?.code === "23505") throw new Error("Družina s tem imenom že obstaja.");
  napaka(error);
  return (data as { id: number }).id;
}

/** Vodja zahtevi dodeli družino in videe (posnetek definicije zapiše baza). */
export async function dodeliDruzino(zahtevaId: number, druzinaId: number, videi: string[]) {
  const { error } = await db().from("wi_ai_zahteve").update({ druzina_id: druzinaId, videi }).eq("id", zahtevaId);
  napaka(error);
}
