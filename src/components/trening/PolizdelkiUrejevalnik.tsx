"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BadgeCheck, Boxes, ChevronDown, ChevronRight, Link2, ListTree, PackagePlus, Plus, Trash2, Upload } from "lucide-react";
import { vKodo, vsiPoskusi, type Polizdelek, type PolizdelekElement, type Polizdelki, type TreningModel } from "@/lib/trening";
import { UJEMANJE, primerjaj, type KosVrstica, type Sestava, type StepDel, type UjemanjeStatus, type UjemanjeVrstica } from "@/lib/sestava";
import { dodajVhod, naloziSestavo, shraniPolizdelke } from "@/lib/treningApi";
import { ujemaIskanje } from "@/lib/iskanje";
import { danesIso, prenesiXlsx } from "@/lib/excel";
import { useNeshranjeno } from "@/lib/neshranjeno";
import { Button, IconButton } from "@/components/ui/Button";
import { FilterIskanje, FilterPreklopnik, FilterVrstica } from "@/components/ui/Filtri";
import { Izvoz } from "@/components/ui/Izvoz";
import { ErrorText, Loading, SuccessText, WarningText } from "@/components/ui/Notice";
import { SaveBar } from "@/components/ui/SaveBar";
import { SortTh, TabelaOkvir, useRazvrscanje } from "@/components/ui/Tabela";
import { UvozDropzone } from "@/components/ui/UvozDropzone";
import { useToast } from "@/components/ui/Toast";
import { POLJE, OZNAKA } from "./NastavitveAi";
import { datumCas, napakaJson, podatki } from "./oblika";

const PRAZNO: Polizdelki = { polizdelki: [], potrjeno: null };
const BARVE = ["bg-fines-500", "bg-sync-500", "bg-ok-500", "bg-ink-600", "bg-warn-500", "bg-nok-500"];
const stevilo = (n: number | null) => (n === null ? "" : n.toLocaleString("sl-SI", { maximumFractionDigits: 3 }));

const izVrstice = (v: KosVrstica): PolizdelekElement => ({
  vir: "kosovnica",
  pot: v.pot,
  sifra: v.sifra,
  proiz: v.proiz,
  oznaka: v.oznaka,
  naziv: v.naziv,
  klasifikat: v.klasifikat,
  kolicina: v.kolicina,
});
const izStep = (d: Pick<StepDel, "oznaka" | "naziv" | "proiz" | "kosov">): PolizdelekElement => ({
  vir: "step",
  pot: `step:${d.oznaka}`,
  sifra: "",
  proiz: d.proiz,
  oznaka: d.oznaka,
  naziv: d.naziv,
  klasifikat: "",
  kolicina: d.kosov,
});

/**
 * Definicija polizdelkov modela v treh korakih: STEP in kosovnica -> ujemanje -> izbira elementov v drevesu.
 * Vsak polizdelek dobi svoj video (zavihek), definicija gre v polizdelki.json in v ZNANJE.md.
 */
export function PolizdelkiUrejevalnik({ model, samoBranje, onShranjeno }: { model: TreningModel; samoBranje: boolean; onShranjeno: () => Promise<void> }) {
  const notify = useToast();
  const shranjeno = useMemo(() => podatki(model.polizdelki) ?? PRAZNO, [model.polizdelki]);
  const [stanje, setStanje] = useState<Polizdelki>(shranjeno);
  const [osnova, setOsnova] = useState(shranjeno);
  // po shranjevanju ali osvežitvi z diska prevzame novo stanje
  if (osnova !== shranjeno) {
    setOsnova(shranjeno);
    setStanje(shranjeno);
  }
  const [sestava, setSestava] = useState<Sestava | null>(null);
  const [napaka, setNapaka] = useState<string | null>(null);
  const [nalagam, setNalagam] = useState<"step" | "kosovnica" | null>(null);
  const [shranjujem, setShranjujem] = useState(false);

  const preberi = useCallback(async () => {
    if (samoBranje) return;
    try {
      setSestava(await naloziSestavo(model.id));
      setNapaka(null);
    } catch (e) {
      setNapaka((e as Error).message);
    }
  }, [model.id, samoBranje]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- začetno branje STEP in kosovnice z diska
    preberi();
  }, [preberi]);

  const spremenjeno = JSON.stringify(stanje) !== JSON.stringify(shranjeno);
  useNeshranjeno(spremenjeno);

  const ujemanje = useMemo(
    () => (sestava?.step && sestava.kosovnica ? primerjaj(sestava.kosovnica.vrstice, sestava.step.deli) : null),
    [sestava],
  );

  async function shrani(v: Polizdelki, sporocilo: string) {
    setShranjujem(true);
    try {
      await shraniPolizdelke(model.id, v);
      notify("success", sporocilo);
      await onShranjeno();
    } catch (e) {
      notify("error", (e as Error).message);
    } finally {
      setShranjujem(false);
    }
  }

  async function nalozi(vrsta: "step" | "kosovnica", f: File) {
    if (!(vrsta === "step" ? /\.(stp|step)$/i : /\.xlsx?$/i).test(f.name)) {
      return notify("error", vrsta === "step" ? "Izberi datoteko .stp ali .step." : "Izberi Excel kosovnico (.xlsx ali .xls).");
    }
    setNalagam(vrsta);
    try {
      await dodajVhod(model.id, [f]);
      await preberi();
      notify("success", `${f.name} je naložena.`);
    } catch (e) {
      notify("error", (e as Error).message);
    } finally {
      setNalagam(null);
    }
  }

  if (samoBranje) return <PregledDefinicije polizdelki={shranjeno.polizdelki.filter((p) => p.visible)} />;
  if (napaka && !sestava) return <ErrorText>{napaka}</ErrorText>;
  if (!sestava) return <Loading />;

  const p = stanje.potrjeno;
  const veljavna = !!p && p.step === sestava.step?.odtis && p.kosovnica === sestava.kosovnica?.odtis;
  const imaDefinicijo = stanje.polizdelki.some((x) => x.visible);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {napakaJson(model.polizdelki) && <ErrorText>polizdelki.json: {napakaJson(model.polizdelki)}</ErrorText>}
      {napaka && <ErrorText>{napaka}</ErrorText>}

      <Podrazdelek st={1} naslov="3D model in kosovnica">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <UvozDropzone
            naslov="3D model (STEP)"
            hint="Naloži STEP celotnega izdelka"
            enota="različnih delov"
            accept=".stp,.step"
            nalagam={nalagam === "step"}
            onemogoceno={nalagam !== null}
            uvoz={sestava.step && { datoteka: sestava.step.ime, stevilo: sestava.step.deli.length, created_at: sestava.step.cas }}
            onFile={(f) => nalozi("step", f)}
          />
          <UvozDropzone
            naslov="Kosovnica (Excel)"
            hint="Naloži izvoz kosovnice iz administrativnega sistema"
            enota="vrstic"
            nalagam={nalagam === "kosovnica"}
            onemogoceno={nalagam !== null}
            uvoz={sestava.kosovnica && { datoteka: sestava.kosovnica.ime, stevilo: sestava.kosovnica.vrstice.length, created_at: sestava.kosovnica.cas }}
            onFile={(f) => nalozi("kosovnica", f)}
          />
        </div>
        {sestava.napake.map((n) => (
          <ErrorText key={n} className="mt-2">
            {n}
          </ErrorText>
        ))}
      </Podrazdelek>

      <Podrazdelek st={2} naslov="Ujemanje STEP in kosovnice">
        {ujemanje ? (
          <Ujemanje
            vrstice={ujemanje}
            potrjeno={veljavna ? p!.datum : null}
            spremenjeno={!!p && !veljavna}
            delam={shranjujem}
            onPotrdi={() =>
              shrani(
                { ...stanje, potrjeno: { datum: new Date().toISOString(), step: sestava.step!.odtis, kosovnica: sestava.kosovnica!.odtis } },
                "Ujemanje je potrjeno.",
              )
            }
          />
        ) : (
          <p className="flex items-center gap-2 text-sm text-ink-500">
            <Upload className="h-4 w-4" aria-hidden /> Naloži STEP in kosovnico, nato se tukaj pokaže primerjava.
          </p>
        )}
      </Podrazdelek>

      <Podrazdelek st={3} naslov="Polizdelki">
        {ujemanje && sestava.kosovnica && sestava.step && (veljavna || imaDefinicijo) ? (
          <Izbira
            model={model}
            stanje={stanje}
            setStanje={setStanje}
            vrstice={sestava.kosovnica.vrstice}
            samoStep={ujemanje.filter((u) => u.status === "step")}
            ujemanje={ujemanje}
          />
        ) : imaDefinicijo ? (
          <PregledDefinicije polizdelki={stanje.polizdelki.filter((x) => x.visible)} />
        ) : (
          <p className="flex items-center gap-2 text-sm text-ink-500">
            <Link2 className="h-4 w-4" aria-hidden /> Najprej potrdi ujemanje STEP in kosovnice.
          </p>
        )}
      </Podrazdelek>

      {spremenjeno && (
        <SaveBar
          vKartici
          steviloSprememb={razlike(shranjeno, stanje)}
          shranjujem={shranjujem}
          onReset={() => setStanje(shranjeno)}
          onSave={() => shrani(stanje, "Polizdelki so shranjeni in dodani v skupno znanje.")}
          shraniLabel="Shrani"
          shraniHint="Shrani polizdelke v model in znanje"
        />
      )}
    </div>
  );
}

/** Število spremenjenih polizdelkov. */
function razlike(a: Polizdelki, b: Polizdelki) {
  const prej = new Map(a.polizdelki.map((x) => [x.koda, JSON.stringify(x)]));
  const odstranjeni = a.polizdelki.filter((x) => !b.polizdelki.some((y) => y.koda === x.koda)).length;
  return Math.max(1, odstranjeni + b.polizdelki.filter((x) => prej.get(x.koda) !== JSON.stringify(x)).length);
}

function Podrazdelek({ st, naslov, children }: { st: number; naslov: string; children: React.ReactNode }) {
  return (
    <section aria-label={naslov} className="min-w-0">
      <div className="mb-3 flex items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-fines-500 text-xs font-bold text-white">{st}</span>
        <h3 className="text-sm font-bold text-ink-900">{naslov}</h3>
        <span className="h-px flex-1 bg-ink-200" aria-hidden />
      </div>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------
// 2. Ujemanje
// ---------------------------------------------------------------------

type UKljuc = "status" | "oznaka" | "oznakaStep" | "proiz" | "naziv" | "kosK" | "kosS";
const RED: UjemanjeStatus[] = ["kosovnica", "step", "razlicica", "kolicina", "brez_oznake", "ujema"];

function Ujemanje({
  vrstice,
  potrjeno,
  spremenjeno,
  delam,
  onPotrdi,
}: {
  vrstice: UjemanjeVrstica[];
  potrjeno: string | null;
  spremenjeno: boolean;
  delam: boolean;
  onPotrdi: () => void;
}) {
  const [filter, setFilter] = useState<UjemanjeStatus | "razlike" | "vse">("razlike");
  const [iskanje, setIskanje] = useState("");
  const [odprto, setOdprto] = useState(!potrjeno);
  const sort = useRazvrscanje<UjemanjeVrstica, UKljuc>({
    status: (u) => RED.indexOf(u.status),
    oznaka: (u) => u.oznaka,
    oznakaStep: (u) => u.oznakaStep,
    proiz: (u) => u.proiz,
    naziv: (u) => u.naziv,
    kosK: (u) => u.kosKosovnica,
    kosS: (u) => u.kosStep,
  });
  const jeRazlika = (s: UjemanjeStatus) => s !== "ujema" && s !== "brez_oznake";
  const n = (s: UjemanjeStatus) => vrstice.filter((u) => u.status === s).length;
  const poIskanju = vrstice.filter((u) => ujemaIskanje(`${u.oznaka} ${u.oznakaStep} ${u.proiz} ${u.naziv}`, iskanje));
  const vidne = sort.razvrsti(
    poIskanju
      .filter((u) => filter === "vse" || (filter === "razlike" ? jeRazlika(u.status) : u.status === filter))
      .sort((a, b) => RED.indexOf(a.status) - RED.indexOf(b.status)),
  );
  const razlik = vrstice.filter((u) => jeRazlika(u.status)).length;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {(Object.keys(UJEMANJE) as UjemanjeStatus[]).map((s) => (
          <div key={s} className={`rounded-lg px-3 py-2 ${UJEMANJE[s].cls}`} title={UJEMANJE[s].opis}>
            <div className="text-xl font-bold tabular-nums">{n(s)}</div>
            <div className="text-xs font-semibold">{UJEMANJE[s].label}</div>
          </div>
        ))}
      </div>

      {potrjeno ? (
        <SuccessText>Ujemanje je potrjeno {datumCas(potrjeno)}.</SuccessText>
      ) : spremenjeno ? (
        <WarningText>STEP ali kosovnica se je po potrditvi spremenila. Preglej razlike in potrdi znova.</WarningText>
      ) : razlik ? (
        <WarningText>
          {razlik} razlik. Popravi STEP ali kosovnico in naloži znova, ali potrdi, če so razlike pričakovane.
        </WarningText>
      ) : (
        <SuccessText>Vsi deli z oznako dokumenta se ujemajo.</SuccessText>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="neutral" icon={odprto ? ChevronDown : ChevronRight} hint={odprto ? "Skrij tabelo ujemanja" : "Pokaži tabelo ujemanja"} onClick={() => setOdprto(!odprto)}>
          {odprto ? "Skrij tabelo" : "Pokaži tabelo"}
        </Button>
        {!potrjeno && (
          <Button variant="success" icon={BadgeCheck} hint="Potrdi ujemanje in nadaljuj na polizdelke" onClick={() => {
            setOdprto(false);
            onPotrdi();
          }} disabled={delam}>
            Potrdi ujemanje
          </Button>
        )}
      </div>

      {odprto && (
        <>
          <FilterVrstica>
            <FilterIskanje value={iskanje} onChange={setIskanje} placeholder="Oznaka, šifra ali naziv" hint="Išči po oznaki, šifri in nazivu" />
            <FilterPreklopnik
              label="Prikaži"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "razlike", label: "Razlike", hint: "Samo vrstice, ki se ne ujemajo", stevilo: poIskanju.filter((u) => jeRazlika(u.status)).length },
                { value: "ujema", label: "Ujema se", hint: "Samo vrstice, ki se ujemajo", stevilo: poIskanju.filter((u) => u.status === "ujema").length },
                { value: "brez_oznake", label: "Brez oznake", hint: "Vrstice brez oznake dokumenta", stevilo: poIskanju.filter((u) => u.status === "brez_oznake").length },
                { value: "vse", label: "Vse", hint: "Pokaži vse vrstice primerjave", stevilo: poIskanju.length },
              ]}
            />
            <Izvoz
              className="ml-auto"
              formati={[
                {
                  koda: "xlsx",
                  label: "Excel (.xlsx)",
                  hint: "Prenesi prikazano primerjavo v Excel",
                  akcija: () =>
                    prenesiXlsx(
                      [
                        {
                          ime: "Ujemanje",
                          vrstice: vidne.map((u) => ({
                            Stanje: UJEMANJE[u.status].label,
                            "Oznaka (kosovnica)": u.oznaka,
                            "Oznaka (STEP)": u.oznakaStep,
                            "Proiz. šifra": u.proiz,
                            Naziv: u.naziv,
                            "Kos kosovnica": u.kosKosovnica,
                            "Kos STEP": u.kosStep,
                          })),
                        },
                      ],
                      `Ujemanje_STEP_kosovnica_${danesIso()}`,
                    ),
                },
              ]}
            />
          </FilterVrstica>
          <TabelaOkvir>
            <table className="w-full min-w-[52rem] text-sm">
              <thead className="fp-thead">
                <tr>
                  <SortTh sort={sort} kljuc="status">Stanje</SortTh>
                  <SortTh sort={sort} kljuc="oznaka">Oznaka (kosovnica)</SortTh>
                  <SortTh sort={sort} kljuc="oznakaStep">Oznaka (STEP)</SortTh>
                  <SortTh sort={sort} kljuc="proiz">Proiz. šifra</SortTh>
                  <SortTh sort={sort} kljuc="naziv">Naziv</SortTh>
                  <SortTh sort={sort} kljuc="kosK" desno>Kos kosovnica</SortTh>
                  <SortTh sort={sort} kljuc="kosS" desno>Kos STEP</SortTh>
                </tr>
              </thead>
              <tbody>
                {vidne.map((u) => (
                  <tr key={u.kljuc} className="border-b border-ink-100 hover:bg-ink-50">
                    <td className="px-2 py-1.5">
                      <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${UJEMANJE[u.status].cls}`} title={UJEMANJE[u.status].opis}>
                        {UJEMANJE[u.status].label}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 font-mono text-xs">{u.oznaka}</td>
                    <td className="px-2 py-1.5 font-mono text-xs">{u.oznakaStep}</td>
                    <td className="px-2 py-1.5 font-mono text-xs">{u.proiz}</td>
                    <td className="px-2 py-1.5">{u.naziv}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{stevilo(u.kosKosovnica)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{stevilo(u.kosStep)}</td>
                  </tr>
                ))}
                {!vidne.length && (
                  <tr>
                    <td colSpan={7} className="px-2 py-8 text-center text-sm text-ink-400">
                      Ni vrstic za izbrane filtre.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </TabelaOkvir>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// 3. Izbira elementov
// ---------------------------------------------------------------------

type Prikaz = "vsi" | "nerazporejeni" | "izbrani";

/** Levo kartice polizdelkov, desno drevo kosovnice: klik na sestav vzame vse pod njim, posamezno vrstico lahko odznačiš. */
function Izbira({
  model,
  stanje,
  setStanje,
  vrstice,
  samoStep,
  ujemanje,
}: {
  model: TreningModel;
  stanje: Polizdelki;
  setStanje: (f: (s: Polizdelki) => Polizdelki) => void;
  vrstice: KosVrstica[];
  samoStep: UjemanjeVrstica[];
  ujemanje: UjemanjeVrstica[];
}) {
  const vidni = stanje.polizdelki.filter((p) => p.visible);
  const [izbranaKoda, setIzbranaKoda] = useState<string | null>(null);
  const aktiven = vidni.find((p) => p.koda === izbranaKoda) ?? vidni[0] ?? null;
  const [iskanje, setIskanje] = useState("");
  const [prikaz, setPrikaz] = useState<Prikaz>("vsi");
  const [zaprti, setZaprti] = useState<Set<string>>(() => new Set(vrstice.filter((v) => v.nivo >= 3).map((v) => v.pot)));

  const otroci = useMemo(() => {
    const m = new Map<string, KosVrstica[]>();
    for (const v of vrstice) if (v.stars) m.set(v.stars, [...(m.get(v.stars) ?? []), v]);
    return m;
  }, [vrstice]);
  const poPoti = useMemo(() => new Map(vrstice.map((v) => [v.pot, v])), [vrstice]);
  const brezStep = useMemo(() => new Set(ujemanje.filter((u) => u.status === "kosovnica").map((u) => u.oznaka)), [ujemanje]);
  /** Vrstica in vse pod njo. */
  const poddrevo = (v: KosVrstica): KosVrstica[] => [v, ...(otroci.get(v.pot) ?? []).flatMap(poddrevo)];

  const barva = (koda: string) => BARVE[vidni.findIndex((p) => p.koda === koda) % BARVE.length];
  const lastniki = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const p of stanje.polizdelki) if (p.visible) for (const e of p.elementi) m.set(e.pot, [...(m.get(e.pot) ?? []), p.koda]);
    return m;
  }, [stanje.polizdelki]);
  const izbrane = new Set(aktiven?.elementi.map((e) => e.pot));

  const spremeni = (koda: string, s: Partial<Polizdelek>) =>
    setStanje((x) => ({ ...x, polizdelki: x.polizdelki.map((p) => (p.koda === koda ? { ...p, ...s } : p)) }));

  function dodaj(naziv: string, elementi: PolizdelekElement[]) {
    const osnova = vKodo(naziv, 40) || "polizdelek";
    let koda = osnova;
    for (let i = 2; ["celota", "vhod", "polizdelki"].includes(koda) || stanje.polizdelki.some((p) => p.koda === koda); i++) koda = `${osnova}-${i}`;
    setStanje((x) => ({ ...x, polizdelki: [...x.polizdelki, { koda, naziv, opis: "", elementi, visible: true }] }));
    setIzbranaKoda(koda);
  }

  function odstrani(p: Polizdelek) {
    if (!window.confirm(`Odstranim polizdelek "${p.naziv}"? Njegovi poskusi ostanejo na disku.`)) return;
    const imaPoskuse = model.ai.some((k) => vsiPoskusi(model, k).some((x) => x.del === p.koda));
    const shranjen = podatki(model.polizdelki)?.polizdelki.some((x) => x.koda === p.koda);
    // shranjen ali s poskusi: samo skrit, da koda ostane zasedena
    if (imaPoskuse || shranjen) spremeni(p.koda, { visible: false });
    else setStanje((x) => ({ ...x, polizdelki: x.polizdelki.filter((y) => y.koda !== p.koda) }));
  }

  function preklopi(elementi: PolizdelekElement[], vklopi: boolean) {
    if (!aktiven) return;
    const poti = new Set(elementi.map((e) => e.pot));
    const brez = aktiven.elementi.filter((e) => !poti.has(e.pot));
    spremeni(aktiven.koda, { elementi: vklopi ? [...brez, ...elementi] : brez });
  }

  const manjkajo = aktiven?.elementi.filter((e) => (e.vir === "kosovnica" ? !poPoti.has(e.pot) : !samoStep.some((u) => `step:${u.oznakaStep}` === e.pot))) ?? [];
  const nerazporejenih = vrstice.filter((v) => v.stars && !lastniki.has(v.pot)).length;

  // vidne vrstice: zadetki in njihovi nadrejeni; brez filtra velja zlaganje drevesa
  const filtrirano = !!iskanje || prikaz !== "vsi";
  const zadetek = (v: { pot: string; oznaka: string; proiz: string; naziv: string; sifra: string }) =>
    ujemaIskanje(`${v.oznaka} ${v.proiz} ${v.sifra} ${v.naziv}`, iskanje) &&
    (prikaz === "vsi" || (prikaz === "izbrani" ? izbrane.has(v.pot) : !lastniki.has(v.pot)));
  const prikazane = (() => {
    if (filtrirano) {
      const poti = new Set<string>();
      for (const v of vrstice) if (zadetek(v)) for (let x: KosVrstica | undefined = v; x; x = x.stars ? poPoti.get(x.stars) : undefined) poti.add(x.pot);
      return vrstice.filter((v) => poti.has(v.pot));
    }
    const skrite = new Set<string>();
    return vrstice.filter((v) => {
      const skrita = !!v.stars && (skrite.has(v.stars) || zaprti.has(v.stars));
      if (skrita) skrite.add(v.pot);
      return !skrita;
    });
  })();
  const stepVidni = samoStep.map((u) => izStep({ oznaka: u.oznakaStep, naziv: u.naziv, proiz: u.proiz, kosov: u.kosStep ?? 1 })).filter(zadetek);

  const znacke = (pot: string) => (
    <span className="flex shrink-0 gap-1">
      {(lastniki.get(pot) ?? []).map((k) => (
        <span key={k} className={`h-3 w-3 rounded-full ${barva(k)}`} title={`Polizdelek ${vidni.find((p) => p.koda === k)?.naziv ?? k}`} />
      ))}
    </span>
  );

  return (
    <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-2 lg:sticky lg:top-20">
        {vidni.map((p) => {
          const izbran = p.koda === aktiven?.koda;
          return (
            <div key={p.koda} className={`rounded-lg border-2 ${izbran ? "border-fines-500 bg-fines-50" : "border-ink-200 bg-white hover:bg-ink-100"}`}>
              <button
                type="button"
                title={`Izberi polizdelek ${p.naziv}`}
                aria-pressed={izbran}
                onClick={() => setIzbranaKoda(p.koda)}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
              >
                <span className={`h-4 w-4 shrink-0 rounded-full ${barva(p.koda)}`} aria-hidden />
                <span className="min-w-0 flex-1 truncate font-semibold text-ink-900">{p.naziv || "(brez naziva)"}</span>
                <span className="shrink-0 text-xs tabular-nums text-ink-500" title="Število izbranih elementov">
                  {p.elementi.length}
                </span>
              </button>
              {izbran && (
                <div className="flex flex-col gap-2 px-3 pb-3">
                  <label className={OZNAKA}>
                    Naziv
                    <input value={p.naziv} maxLength={120} onChange={(e) => spremeni(p.koda, { naziv: e.target.value })} title="Naziv polizdelka, viden v zavihku" className={POLJE} />
                  </label>
                  <label className={OZNAKA}>
                    Opis za AI (neobvezno)
                    <textarea
                      value={p.opis}
                      rows={2}
                      maxLength={2000}
                      onChange={(e) => spremeni(p.koda, { opis: e.target.value })}
                      title="Posebnosti in zaporedje sestave polizdelka"
                      placeholder="Posebnosti, zaporedje sestave ..."
                      className="rounded-lg border border-ink-200 bg-white p-2 text-base font-normal text-ink-900 focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 sm:text-sm"
                    />
                  </label>
                  {!p.elementi.length && <WarningText>Izberi elemente v drevesu.</WarningText>}
                  {manjkajo.length > 0 && (
                    <WarningText>
                      <span title={manjkajo.map((e) => e.naziv).join(", ")}>{manjkajo.length} elementov ni v tej kosovnici (npr. {manjkajo[0].naziv}).</span>
                      <button type="button" title="Odstrani elemente, ki jih ni več" className="ml-1 font-bold underline" onClick={() => preklopi(manjkajo, false)}>
                        Odstrani
                      </button>
                    </WarningText>
                  )}
                  <div className="flex justify-end">
                    <Button variant="danger" icon={Trash2} hint="Odstrani polizdelek iz definicije" onClick={() => odstrani(p)}>
                      Odstrani
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <Button variant="success" icon={Plus} hint="Dodaj nov prazen polizdelek" onClick={() => dodaj(`Polizdelek ${vidni.length + 1}`, [])}>
          Dodaj polizdelek
        </Button>
        <p className="text-xs text-ink-500">
          Videov skupaj: <b>{vidni.length + 1}</b> (celoten izdelek in {vidni.length} polizdelkov). Nerazporejenih vrstic: {nerazporejenih} - te se vgradijo v končni sestavi.
        </p>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <FilterVrstica>
          <FilterIskanje value={iskanje} onChange={setIskanje} placeholder="Naziv, šifra ali oznaka" hint="Išči po nazivu, šifri in oznaki" />
          <FilterPreklopnik<Prikaz>
            label="Prikaži"
            value={prikaz}
            onChange={setPrikaz}
            options={[
              { value: "vsi", label: "Vsi", hint: "Pokaži celotno kosovnico" },
              { value: "nerazporejeni", label: "Nerazporejeni", hint: "Elementi, ki niso v nobenem polizdelku" },
              { value: "izbrani", label: "Izbrani", hint: "Elementi izbranega polizdelka" },
            ]}
          />
          <Button
            variant="neutral"
            icon={ListTree}
            hint={zaprti.size ? "Razpri celotno drevo kosovnice" : "Zloži drevo kosovnice"}
            onClick={() => setZaprti(zaprti.size ? new Set() : new Set(vrstice.filter((v) => v.nivo >= 3).map((v) => v.pot)))}
          >
            {zaprti.size ? "Razpri vse" : "Zloži"}
          </Button>
        </FilterVrstica>
        {!aktiven && (
          <WarningText>
            Klikni ikono paketa ob sestavu v drevesu - nastane polizdelek z vsem, kar je pod njim. Ali dodaj praznega in izberi elemente s kljukicami.
          </WarningText>
        )}
        <ul className="max-h-[70vh] min-w-0 overflow-auto rounded-lg border border-ink-200" aria-label="Kosovnica">
          {prikazane.map((v) => {
            const ot = otroci.get(v.pot) ?? [];
            const vsa = poddrevo(v);
            const nIzbranih = vsa.filter((x) => izbrane.has(x.pot)).length;
            return (
              <li key={v.pot} className="flex items-center gap-2 border-b border-ink-100 py-1 pr-2 hover:bg-ink-50" style={{ paddingLeft: `calc(${v.nivo - 1} * clamp(0.4rem, 1.2vw, 1.1rem) + 0.25rem)` }}>
                {ot.length ? (
                  <button
                    type="button"
                    title={zaprti.has(v.pot) ? `Razpri ${v.naziv}` : `Zloži ${v.naziv}`}
                    aria-expanded={filtrirano || !zaprti.has(v.pot)}
                    disabled={filtrirano}
                    onClick={() =>
                      setZaprti((s) => {
                        const n = new Set(s);
                        if (!n.delete(v.pot)) n.add(v.pot);
                        return n;
                      })
                    }
                    className="flex h-8 w-6 shrink-0 items-center justify-center rounded text-ink-500 hover:bg-ink-200 disabled:opacity-40"
                  >
                    {zaprti.has(v.pot) && !filtrirano ? <ChevronRight className="h-4 w-4" aria-hidden /> : <ChevronDown className="h-4 w-4" aria-hidden />}
                  </button>
                ) : (
                  <span className="w-6 shrink-0" />
                )}
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2" title={aktiven ? `${nIzbranih === vsa.length ? "Odstrani" : "Dodaj"}: ${v.naziv}` : "Najprej dodaj polizdelek"}>
                  <Kljukica
                    stanje={nIzbranih === 0 ? "prazno" : nIzbranih === vsa.length ? "polno" : "delno"}
                    disabled={!aktiven || !v.stars}
                    onChange={() => preklopi(vsa.map(izVrstice), nIzbranih !== vsa.length)}
                  />
                  <span className="min-w-0 flex-1 py-1">
                    <span title={v.naziv} className={`block truncate text-sm ${ot.length ? "font-semibold text-ink-900" : "text-ink-800"}`}>{v.naziv}</span>
                    <span className="block truncate font-mono text-xs text-ink-400">
                      {[v.proiz, v.oznaka].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </label>
                {v.oznaka && brezStep.has(v.oznaka) && (
                  <span className="hidden shrink-0 rounded-full bg-nok-50 px-2 py-0.5 text-xs font-bold text-nok-600 sm:inline" title="Dela s to oznako ni v STEP">
                    ni v STEP
                  </span>
                )}
                {znacke(v.pot)}
                <span className="w-6 shrink-0 text-right text-xs tabular-nums text-ink-600 sm:w-12" title="Količina na nadrejeni sestav">
                  {stevilo(v.kolicina)}
                </span>
                {ot.length > 0 && v.stars ? (
                  <IconButton hint="Nov polizdelek iz tega sestava" icon={PackagePlus} className="!h-9 !w-9" onClick={() => dodaj(v.naziv, vsa.map(izVrstice))} />
                ) : (
                  <span className="w-9 shrink-0 max-sm:hidden" />
                )}
              </li>
            );
          })}
          {stepVidni.length > 0 && (
            <li className="border-b border-l-4 border-ink-200 border-l-ink-600 bg-ink-200 px-3 py-1.5 text-base font-bold text-ink-900">Samo v STEP ({stepVidni.length})</li>
          )}
          {stepVidni.map((e) => (
            <li key={e.pot} className="flex items-center gap-2 border-b border-ink-100 py-1 pl-7 pr-2 hover:bg-ink-50">
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2" title={`Dodaj ali odstrani: ${e.naziv}`}>
                <Kljukica stanje={izbrane.has(e.pot) ? "polno" : "prazno"} disabled={!aktiven} onChange={() => preklopi([e], !izbrane.has(e.pot))} />
                <span className="min-w-0 flex-1 py-1">
                  <span className="block truncate text-sm text-ink-800">{e.naziv}</span>
                  <span className="block truncate font-mono text-xs text-ink-400">{e.oznaka}</span>
                </span>
              </label>
              {znacke(e.pot)}
              <span className="w-12 shrink-0 text-right text-xs tabular-nums text-ink-600">{stevilo(e.kolicina)}</span>
              <span className="w-9 shrink-0" />
            </li>
          ))}
          {!prikazane.length && !stepVidni.length && <li className="px-2 py-8 text-center text-sm text-ink-400">Ni elementov za izbrane filtre.</li>}
        </ul>
      </div>
    </div>
  );
}

/** Checkbox s tremi stanji (delno = izbran samo del sestava). */
function Kljukica({ stanje, disabled, onChange }: { stanje: "prazno" | "delno" | "polno"; disabled?: boolean; onChange: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = stanje === "delno";
  }, [stanje]);
  return <input ref={ref} type="checkbox" checked={stanje === "polno"} disabled={disabled} onChange={onChange} className="h-4 w-4 shrink-0 accent-fines-500 disabled:opacity-40" />;
}

/** Definicija samo za branje (produkcija, zahteva brez kosovnice). */
function PregledDefinicije({ polizdelki }: { polizdelki: Polizdelek[] }) {
  if (!polizdelki.length) return <p className="text-sm text-ink-500">Model nima določenih polizdelkov - izdela se en video.</p>;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {polizdelki.map((p) => (
        <section key={p.koda} className="rounded-lg border border-ink-200 p-3" aria-label={p.naziv}>
          <h4 className="flex items-center gap-2 font-bold text-ink-900">
            <Boxes className="h-4 w-4 text-fines-500" aria-hidden /> {p.naziv}
            <span className="ml-auto text-xs font-normal text-ink-500">{p.elementi.length} elementov</span>
          </h4>
          {p.opis && <p className="mt-1 text-sm text-ink-700">{p.opis}</p>}
          <ul className="mt-2 max-h-60 overflow-auto text-xs text-ink-600">
            {p.elementi.map((e) => (
              <li key={e.pot} className="flex gap-2 py-0.5">
                <span className="w-24 shrink-0 font-mono text-ink-400">{e.proiz || e.oznaka}</span>
                <span className="min-w-0 flex-1 truncate">{e.naziv}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
