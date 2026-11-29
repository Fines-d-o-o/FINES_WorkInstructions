"use client";

import { useState } from "react";
import { BadgeCheck, Lock } from "lucide-react";
import { kljucOcene, opisOcene, poskusiZa, prenizka, povprecje, videiModela, type AiModel, type TreningModel } from "@/lib/trening";
import { potrdiDruzino } from "@/lib/treningApi";
import { zakleniDruzino, type Druzina } from "@/lib/druzine";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ErrorText, WarningText } from "@/components/ui/Notice";
import { Kljucavnica, MIN_OCENA_BESEDILO, OdkleniOcenoOkno } from "./OdkleniOceno";
import { POLJE, OZNAKA } from "./NastavitveAi";
import { datumCas, podatki } from "./oblika";

type Izbira = { vklopljen: boolean; poskus: string };

/**
 * Potrditev modela za generiranje (publish): vodja razvoja izbere družino (obstoječo ali novo, prost tekst),
 * katere videe odklene in kateri poskus je primer. Družina se pojavi v AI generiranju videov.
 */
export function PotrdiOkno({
  model,
  ai,
  druzine,
  odklenjenoPrej,
  onClose,
  onPotrjeno,
}: {
  model: TreningModel;
  ai: AiModel[];
  druzine: Druzina[];
  /** Vodja je nizko oceno odklenil že ob gumbu na strani. */
  odklenjenoPrej: boolean;
  onClose: () => void;
  onPotrjeno: (sporocilo: string) => Promise<void>;
}) {
  const obstojeca = druzine.find((d) => d.model_koda === model.id);
  const info = podatki(model.info);
  const [druzina, setDruzina] = useState(obstojeca?.naziv ?? info?.druzina ?? "");
  const [opis, setOpis] = useState(obstojeca?.opis ?? "");
  const [odklenjeno, setOdklenjeno] = useState(odklenjenoPrej);
  const [vprasam, setVprasam] = useState(false);
  const [delam, setDelam] = useState(false);
  const [napaka, setNapaka] = useState<string | null>(null);

  const privzet = (k: string) => !!ai.find((a) => a.koda === k)?.privzet;
  const videi = videiModela(model).map((v) => ({
    ...v,
    // najnovejši poskusi najprej; ponudimo samo poskuse z videom
    moznosti: model.ai
      .flatMap((k) => poskusiZa(model, k, v.koda).filter((p) => p.video))
      .sort((a, b) => b.poskus.localeCompare(a.poskus) || Number(privzet(b.ai)) - Number(privzet(a.ai)))
      .map((p) => ({
        kljuc: `${p.ai}/${p.poskus}`,
        naziv: `${ai.find((a) => a.koda === p.ai)?.naziv ?? p.ai} · poskus ${p.poskus}`,
        ocena: povprecje(model.ocene[kljucOcene(p.ai, p.poskus, v.koda)]),
      })),
  }));

  const [izbira, setIzbira] = useState<Record<string, Izbira>>(() =>
    Object.fromEntries(
      videi.map((v) => {
        const prej = obstojeca?.videi.find((x) => x.koda === v.koda);
        const najboljsi = [...v.moznosti].sort((a, b) => (b.ocena ?? 0) - (a.ocena ?? 0))[0];
        const prejsnji = v.moznosti.find((m) => prej && m.kljuc === `${prej.ai}/${prej.poskus}`);
        return [v.koda, { vklopljen: obstojeca ? !!prej : v.moznosti.length > 0, poskus: (prejsnji ?? najboljsi)?.kljuc ?? "" }];
      }),
    ),
  );
  const nastavi = (k: string, s: Partial<Izbira>) => setIzbira((x) => ({ ...x, [k]: { ...x[k], ...s } }));

  const izbrani = videi.filter((v) => izbira[v.koda]?.vklopljen);
  const ista = druzine.find((d) => d.naziv.toLowerCase() === druzina.trim().toLowerCase());
  const drugModel = ista && ista.model_koda && ista.model_koda !== model.id ? ista : null;
  const brezPrimera = izbrani.filter((v) => !izbira[v.koda].poskus);
  const nizki = izbrani
    .map((v) => ({ naziv: v.naziv, ocena: v.moznosti.find((x) => x.kljuc === izbira[v.koda].poskus)?.ocena ?? null }))
    .filter((v) => prenizka(v.ocena));
  const zaklenjeno = nizki.length > 0 && !odklenjeno;
  // Esc zapre najprej vprašanje, šele nato okno
  const zapri = () => (vprasam ? setVprasam(false) : onClose());

  async function izvedi(f: () => Promise<string>) {
    setDelam(true);
    setNapaka(null);
    try {
      await onPotrjeno(await f());
    } catch (e) {
      setNapaka((e as Error).message);
    } finally {
      setDelam(false);
    }
  }

  const potrdi = () =>
    izvedi(async () => {
      const r = await potrdiDruzino({
        model: model.id,
        druzina,
        opis,
        odklenjeno: nizki.length > 0 && odklenjeno,
        videi: izbrani.map((v) => {
          const [a, p] = izbira[v.koda].poskus.split("/");
          return { koda: v.koda, ai: a || null, poskus: p || null };
        }),
      });
      return `Družina ${r.druzina} je potrjena za generiranje (videov: ${r.videov}).`;
    });

  return (
    <Modal
      open
      title="Potrdi za generiranje"
      onClose={zapri}
      sirina="max-w-2xl"
      noga={
        <div className="flex flex-wrap gap-2">
          {obstojeca?.objavljena && (
            <Button
              variant="danger"
              icon={Lock}
              hint="Zakleni družino za nove zahteve razvojnikov"
              disabled={delam}
              onClick={() =>
                izvedi(async () => {
                  await zakleniDruzino(obstojeca.id);
                  return `Družina ${obstojeca.naziv} je zaklenjena.`;
                })
              }
            >
              Zakleni
            </Button>
          )}
          <Button className="ml-auto" variant="neutral" hint="Zapri okno brez potrditve" onClick={onClose}>
            Prekliči
          </Button>
          {nizki.length > 0 && <Kljucavnica odklenjeno={odklenjeno} onOdkleni={() => setVprasam(true)} onZakleni={() => setOdklenjeno(false)} />}
          <Button
            variant="success"
            icon={BadgeCheck}
            hint={zaklenjeno ? `Ocena je pod ${MIN_OCENA_BESEDILO} - najprej odkleni ključavnico` : "Objavi model in odkleni družino razvojnikom"}
            onClick={potrdi}
            disabled={delam || zaklenjeno || !druzina.trim() || !izbrani.length}
          >
            {delam ? "Objavljam ..." : "Potrdi"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-600">
          S potrditvijo se model objavi na produkcijo, razvojniki pa lahko za to družino oddajajo zahteve. Shrani se posnetek trenutnega znanja in
          polizdelkov - po spremembah potrdi znova.
        </p>
        {obstojeca && (
          <p className="text-xs text-ink-500">
            Model je {obstojeca.objavljena ? "potrjen" : "bil potrjen, zdaj je zaklenjen"} kot <b>{obstojeca.naziv}</b>
            {obstojeca.objavljeno_at && ` (${datumCas(obstojeca.objavljeno_at)})`}.
          </p>
        )}

        <div className="flex flex-col gap-2">
          <label className={OZNAKA}>
            Družina
            <input
              value={druzina}
              onChange={(e) => setDruzina(e.target.value)}
              maxLength={80}
              title="Izberi obstoječo družino ali vpiši novo"
              placeholder="Izberi spodaj ali vpiši novo, npr. Delovni voziček"
              className={POLJE}
            />
          </label>
          {druzine.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Obstoječe družine">
              {druzine.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  title={`Izberi družino ${d.naziv}`}
                  aria-pressed={ista?.id === d.id}
                  onClick={() => setDruzina(d.naziv)}
                  className={`h-10 rounded-full border px-4 text-sm font-semibold ${ista?.id === d.id ? "border-fines-500 bg-fines-500 text-white" : "border-ink-200 bg-white text-ink-700 hover:bg-ink-100"}`}
                >
                  {d.naziv}
                </button>
              ))}
            </div>
          )}
          {drugModel && (
            <WarningText>
              Družina {drugModel.naziv} je že potrjena iz modela {drugModel.model_koda}. S potrditvijo jo zamenja ta model.
            </WarningText>
          )}
          {obstojeca && druzina.trim() && !ista && (
            <WarningText>Nastala bo nova družina. Dosedanja ({obstojeca.naziv}) ostane na seznamu.</WarningText>
          )}
        </div>

        <label className={OZNAKA}>
          Opis za razvojnike (neobvezno)
          <textarea
            value={opis}
            onChange={(e) => setOpis(e.target.value)}
            rows={2}
            title="Kaj sodi v družino, na kaj paziti"
            placeholder="Kaj sodi v družino, kakšen STEP naj bo, na kaj paziti ..."
            className="rounded-lg border border-ink-200 p-3 text-base font-normal focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 sm:text-sm"
          />
        </label>

        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold text-ink-900">Videi, ki jih razvojniki lahko naročijo</h3>
          {videi.map((v) => {
            const i = izbira[v.koda];
            return (
              <div key={v.koda} className={`flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 ${i.vklopljen ? "border-fines-500 bg-fines-50" : "border-ink-200"}`}>
                <label className="flex min-w-[min(100%,12rem)] flex-1 cursor-pointer items-center gap-3 text-sm font-semibold text-ink-900" title={`Odkleni video ${v.naziv}`}>
                  <input type="checkbox" checked={i.vklopljen} onChange={(e) => nastavi(v.koda, { vklopljen: e.target.checked })} className="h-4 w-4 accent-fines-500" />
                  {v.naziv}
                </label>
                {v.moznosti.length ? (
                  <select
                    value={i.poskus}
                    onChange={(e) => nastavi(v.koda, { poskus: e.target.value })}
                    title={`Primer iz treninga za ${v.naziv}`}
                    aria-label={`Primer iz treninga za ${v.naziv}`}
                    className="h-10 max-w-full rounded-lg border border-ink-200 bg-white px-2 text-sm focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100"
                  >
                    {v.moznosti.map((m) => (
                      <option key={m.kljuc} value={m.kljuc}>
                        {m.naziv} · {m.ocena === null ? "neocenjen" : `ocena ${m.ocena.toFixed(2).replace(".", ",")}`}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-xs text-warn-700">še ni videa v treningu</span>
                )}
              </div>
            );
          })}
        </div>

        {brezPrimera.length > 0 && <WarningText>Brez videa v treningu: {brezPrimera.map((v) => v.naziv).join(", ")}.</WarningText>}
        {nizki.length > 0 && (
          <WarningText>
            {odklenjeno ? "Odklenjeno kljub oceni" : "Potrditev je zaklenjena, ker je ocena"} pod {MIN_OCENA_BESEDILO} - {nizki.map((v) => opisOcene(v.naziv, v.ocena)).join("; ")}.
          </WarningText>
        )}
        {napaka && <ErrorText>{napaka}</ErrorText>}
        <OdkleniOcenoOkno
          open={vprasam}
          razlogi={nizki.map((v) => opisOcene(v.naziv, v.ocena))}
          onClose={() => setVprasam(false)}
          onOdkleni={() => {
            setOdklenjeno(true);
            setVprasam(false);
          }}
        />
      </div>
    </Modal>
  );
}
