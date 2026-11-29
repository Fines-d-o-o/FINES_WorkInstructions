"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { BadgeCheck, BookOpen, Bot, Boxes, ChevronDown, CloudUpload, FileBox, FolderOpen, Image as ImageIcon, LayoutList, Lock, Pause, Pencil, Play, Plus, Puzzle, RefreshCw, Settings, Sparkles } from "lucide-react";
import { CELOTA, naslednjiPoskus, oceneVideov, opisOcene, prenizka, privzetaIzbira, poskusiZa, videiModela, vsiPoskusi, type AiKoda, type Ocena, type TreningIndeks } from "@/lib/trening";
import { naloziIndeks, objaviTrening, shraniOceno, urlDatoteke, ustvariSliko } from "@/lib/treningApi";
import { naloziObjavljeno, zadnjaObjava } from "@/lib/treningObjava";
import { naloziDruzine, zakleniDruzino, type Druzina } from "@/lib/druzine";
import { Button } from "@/components/ui/Button";
import { FilterIzbira, FilterPolje, FilterVrstica } from "@/components/ui/Filtri";
import { ErrorText, Loading, WarningText } from "@/components/ui/Notice";
import { Zavihki } from "@/components/ui/Zavihki";
import { useToast } from "@/components/ui/Toast";
import { lahkoZapustim } from "@/lib/neshranjeno";
import { NovModelOkno } from "./NovModelOkno";
import { UrediModelOkno } from "./UrediModelOkno";
import { AiModelaOkno, NastavitveAiOkno } from "./NastavitveAi";
import { PolizdelkiUrejevalnik } from "./PolizdelkiUrejevalnik";
import { Porocilo } from "./Porocilo";
import { KorakiKrog } from "./KorakiNapredek";
import { Kljucavnica, MIN_OCENA_BESEDILO, OdkleniOcenoOkno } from "./OdkleniOceno";
import { PotrdiOkno } from "./PotrdiOkno";
import { PoskusPanel } from "./PoskusPanel";
import { PrimerjavaTabela, ocenaZa } from "./PrimerjavaTabela";
import { TreningPregled } from "./TreningPregled";
import { SlikaModela } from "./SlikaModela";
import { datumCas, napakaJson, podatki, trakAi, velikost } from "./oblika";

const SPOMIN_MODEL = "wi-trening-model";
const POT = "/admin/trening";
/** Naslov treninga modela (vsak model ima svoj URL, da gumb nazaj vrne na pregled). */
export const treningHref = (id: string) => `${POT}/${encodeURIComponent(id)}`;

type Pogled = "pregled" | "trening";

/**
 * AI trening: vodja razvoja z izbranimi AI-ji trenira model (celoten izdelek in polizdelke), oceni poskuse
 * in model potrdi za generiranje - takrat se družina odklene v AI generiranju videov.
 * Lokalno: vse akcije (prompt, ocena, nov model, objava). Produkcija: objavljena kopija, samo pregled.
 * Pogled je v URL: /admin/trening = Pregled, /admin/trening/<model> = Trening tega modela.
 */
export function Trening() {
  const notify = useToast();
  const router = useRouter();
  const param = useParams<{ model?: string }>().model;
  const modelId = param ? decodeURIComponent(param) : null;
  const [indeks, setIndeks] = useState<TreningIndeks | null>(null);
  const [url, setUrl] = useState<{ f: (pot: string) => string }>({ f: () => "" });
  const [objavljeno, setObjavljeno] = useState<string | null>(null);
  const [objavljam, setObjavljam] = useState(false);
  const [risem, setRisem] = useState(false);
  // Primerjava brez modelov nima URL modela -> prazno stanje samo v pogledu.
  const [prazenTrening, setPrazenTrening] = useState(false);
  const [napaka, setNapaka] = useState<string | null>(null);
  const [osvezujem, setOsvezujem] = useState(false);
  // Izbran poskus in dolžina videa po modelu (`model/ai`), da ob nazaj / naprej ostane izbira modela.
  const [izbira, setIzbira] = useState<Record<string, string>>({});
  const [dolzine, setDolzine] = useState<Record<string, number | null>>({});
  const [novModel, setNovModel] = useState(false);
  const [delModela, setDelModela] = useState<Record<string, string>>({});
  const [druzine, setDruzine] = useState<Druzina[] | null>(null);
  const [druzineNapaka, setDruzineNapaka] = useState<string | null>(null);
  const [okno, setOkno] = useState<"nastavitve" | "ai" | "uredi" | "potrdi" | "odkleni" | null>(null);
  // model, ki mu je vodja v tej seji odklenil potrditev kljub nizki oceni
  const [odklenjen, setOdklenjen] = useState<string | null>(null);
  const videi = useRef<Partial<Record<AiKoda, HTMLVideoElement | null>>>({});

  const nalozi = useCallback(async () => {
    setOsvezujem(true);
    try {
      const r = await naloziIndeks();
      if (!r.indeks.omogoceno && r.indeks.produkcija) {
        const o = await naloziObjavljeno();
        setIndeks(o.indeks);
        setUrl({ f: (pot) => o.urlji[pot] ?? "" });
        setObjavljeno(o.objavljeno);
      } else {
        setIndeks(r.indeks);
        setUrl({ f: (pot) => urlDatoteke(pot, r.zeton) });
        setObjavljeno(await zadnjaObjava());
      }
      setNapaka(null);
      // trening deluje tudi brez tabele družin (migracija 006)
      try {
        setDruzine(await naloziDruzine());
        setDruzineNapaka(null);
      } catch (e) {
        setDruzine(null);
        setDruzineNapaka((e as Error).message);
      }
    } catch (e) {
      setNapaka((e as Error).message);
    } finally {
      setOsvezujem(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- začetno nalaganje z diska
    nalozi();
  }, [nalozi]);

  // Zadnji odprt model -> zavihek Trening ga odpre znova.
  useEffect(() => {
    if (modelId) window.localStorage.setItem(SPOMIN_MODEL, modelId);
  }, [modelId]);

  if (napaka && !indeks) return <ErrorText>{napaka}</ErrorText>;
  if (!indeks) return <Loading />;
  if (!indeks.omogoceno) return <WarningText>{indeks.razlog}</WarningText>;

  const modeli = indeks.modeli;
  const lokalno = indeks.vir === "lokalno";
  const pogled: Pogled = modelId || prazenTrening ? "trening" : "pregled";
  const model = modelId ? (modeli.find((m) => m.id === modelId) ?? null) : null;

  const aiji = indeks.ai;
  const aiModela = aiji.filter((a) => model?.ai.includes(a.koda));
  const videiM = model ? videiModela(model) : [];
  const ocene = model ? oceneVideov(model) : [];
  const nizkaOcena = ocene.every((o) => prenizka(o.ocena));
  const odklenjeno = !!model && odklenjen === model.id;
  const potrjena = model && druzine?.find((d) => d.model_koda === model.id && d.objavljena);
  const korakiVidea = model
    ? privzetaIzbira(model, aiji, druzine?.find((d) => d.model_koda === model.id)?.videi ?? null).flatMap((v) =>
        v.vklopljen && v.izbran ? [{ naziv: v.naziv, poskus: v.izbran.naziv, napredek: v.izbran.napredek }] : [],
      )
    : [];
  const POLIZDELKI = "__polizdelki";
  const zeljen = model ? delModela[model.id] : undefined;
  const del = zeljen === POLIZDELKI || videiM.some((v) => v.koda === zeljen) ? zeljen! : (videiM[0]?.koda ?? CELOTA);
  const kljuc = (ai: AiKoda) => `${model?.id}/${del}/${ai}`;

  /** Odpre trening modela (nov vnos v zgodovini; `zamenjaj` = izbira v filtru Model). */
  function odpriModel(id: string, zamenjaj = false) {
    if (!lahkoZapustim()) return;
    setPrazenTrening(false);
    if (zamenjaj) router.replace(treningHref(id));
    else router.push(treningHref(id));
  }

  function izberiPogled(p: Pogled) {
    if (p === pogled || !lahkoZapustim()) return;
    if (p === "pregled") {
      setPrazenTrening(false);
      if (modelId) router.push(POT);
      return;
    }
    const shranjen = window.localStorage.getItem(SPOMIN_MODEL);
    const cilj = modeli.find((m) => m.id === shranjen) ?? modeli[modeli.length - 1];
    if (cilj) router.push(treningHref(cilj.id));
    else setPrazenTrening(true);
  }

  async function zakleni(d: Druzina) {
    try {
      await zakleniDruzino(d.id);
      notify("success", `Družina ${d.naziv} je zaklenjena.`);
      await nalozi();
    } catch (e) {
      notify("error", (e as Error).message);
    }
  }

  async function izrisiSliko(id: string) {
    setRisem(true);
    try {
      await ustvariSliko(id);
      notify("success", "Sličica modela je izrisana iz STEP.");
      await nalozi();
    } catch (e) {
      notify("error", (e as Error).message);
    } finally {
      setRisem(false);
    }
  }

  async function objavi() {
    setObjavljam(true);
    try {
      const r = await objaviTrening();
      notify("success", `Objavljeno: ${r.modelov} modelov, ${r.poskusov} poskusov, naloženih datotek ${r.datotek}.`);
      setObjavljeno(await zadnjaObjava());
    } catch (e) {
      notify("error", (e as Error).message);
    } finally {
      setObjavljam(false);
    }
  }

  const izbran = (ai: AiKoda) => {
    const p = model ? poskusiZa(model, ai, del) : [];
    return p.find((x) => x.poskus === izbira[kljuc(ai)]) ?? p[p.length - 1] ?? null;
  };

  async function oceni(ai: AiKoda, o: Ocena) {
    const p = izbran(ai);
    if (!model || !p) return;
    try {
      await shraniOceno(model.id, ai, p.poskus, o, del);
      notify("success", "Ocena je shranjena.");
      await nalozi();
    } catch (e) {
      notify("error", (e as Error).message);
    }
  }

  const vsiVidei = () => aiModela.map((a) => videi.current[a.koda]).filter((v): v is HTMLVideoElement => !!v);
  function predvajajVse() {
    for (const v of vsiVidei()) {
      v.currentTime = 0;
      v.play().catch(() => {});
    }
  }
  const ustaviVse = () => vsiVidei().forEach((v) => v.pause());
  const vecVideov = aiModela.filter((a) => izbran(a.koda)?.video).length > 1;

  const info = model ? podatki(model.info) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-[min(100%,18rem)] flex-1">
          <h1 className="text-xl font-bold text-ink-900">AI trening</h1>
          <p className="text-sm text-ink-500">
            Treniraj AI na modelu, oceni video navodila in potrdi družino za generiranje.{" "}
            {lokalno ? "Lokalni strežnik - podatki z diska." : "Produkcija - objavljena kopija, samo pregled."}{" "}
            {objavljeno ? `Zadnja objava: ${datumCas(objavljeno)}.` : lokalno ? "Na produkciji še ni objave." : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button
            variant="sync"
            icon={RefreshCw}
            hint={lokalno ? "Ponovno preberi mapo trening z diska" : "Ponovno preberi objavljene podatke"}
            onClick={() => lahkoZapustim() && nalozi()}
            disabled={osvezujem}
          >
            {osvezujem ? "Berem ..." : "Osveži"}
          </Button>
          {lokalno && (
            <>
              <Button variant="sync" icon={CloudUpload} hint="Objavi treninge in videe na produkcijo" onClick={objavi} disabled={objavljam}>
                {objavljam ? "Objavljam ..." : "Objavi na produkcijo"}
              </Button>
              <Button variant="success" icon={Plus} hint="Dodaj nov 3D model za trening" onClick={() => setNovModel(true)}>
                Nov model
              </Button>
              <Button variant="neutral" icon={Settings} hint="Nastavi AI-je za trening" onClick={() => lahkoZapustim() && setOkno("nastavitve")}>
                Nastavitve
              </Button>
            </>
          )}
        </div>
      </div>

      {napaka && <ErrorText>{napaka}</ErrorText>}
      {druzineNapaka && <WarningText>Družin za generiranje ni mogoče prebrati: {druzineNapaka}</WarningText>}

      <div>
        <Zavihki<Pogled>
          label="Pogled AI treninga"
          value={pogled}
          onChange={izberiPogled}
          zavihki={[
            { koda: "pregled", label: "Pregled", icon: LayoutList, hint: "Pregled vseh treningov in poskusov" },
            { koda: "trening", label: "Trening", icon: Sparkles, hint: "Trening izbranega modela in polizdelkov" },
          ]}
        />
        <div className="fp-card flex min-w-0 flex-col gap-4 rounded-tl-none p-3 sm:p-4">
          {pogled === "pregled" ? (
            <>
              <TreningPregled
                modeli={modeli}
                ai={aiji}
                druzine={druzine}
                url={url.f}
                href={treningHref}
              />
              <details className="group rounded-lg border border-ink-200 p-3">
                <summary
                  className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold text-ink-800"
                  title="Pokaži skupno znanje, ki ga berejo vsi AI-ji"
                >
                  <BookOpen className="h-4 w-4 text-fines-500" aria-hidden />
                  Skupno znanje (trening/ZNANJE.md)
                  <ChevronDown className="ml-auto h-4 w-4 text-ink-500 transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-2 text-xs text-ink-500">
                  Potrjena pravila in spoznanja, ki jih berejo vsi AI-ji. Predloge AI-ja najdeš v zavihku Spoznanja; dobre prenesi v ZNANJE.md.
                </p>
                <div className="mt-2">
                  {indeks.znanje ? <Porocilo>{indeks.znanje}</Porocilo> : <WarningText>Manjka trening/ZNANJE.md.</WarningText>}
                </div>
              </details>
            </>
          ) : modelId && !model ? (
            <div className="flex flex-col items-center gap-3 p-8 text-center">
              <WarningText>Modela {modelId} ni med treningi (morda je bil preimenovan ali še ni objavljen).</WarningText>
              <Button variant="neutral" icon={LayoutList} hint="Vrni se na pregled vseh treningov" onClick={() => izberiPogled("pregled")}>
                Na pregled
              </Button>
            </div>
          ) : !model ? (
            <div className="flex flex-col items-center gap-3 p-8 text-center">
              <FileBox className="h-12 w-12 text-fines-500" aria-hidden />
              <h2 className="text-xl font-bold text-ink-900">Še ni modelov</h2>
              {lokalno ? (
                <>
                  <p className="text-sm text-ink-600">
                    Dodaj prvi 3D model (STEP). Aplikacija ustvari mapo{" "}
                    <code className="rounded bg-ink-100 px-1">trening/modeli/&lt;id&gt;/</code>, nato v chat izbranega AI
                    prilepiš prompt.
                  </p>
                  <Button variant="success" icon={Plus} hint="Dodaj nov 3D model za trening" onClick={() => setNovModel(true)}>
                    Nov model
                  </Button>
                </>
              ) : (
                <p className="text-sm text-ink-600">Na produkcijo še ni objavljen noben trening.</p>
              )}
            </div>
          ) : (
            <>
              <FilterVrstica>
                <FilterIzbira
                  label="Model"
                  value={model.id}
                  options={modeli.map((m) => ({ value: m.id, label: podatki(m.info)?.naziv ?? m.id }))}
                  onChange={(id) => odpriModel(id, true)}
                  hint="Izberi 3D model za trening"
                />
                {vecVideov && (
                  <FilterPolje label="Videa">
                    <div className="flex flex-wrap gap-2">
                      <Button icon={Play} hint="Predvajaj vse videe hkrati od začetka" onClick={predvajajVse}>
                        Predvajaj vse
                      </Button>
                      <Button variant="neutral" icon={Pause} hint="Ustavi predvajanje vseh videov" onClick={ustaviVse}>
                        Ustavi vse
                      </Button>
                    </div>
                  </FilterPolje>
                )}
                {lokalno && (
                  <FilterPolje className="ml-auto">
                    <div className="flex flex-wrap gap-2">
                      <Button variant="neutral" icon={Bot} hint="Izberi AI-je za ta model" onClick={() => lahkoZapustim() && setOkno("ai")}>
                        AI-ji modela
                      </Button>
                      <KorakiKrog videi={korakiVidea} />
                      {/* zaklepanje slabe družine ne sme zahtevati odklepanja nizke ocene */}
                      {nizkaOcena && !odklenjeno && potrjena && (
                        <Button variant="danger" icon={Lock} hint={`Zakleni družino ${potrjena.naziv} za nove zahteve`} onClick={() => zakleni(potrjena)}>
                          Zakleni družino
                        </Button>
                      )}
                      {druzine && nizkaOcena && (
                        <Kljucavnica odklenjeno={odklenjeno} onOdkleni={() => setOkno("odkleni")} onZakleni={() => setOdklenjen(null)} />
                      )}
                      <Button
                        variant="success"
                        icon={BadgeCheck}
                        hint={
                          !druzine
                            ? "Družin ni mogoče prebrati iz baze"
                            : nizkaOcena && !odklenjeno
                              ? `Ocena je pod ${MIN_OCENA_BESEDILO} - najprej odkleni ključavnico`
                              : "Potrdi model in odkleni generiranje razvojnikom"
                        }
                        onClick={() => lahkoZapustim() && setOkno("potrdi")}
                        disabled={!druzine || (nizkaOcena && !odklenjeno)}
                      >
                        Potrdi za generiranje
                      </Button>
                    </div>
                  </FilterPolje>
                )}
              </FilterVrstica>

              <section className="flex flex-wrap gap-4 rounded-lg border border-ink-200 bg-ink-50 p-3" aria-label="Model">
                <div className="flex w-full max-w-[16rem] flex-col gap-2">
                  <SlikaModela src={model.slika ? url.f(model.slika) || null : null} naziv={info?.naziv ?? model.id} velikost="velika" />
                  {lokalno && (
                    <Button icon={ImageIcon} hint="Izriši sličico modela iz STEP datoteke" onClick={() => izrisiSliko(model.id)} disabled={risem}>
                      {risem ? "Rišem ..." : model.slika ? "Nova sličica" : "Sličica iz STEP"}
                    </Button>
                  )}
                </div>
                <div className="min-w-[min(100%,18rem)] flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="min-w-0 text-lg font-bold text-ink-900 [overflow-wrap:anywhere]">{info?.naziv ?? model.id}</h2>
                    {lokalno && (
                      <Button variant="neutral" icon={Pencil} hint="Uredi naziv in opis modela" onClick={() => lahkoZapustim() && setOkno("uredi")} disabled={!!napakaJson(model.info)}>
                        Uredi
                      </Button>
                    )}
                  </div>
                  <p className="font-mono text-xs text-ink-400" title="Mapa modela v projektu">
                    trening/modeli/{model.id}/
                    {info?.zahteva_id ? ` · zahteva #${info.zahteva_id}` : ""}
                    {info?.oddal ? ` · oddal ${info.oddal}` : ""}
                  </p>
                  {(druzine ?? [])
                    .filter((d) => d.model_koda === model.id)
                    .map((d) => (
                      <p key={d.id} className={`mt-1 text-sm font-semibold ${d.objavljena ? "text-ok-600" : "text-ink-500"}`}>
                        {d.objavljena ? `Potrjeno za generiranje: ${d.naziv} (${datumCas(d.objavljeno_at ?? undefined)})` : `Družina ${d.naziv} je zaklenjena`}
                      </p>
                    ))}
                  {info?.druzina && <p className="mt-1 text-sm text-ink-600">Družina zahteve: {info.druzina}</p>}
                  {info?.opis && <p className="mt-2 whitespace-pre-wrap text-sm text-ink-700">{info.opis}</p>}
                  {napakaJson(model.info) && <ErrorText className="mt-2">model.json: {napakaJson(model.info)}</ErrorText>}
                </div>
                {lokalno && (
                  <div className="min-w-[min(100%,16rem)]">
                    <div className="mb-1 flex items-center gap-1 text-xs font-semibold text-ink-600">
                      <FolderOpen className="h-4 w-4" aria-hidden /> Vhod (vhod/)
                    </div>
                    {model.vhod.length === 0 ? (
                      <WarningText>V vhod/ ni STEP datoteke - dodaj jo v mapo.</WarningText>
                    ) : (
                      <ul className="flex flex-col gap-1 text-sm">
                        {model.vhod.map((d) => (
                          <li key={d.pot} className="flex justify-between gap-3" title={`Spremenjeno ${datumCas(d.cas)}`}>
                            <span className="min-w-0 truncate font-mono text-xs">{d.ime}</span>
                            <span className="shrink-0 text-xs tabular-nums text-ink-500">{velikost(d.velikost)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </section>

              <div className="min-w-0">
                <Zavihki
                  label="Videi modela"
                  value={del}
                  onChange={(k) => k !== del && lahkoZapustim() && setDelModela((d) => ({ ...d, [model.id]: k }))}
                  zavihki={[
                    ...videiM.map((v) => ({
                      koda: v.koda,
                      label: v.naziv,
                      icon: v.koda === CELOTA ? Boxes : Puzzle,
                      hint: v.koda === CELOTA ? "Trening videa celotnega izdelka" : `Trening polizdelka ${v.naziv}`,
                    })),
                    { koda: POLIZDELKI, label: "Definicija polizdelkov", icon: Settings, hint: "Določi polizdelke iz STEP in kosovnice" },
                  ]}
                />
                <div className="flex min-w-0 flex-col gap-4 rounded-b-xl rounded-tr-xl border border-ink-200 bg-white p-3 sm:p-4">
                  {del === POLIZDELKI ? (
                    <PolizdelkiUrejevalnik key={model.id} model={model} samoBranje={!lokalno} onShranjeno={nalozi} />
                  ) : (
                    <>
                      <div className={`grid min-w-0 items-start gap-4 ${aiModela.length > 2 ? "lg:grid-cols-2 2xl:grid-cols-3" : aiModela.length > 1 ? "lg:grid-cols-2" : ""}`}>
                        {aiModela.map((a) => (
                          <PoskusPanel
                            key={kljuc(a.koda)}
                            ai={a}
                            trak={trakAi(aiji, a.koda)}
                            model={model}
                            del={del}
                            poskusi={poskusiZa(model, a.koda, del)}
                            izbran={izbran(a.koda)}
                            onIzberi={(p) => {
                              if (!lahkoZapustim()) return;
                              setIzbira((s) => ({ ...s, [kljuc(a.koda)]: p }));
                              setDolzine((s) => ({ ...s, [kljuc(a.koda)]: null }));
                            }}
                            naslednji={naslednjiPoskus(poskusiZa(model, a.koda, del))}
                            ocena={ocenaZa(model.ocene, a.koda, izbran(a.koda), del)}
                            onShraniOceno={(o) => oceni(a.koda, o)}
                            onSpremenjeno={nalozi}
                            url={url.f}
                            samoBranje={!lokalno}
                            videoRef={(el) => {
                              videi.current[a.koda] = el;
                            }}
                            onDolzina={(s) => setDolzine((d) => ({ ...d, [kljuc(a.koda)]: s }))}
                          />
                        ))}
                      </div>
                      {aiModela.length === 0 && <WarningText>Za model ni izbran noben AI. Klikni AI-ji modela.</WarningText>}
                      {aiModela.length > 1 && (
                        <PrimerjavaTabela
                          ai={aiModela}
                          strani={Object.fromEntries(
                            aiModela.map((a) => [
                              a.koda,
                              { poskus: izbran(a.koda), ocena: ocenaZa(model.ocene, a.koda, izbran(a.koda), del), dolzina: dolzine[kljuc(a.koda)] ?? null },
                            ]),
                          )}
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {okno === "nastavitve" && (
        <NastavitveAiOkno
          ai={aiji}
          onClose={() => setOkno(null)}
          onShranjeno={async () => {
            setOkno(null);
            notify("success", "Nastavitve AI so shranjene.");
            await nalozi();
          }}
        />
      )}
      {okno === "ai" && model && (
        <AiModelaOkno
          modelId={model.id}
          ai={aiji}
          izbrani={model.ai}
          zaklenjeni={model.ai.filter((k) => vsiPoskusi(model, k).length > 0)}
          onClose={() => setOkno(null)}
          onShranjeno={async () => {
            setOkno(null);
            notify("success", "AI-ji modela so shranjeni.");
            await nalozi();
          }}
        />
      )}
      {okno === "uredi" && model && (
        <UrediModelOkno
          modelId={model.id}
          naziv={info?.naziv ?? model.id}
          opis={info?.opis ?? ""}
          onClose={() => setOkno(null)}
          onShranjeno={async () => {
            setOkno(null);
            notify("success", "Naziv in opis modela sta shranjena.");
            await nalozi();
          }}
        />
      )}
      {okno === "potrdi" && model && druzine && (
        <PotrdiOkno
          model={model}
          ai={aiji}
          druzine={druzine}
          odklenjenoPrej={odklenjeno}
          onClose={() => setOkno(null)}
          onPotrjeno={async (sporocilo) => {
            setOkno(null);
            setOdklenjen(null);
            notify("success", sporocilo);
            await nalozi();
          }}
        />
      )}
      {model && (
        <OdkleniOcenoOkno
          open={okno === "odkleni"}
          razlogi={ocene.map((o) => opisOcene(o.naziv, o.ocena))}
          onClose={() => setOkno(null)}
          onOdkleni={() => {
            setOdklenjen(model.id);
            setOkno(null);
          }}
        />
      )}
      <NovModelOkno
        open={novModel}
        ai={aiji}
        onClose={() => setNovModel(false)}
        onUstvarjen={async (id) => {
          setNovModel(false);
          notify("success", `Model ${id} je dodan v trening/modeli/${id}/.`);
          await nalozi();
          odpriModel(id);
        }}
      />
    </div>
  );
}
