import type { AiModel, Json } from "@/lib/trening";

const TRAKOVI = ["border-t-fines-500", "border-t-ink-700", "border-t-ink-400", "border-t-fines-200"];
/** Trak panela poskusa - Fines barve po vrsti; privzeti AI je oranžen. */
export const trakAi = (aiji: AiModel[], koda: string) =>
  TRAKOVI[[...aiji].sort((a, b) => Number(b.privzet) - Number(a.privzet)).findIndex((a) => a.koda === koda) % TRAKOVI.length] ?? TRAKOVI[1];

export function velikost(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(0)} KB`;
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1).replace(".", ",")} MB`;
  return `${(b / 1024 ** 3).toFixed(2).replace(".", ",")} GB`;
}

export function datumCas(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("sl-SI", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** 75 -> "1 min 15 s" */
export function trajanje(s: number | null | undefined) {
  if (s === null || s === undefined || !Number.isFinite(s) || s < 0) return "";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sek = Math.round(s % 60);
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min ${sek} s`;
  return `${sek} s`;
}

/** Čas generacije iz meta.json (konec - začetek) v sekundah. */
export function casGeneracije(zacetek?: string, konec?: string): number | null {
  if (!zacetek || !konec) return null;
  const s = (new Date(konec).getTime() - new Date(zacetek).getTime()) / 1000;
  return Number.isFinite(s) && s >= 0 ? s : null;
}

export const podatki = <T,>(j: Json<T>): T | null => (j && "podatki" in j ? j.podatki : null);
export const napakaJson = <T,>(j: Json<T>): string | null => (j && "napaka" in j ? j.napaka : null);

export const STATUS: Record<string, { label: string; cls: string }> = {
  uspeh: { label: "Uspeh", cls: "bg-ok-50 text-ok-600" },
  delno: { label: "Delno", cls: "bg-warn-50 text-warn-700" },
  neuspeh: { label: "Neuspeh", cls: "bg-nok-50 text-nok-600" },
};
