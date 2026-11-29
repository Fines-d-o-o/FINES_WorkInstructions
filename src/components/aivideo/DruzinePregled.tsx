"use client";

import { useState } from "react";
import Link from "next/link";
import { Clapperboard, FilePlus2, Lock } from "lucide-react";
import type { Druzina } from "@/lib/druzine";
import { ujemaIskanje } from "@/lib/iskanje";
import { FilterIskanje, FilterVrstica } from "@/components/ui/Filtri";
import { WarningText } from "@/components/ui/Notice";
import { Porocilo } from "@/components/trening/Porocilo";
import { datumCas } from "@/components/trening/oblika";

export const ocenaDruzine = (d: Druzina) => {
  const v = d.videi.map((x) => x.ocena).filter((x): x is number => x !== null);
  return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1).replace(".", ",") : "-";
};

/** Prvi korak: družine, ki jih je vodja razvoja potrdil. Klik odpre oddajo zahteve za družino. */
export function DruzinePregled({ druzine, urlji, odprte }: { druzine: Druzina[]; urlji: Record<string, string>; odprte: (id: number) => number }) {
  const [iskanje, setIskanje] = useState("");
  const vidne = druzine.filter((d) => d.objavljena && ujemaIskanje(`${d.naziv} ${d.opis ?? ""} ${d.videi.map((v) => v.naziv).join(" ")}`, iskanje));
  const potrjenih = druzine.filter((d) => d.objavljena).length;
  const zaklenjene = druzine.filter((d) => !d.objavljena);

  return (
    <div className="flex flex-col gap-4">
      <FilterVrstica>
        <FilterIskanje value={iskanje} onChange={setIskanje} placeholder="Družina ali polizdelek" hint="Išči po družini in polizdelkih" />
        <Link
          href="/admin/ai-video/brez-druzine"
          title="Oddaj zahtevo brez ustrezne družine"
          className="ml-auto inline-flex h-10 items-center gap-2 rounded-lg border border-ink-200 bg-white px-4 text-sm font-semibold text-ink-700 shadow-sm hover:bg-ink-100"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden /> Ni ustrezne družine
        </Link>
      </FilterVrstica>
      {!vidne.length &&
        (potrjenih ? (
          <p className="py-8 text-center text-sm text-ink-400">Ni družin za izbrane filtre.</p>
        ) : (
          <WarningText>
            Nobena družina še ni potrjena za generiranje. Vodja razvoja jo odklene v AI treningu: odpri model in klikni Potrdi za generiranje. Do takrat lahko oddaš zahtevo izven družine.
          </WarningText>
        ))}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {vidne.map((d) => {
          const primer = d.videi.find((v) => v.video) ?? d.videi.find((v) => v.predogled);
          const slika = primer?.predogled ?? d.slika;
          return (
            <article key={d.id} className="fp-card flex min-w-0 flex-col overflow-hidden">
              <div className="aspect-video bg-ink-100">
                {primer?.video && urlji[primer.video] ? (
                  <video
                    src={urlji[primer.video]}
                    poster={slika ? urlji[slika] : undefined}
                    controls
                    playsInline
                    preload="none"
                    title={`Primer iz treninga - ${d.naziv}`}
                    className="h-full w-full bg-ink-900 object-contain"
                  />
                ) : slika && urlji[slika] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- podpisan URL Supabase
                  <img src={urlji[slika]} alt={d.naziv} className="h-full w-full object-contain" />
                ) : (
                  <span className="flex h-full items-center justify-center text-ink-300">
                    <Clapperboard className="h-10 w-10" aria-hidden />
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4">
                <div>
                  <h2 className="text-lg font-bold text-ink-900">{d.naziv}</h2>
                  {d.opis && <p className="line-clamp-3 whitespace-pre-wrap text-sm text-ink-600">{d.opis}</p>}
                </div>
                <PovzetekDruzine d={d} odprtih={odprte(d.id)} />
                <SeznamVideov d={d} />
                <Link
                  href={`/admin/ai-video/${d.id}`}
                  title={`Oddaj zahtevo za družino ${d.naziv}`}
                  className="mt-auto inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-ink-200 bg-white px-4 text-sm font-semibold text-ink-700 shadow-sm hover:bg-ink-100"
                >
                  <Clapperboard className="h-4 w-4" aria-hidden /> Ustvari navodila
                </Link>
                <p className="text-xs text-ink-400">
                  Potrjeno {datumCas(d.objavljeno_at ?? undefined)}
                  {d.objavil && ` · ${d.objavil}`}
                </p>
              </div>
            </article>
          );
        })}
      </div>
      {zaklenjene.length > 0 && (
        <p className="flex items-start gap-2 text-xs text-ink-500">
          <Lock className="h-4 w-4 shrink-0" aria-hidden /> Zaklenjene družine: {zaklenjene.map((d) => d.naziv).join(", ")}.
        </p>
      )}
    </div>
  );
}

export function PovzetekDruzine({ d, odprtih }: { d: Druzina; odprtih: number }) {
  const polje = (naslov: string, vrednost: string | number, hint: string) => (
    <div className="rounded-lg bg-ink-50 px-2 py-2 text-center" title={hint}>
      <dt className="text-xs text-ink-500">{naslov}</dt>
      <dd className="font-bold text-ink-900">{vrednost}</dd>
    </div>
  );
  return (
    <div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {polje("Videov", d.videi.length, "Število videov, ki jih lahko naročiš")}
        {polje("Ocena", ocenaDruzine(d), "Povprečna ocena primerov iz treninga")}
        {polje("Poskusov", d.povzetek?.poskusov ?? "-", "Število poskusov v treningu")}
        {polje("Odprtih", odprtih, "Oddane in nedokončane zahteve")}
      </dl>
      {!!d.povzetek?.ai.length && <p className="mt-1 text-xs text-ink-500">Trenirano z: {d.povzetek.ai.join(", ")}</p>}
    </div>
  );
}

function SeznamVideov({ d }: { d: Druzina }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {d.videi.map((v) => (
        <span key={v.koda} className="rounded-full bg-fines-50 px-2.5 py-0.5 text-xs font-semibold text-fines-700" title={v.elementi.length ? `${v.elementi.length} elementov` : "Video celotnega izdelka"}>
          {v.naziv}
        </span>
      ))}
    </div>
  );
}

/** Znanje družine ob potrditvi (zložljivo). */
export function ZnanjeDruzine({ d }: { d: Druzina }) {
  if (!d.znanje) return null;
  return (
    <details className="fp-card p-3 sm:p-4">
      <summary className="cursor-pointer text-sm font-bold text-ink-800" title="Pokaži znanje, po katerem AI generira">
        Skupno znanje ob potrditvi
      </summary>
      <div className="mt-3">
        <Porocilo>{d.znanje}</Porocilo>
      </div>
    </details>
  );
}
