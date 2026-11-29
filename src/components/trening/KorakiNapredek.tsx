import { MIN_KORAKI, opisOdstotka, skupniNapredek, type Napredek } from "@/lib/trening";
import { NapredekKrog } from "@/components/ui/Napredek";
import { WarningText } from "@/components/ui/Notice";

export type KorakiVidea = { naziv: string; poskus: string; napredek: Napredek };

// vsak video posebej: dober video ne sme skriti drugega z odprtimi vprašanji
const podMejo = (videi: KorakiVidea[]) => videi.filter((v) => v.napredek.odstotek < MIN_KORAKI);

/** Krogec potrjenih korakov izbranih videov (vsi koraki skupaj). */
export function KorakiKrog({ videi }: { videi: KorakiVidea[] }) {
  if (!videi.length) return null;
  const n = skupniNapredek(videi.map((v) => v.napredek));
  return (
    <NapredekKrog
      odstotek={n.odstotek}
      vRedu={!podMejo(videi).length}
      napis={opisOdstotka(n)}
      hint={`Potrjeni koraki ${n.potrjenih} / ${n.vseh} (${videi.map((v) => (videi.length > 1 ? `${v.naziv}: ${v.poskus}` : v.poskus)).join(", ")})`}
    />
  );
}

/** Opozorilo pred objavo z odprtimi vprašanji; potrditve ne zaklene. */
export function KorakiOpozorilo({ videi }: { videi: KorakiVidea[] }) {
  const odprti = podMejo(videi);
  if (!odprti.length) return null;
  return (
    <WarningText>
      Potrjenih je manj kot {MIN_KORAKI} % korakov. Če se video objavi pred rešitvijo vprašanj, se lahko pojavijo odstopanja pri generaciji.
      <ul className="mt-1 list-disc pl-5 font-normal">
        {odprti.map(({ naziv, poskus, napredek: n }) => (
          <li key={naziv}>
            {naziv} ({poskus}): {n.vseh ? `${n.potrjenih} / ${n.vseh} korakov, ${opisOdstotka(n)}` : "ni korakov"}
          </li>
        ))}
      </ul>
    </WarningText>
  );
}
