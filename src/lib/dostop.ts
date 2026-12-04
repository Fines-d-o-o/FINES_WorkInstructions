// Dostop uporabnikov po straneh (Podatki → Dostop uporabnikov), enako kot Production.
// Vse = vidi vse strani, sicer samo strani v `strani`. Zapis v bazo varujejo politike RLS (wi_ima_stran).
import { createContext, useContext } from "react";
import { NAV, filtrirajNav, listiNav, type NavGroup, type NavItem, type NavSekcija } from "./nav";
import { getSupabase } from "./supabase";

export type Uporabnik = {
  user_id: string;
  email: string;
  vse: boolean;
  strani: string[];
  zadnji_obisk: string | null;
  /** Super Admin v FinOS: vedno vse strani (migracija 008), kljukice so zaklenjene. */
  superAdmin: boolean;
  /** false = FinOS zaposlenemu ne dovoli te aplikacije (kljukice nimajo učinka). */
  finos: boolean;
};

export const DOSTOP_HREF = "/podatki/nastavitve";
export const NAVODILA_HREF = "/proizvodnja/navodila";
/** Vodja razvoja: trenira, potrjuje družine in obdeluje zahteve. */
export const TRENING_HREF = "/admin/trening";

export class Dostop {
  constructor(
    readonly vse: boolean,
    readonly strani: string[],
  ) {}

  /** null = stran brez preverjanja dostopa. */
  ima(href: string | null): boolean {
    return href === null || this.vse || this.strani.includes(href);
  }

  get nav(): NavGroup[] {
    return this.vse ? NAV : filtrirajNav((h) => this.ima(h));
  }

  /** Dovoljene strani v vrstnem redu menija. */
  get dovoljene(): NavItem[] {
    return this.nav.flatMap((g) => g.sekcije.flatMap((s) => listiNav(s.items)));
  }
}

export const POLN_DOSTOP = new Dostop(true, []);
export const DostopContext = createContext<Dostop>(new Dostop(false, []));
export const useDostop = () => useContext(DostopContext);

/** Funkcije v bazi še ni (migracija 007 ni zagnana). */
export const niFunkcije = (e: { code?: string } | null) => e?.code === "PGRST202" || e?.code === "42883";

/** Koda aplikacije v FinOS (fos_aplikacije). */
export const APLIKACIJA = "wi";

/**
 * Dostop prijavljenega (ob tem zabeleži obisk). Najprej FinOS: brez vklopljene aplikacije (zaposleni -> Dostopi ali
 * servisni račun) = null, ne glede na dostope v aplikaciji; napaka = brez dostopa. Pred migracijo 007 velja stari
 * seznam adminov, ostali vidijo Navodila.
 */
export async function naloziMojDostop(email: string | undefined): Promise<Dostop | null> {
  const sb = getSupabase();
  const apl = await sb.rpc("fos_ima_aplikacijo", { p_koda: APLIKACIJA });
  if (apl.error) throw new Error(apl.error.message);
  if (apl.data !== true) return null;
  const { data, error } = await sb.rpc("wi_moj_dostop");
  if (!error) {
    const u = data as Uporabnik;
    return new Dostop(u.vse, u.strani ?? []);
  }
  if (!niFunkcije(error)) throw new Error(error.message);
  const a = await sb.from("wi_admini").select("id").eq("visible", true).ilike("email", email ?? "").limit(1);
  return a.data?.length ? POLN_DOSTOP : new Dostop(false, [NAVODILA_HREF]);
}

/** Super Admini iz FinOS; prazno, dokler migracija 008 ni zagnana. */
async function naloziSuperAdmine(): Promise<Set<string>> {
  const { data, error } = await getSupabase().rpc("wi_super_admini");
  if (error && error.code !== "PGRST202" && error.code !== "42883") throw new Error(error.message);
  return new Set((data ?? []) as string[]);
}

export async function naloziUporabnike(): Promise<Uporabnik[]> {
  const { data, error } = await getSupabase().rpc("wi_uporabniki_seznam");
  if (niFunkcije(error)) throw new Error("v Supabase SQL Editorju zaženi 007_dostop_uporabnikov.sql");
  if (error) throw new Error(error.message);
  const superAdmini = await naloziSuperAdmine();
  return ((data ?? []) as Omit<Uporabnik, "superAdmin">[]).map((u) => ({ ...u, superAdmin: superAdmini.has(u.user_id) }));
}

export async function nastaviDostop(u: Pick<Uporabnik, "user_id" | "vse" | "strani">) {
  const { error } = await getSupabase().rpc("wi_nastavi_dostop", { p_user: u.user_id, p_vse: u.vse, p_strani: u.strani });
  if (error) throw new Error(error.message);
}

/** Vse strani iz menija (stolpci tabele dostopa), z modulom in razdelkom. */
export function vseStrani(): { group: NavGroup; sekcija: NavSekcija; item: NavItem }[] {
  return NAV.flatMap((group) => group.sekcije.flatMap((sekcija) => listiNav(sekcija.items).map((item) => ({ group, sekcija, item }))));
}
