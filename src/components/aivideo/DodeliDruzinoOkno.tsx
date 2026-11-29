"use client";

import { useState } from "react";
import { FolderPlus, Save } from "lucide-react";
import type { Zahteva } from "@/lib/aiZahteve";
import { dodeliDruzino, ustvariDruzino, type Druzina } from "@/lib/druzine";
import { uskladiZahtevo } from "@/lib/treningApi";
import { Button } from "@/components/ui/Button";
import { FilterPreklopnik } from "@/components/ui/Filtri";
import { Modal } from "@/components/ui/Modal";
import { ErrorText } from "@/components/ui/Notice";
import { OZNAKA, POLJE } from "@/components/trening/NastavitveAi";

/**
 * Vodja zahtevo izven družine doda obstoječi družini (in izbere videe) ali ustvari novo.
 * Nova družina je zaklenjena, dokler se model zahteve ne natrenira in potrdi za generiranje.
 */
export function DodeliDruzinoOkno({
  zahteva,
  druzine,
  onClose,
  onDodeljeno,
}: {
  zahteva: Zahteva;
  druzine: Druzina[];
  onClose: () => void;
  onDodeljeno: (naziv: string) => Promise<void>;
}) {
  const predlog = zahteva.predlog_druzine ?? "";
  const enaka = druzine.find((d) => d.naziv.toLowerCase() === predlog.trim().toLowerCase());
  const [nacin, setNacin] = useState<"obstojeca" | "nova">(enaka ? "obstojeca" : "nova");
  const [id, setId] = useState<number | null>(enaka?.id ?? null);
  const [naziv, setNaziv] = useState(enaka ? "" : predlog);
  const [odznaceni, setOdznaceni] = useState<string[]>([]);
  const [delam, setDelam] = useState(false);
  const [napaka, setNapaka] = useState<string | null>(null);

  const izbrana = druzine.find((d) => d.id === id) ?? null;
  const videi = (izbrana?.videi ?? []).map((v) => v.koda).filter((k) => !odznaceni.includes(k));
  const podvojena = nacin === "nova" && druzine.some((d) => d.naziv.toLowerCase() === naziv.trim().toLowerCase());
  const pripravljeno = nacin === "nova" ? !!naziv.trim() && !podvojena : !!izbrana && (!izbrana.videi.length || videi.length > 0);

  async function shrani() {
    setDelam(true);
    setNapaka(null);
    try {
      const druzinaId = nacin === "nova" ? await ustvariDruzino(naziv) : izbrana!.id;
      await dodeliDruzino(zahteva.id, druzinaId, nacin === "nova" ? [] : videi);
      // zahteva je že v treningu - ime družine in definicija gresta tudi v model na disku
      if (zahteva.model_koda) await uskladiZahtevo(zahteva.id);
      await onDodeljeno(nacin === "nova" ? naziv.trim() : izbrana!.naziv);
    } catch (e) {
      setNapaka((e as Error).message);
    } finally {
      setDelam(false);
    }
  }

  return (
    <Modal
      open
      title={`Družina zahteve #${zahteva.id}`}
      onClose={onClose}
      noga={
        <div className="flex justify-end gap-2">
          <Button variant="neutral" hint="Zapri okno brez spremembe" onClick={onClose}>
            Prekliči
          </Button>
          <Button
            variant="success"
            icon={nacin === "nova" ? FolderPlus : Save}
            hint={nacin === "nova" ? "Ustvari družino in ji dodaj zahtevo" : "Dodaj zahtevo izbrani družini"}
            onClick={shrani}
            disabled={delam || !pripravljeno}
          >
            {delam ? "Shranjujem ..." : nacin === "nova" ? "Ustvari in dodaj" : "Dodaj"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-600">
          <b className="text-ink-900">{zahteva.naziv}</b>
          {predlog && ` · razvojnik predlaga družino »${predlog}«`}
        </p>
        <FilterPreklopnik
          label="Družina"
          value={nacin}
          onChange={setNacin}
          options={[
            { value: "nova", label: "Nova", hint: "Ustvari novo družino za to zahtevo" },
            ...(druzine.length ? [{ value: "obstojeca" as const, label: "Obstoječa", hint: "Dodaj zahtevo obstoječi družini", stevilo: druzine.length }] : []),
          ]}
        />
        {nacin === "nova" ? (
          <>
            <label className={OZNAKA}>
              Ime nove družine
              <input value={naziv} maxLength={80} onChange={(e) => setNaziv(e.target.value)} title="Ime nove družine" placeholder="npr. Omara" className={POLJE} />
            </label>
            {podvojena && <ErrorText>Družina s tem imenom že obstaja.</ErrorText>}
            <p className="text-sm text-ink-600">Nova družina je zaklenjena, dokler njenega modela ne natreniraš in potrdiš za generiranje.</p>
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Obstoječe družine">
              {druzine.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  title={d.objavljena ? `Dodaj družini ${d.naziv}` : `Dodaj družini ${d.naziv} (zaklenjena)`}
                  aria-pressed={id === d.id}
                  onClick={() => {
                    setId(d.id);
                    setOdznaceni([]);
                  }}
                  className={`h-10 rounded-full border px-4 text-sm font-semibold ${id === d.id ? "border-fines-500 bg-fines-500 text-white" : "border-ink-200 bg-white text-ink-700 hover:bg-ink-100"}`}
                >
                  {d.naziv}
                  {!d.objavljena && " (zaklenjena)"}
                </button>
              ))}
            </div>
            {izbrana && izbrana.videi.length > 0 && (
              <div className="flex flex-col gap-2" role="group" aria-label="Videi">
                <h3 className="text-sm font-bold text-ink-900">Videi za to zahtevo</h3>
                {izbrana.videi.map((v) => (
                  <label
                    key={v.koda}
                    title={`Vključi video ${v.naziv}`}
                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm ${videi.includes(v.koda) ? "border-fines-500 bg-fines-50" : "border-ink-200 hover:bg-ink-100"}`}
                  >
                    <input
                      type="checkbox"
                      checked={videi.includes(v.koda)}
                      onChange={(e) => setOdznaceni((x) => (e.target.checked ? x.filter((k) => k !== v.koda) : [...x, v.koda]))}
                      className="h-4 w-4 accent-fines-500"
                    />
                    {v.naziv}
                  </label>
                ))}
              </div>
            )}
          </>
        )}
        {napaka && <ErrorText>{napaka}</ErrorText>}
      </div>
    </Modal>
  );
}
