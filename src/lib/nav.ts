import type { LucideIcon } from "lucide-react";
import { BookOpenText, Clapperboard, Factory, Link2, ListChecks, Database, FolderCog, Settings, Sparkles, UserCog } from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  hint: string;
  kmalu?: boolean;
  /** Značka s številom (npr. čakajoče AI zahteve). */
  znacka?: "ai-zahteve";
  /** Podmeni: klik na postavko ga razpre (postavka sama ni stran). */
  children?: NavItem[];
};

/** Razdelek modula - v meniju oranžen naslov in tanka oranžna črta. */
export type NavSekcija = {
  label: string;
  items: NavItem[];
};

/** Modul aplikacije (npr. Proizvodnja, Admin). */
export type NavGroup = {
  label: string;
  icon: LucideIcon;
  sekcije: NavSekcija[];
  /** Modul je pritrjen na spodnji rob menija. */
  dno?: boolean;
};

/** Meni pokaže samo strani, do katerih ima uporabnik dostop (dostop.ts). Poti so tudi ključi dostopa - ne spreminjaj jih. */
export const NAV: NavGroup[] = [
  {
    label: "Proizvodnja",
    icon: Factory,
    sekcije: [
      {
        label: "Rutinsko delo",
        items: [
          {
            label: "Navodila",
            href: "/proizvodnja/navodila",
            icon: BookOpenText,
            hint: "Preglej vsa navodila za delo",
          },
        ],
      },
    ],
  },
  {
    label: "Priprava navodil",
    icon: FolderCog,
    sekcije: [
      {
        label: "AI orodja",
        items: [
          {
            label: "AI trening",
            href: "/admin/trening",
            icon: Sparkles,
            hint: "Treniraj AI in potrdi družine",
          },
          {
            label: "AI generiranje videov",
            href: "/admin/ai-video",
            icon: Clapperboard,
            hint: "Oddaj zahtevo za potrjeno družino",
            znacka: "ai-zahteve",
          },
        ],
      },
      {
        label: "Podatki navodil",
        items: [
          {
            label: "Programi",
            href: "/admin/programi",
            icon: ListChecks,
            hint: "Izdelava in urejanje programov navodil",
          },
          {
            label: "Povezave",
            href: "/admin/povezave",
            icon: Link2,
            hint: "Poveži programe navodil z identi",
          },
          {
            label: "Nastavitve",
            href: "/admin/nastavitve",
            icon: Settings,
            hint: "Sekcije, podsekcije in uvoz šifer",
          },
        ],
      },
    ],
  },
  {
    label: "Podatki",
    icon: Database,
    dno: true,
    sekcije: [
      {
        label: "Nastavitve",
        items: [
          {
            label: "Dostop uporabnikov",
            href: "/podatki/nastavitve",
            icon: UserCog,
            hint: "Določi, katere strani vidi uporabnik",
          },
        ],
      },
    ],
  },
];

/** Ali je stran (ali njena podstran) na poti `href`. */
const naPoti = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** Postavka z najdaljšim ujemanjem poti. */
export function aktivnaPostavka(items: NavItem[], pathname: string): NavItem | null {
  return (
    items
      .filter((i) => naPoti(pathname, i.href))
      .sort((a, b) => b.href.length - a.href.length)[0] ?? null
  );
}

export function findNav(pathname: string) {
  for (const group of NAV) {
    for (const sekcija of group.sekcije) {
      const item = aktivnaPostavka(sekcija.items, pathname);
      if (item) return { group, sekcija, item, sub: item.children ? aktivnaPostavka(item.children, pathname) : null };
    }
  }
  return null;
}

/** Pot strani, po kateri se preverja dostop. Domača stran (skeniranje) in prikaz navodila sodita k Navodilom. */
export function stranZaDostop(pathname: string): string | null {
  if (pathname === "/" || pathname.startsWith("/navodila/")) return "/proizvodnja/navodila";
  const c = findNav(pathname);
  return c ? (c.sub?.href ?? c.item.href) : null;
}

/** Meni samo s stranmi, ki jih `ima` dovoli (prazni razdelki in moduli izpadejo). */
export function filtrirajNav(ima: (href: string) => boolean): NavGroup[] {
  return NAV.map((g) => ({
    ...g,
    sekcije: g.sekcije
      .map((s) => ({
        ...s,
        items: s.items
          .map((i) => (i.children ? { ...i, children: i.children.filter((c) => ima(c.href)) } : i))
          .filter((i) => (i.children ? i.children.length > 0 : ima(i.href))),
      }))
      .filter((s) => s.items.length > 0),
  })).filter((g) => g.sekcije.length > 0);
}

/** Vse strani (postavke brez podmenija + postavke podmenijev). */
export function listiNav(items: NavItem[]): NavItem[] {
  return items.flatMap((i) => i.children ?? [i]);
}

/** Kam pelje gumb "Nazaj": na nadrejeno stran (strani iz menija in navodila vodijo domov). */
export function parentHref(pathname: string): string {
  const deli = pathname.split("/").filter(Boolean);
  deli.pop();
  const nadrejena = `/${deli.join("/")}`;
  const strani = NAV.flatMap((g) => g.sekcije.flatMap((s) => listiNav(s.items)));
  if (strani.some((i) => i.href === pathname)) return "/";
  return strani.some((i) => i.href === nadrejena) ? nadrejena : "/";
}
