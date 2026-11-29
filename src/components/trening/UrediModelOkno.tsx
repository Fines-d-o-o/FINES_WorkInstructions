"use client";

import { useState, type FormEvent } from "react";
import { Save } from "lucide-react";
import { MAX_NAZIV, MAX_OPIS } from "@/lib/trening";
import { shraniPodatkeModela } from "@/lib/treningApi";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ErrorText } from "@/components/ui/Notice";
import { POLJE } from "./NovModelOkno";

/** Naziv in opis obstoječega modela; mapa (ID) ostane ista, ker so nanjo vezani poskusi, ocene in objava. */
export function UrediModelOkno({
  modelId,
  naziv: zacetniNaziv,
  opis: zacetniOpis,
  onClose,
  onShranjeno,
}: {
  modelId: string;
  naziv: string;
  opis: string;
  onClose: () => void;
  onShranjeno: () => Promise<void>;
}) {
  const [naziv, setNaziv] = useState(zacetniNaziv);
  const [opis, setOpis] = useState(zacetniOpis);
  const [napaka, setNapaka] = useState<string | null>(null);
  const [delam, setDelam] = useState(false);
  const spremenjeno = naziv.trim() !== zacetniNaziv || opis.trim() !== zacetniOpis.trim();

  async function shrani(e: FormEvent) {
    e.preventDefault();
    if (delam || !spremenjeno) return;
    setDelam(true);
    setNapaka(null);
    try {
      await shraniPodatkeModela(modelId, naziv, opis);
      await onShranjeno();
    } catch (err) {
      setNapaka((err as Error).message);
    } finally {
      setDelam(false);
    }
  }

  return (
    <Modal
      open
      title="Uredi model"
      onClose={onClose}
      noga={
        <div className="flex justify-end gap-2">
          <Button variant="neutral" hint="Zapri okno brez shranjevanja" onClick={onClose}>
            Prekliči
          </Button>
          <Button
            type="submit"
            form="wi-uredi-model"
            variant="success"
            icon={Save}
            hint="Shrani naziv in opis modela"
            disabled={delam || !naziv.trim() || !spremenjeno}
          >
            {delam ? "Shranjujem ..." : "Shrani"}
          </Button>
        </div>
      }
    >
      <form id="wi-uredi-model" onSubmit={shrani} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-600">
          Naziv
          <input required maxLength={MAX_NAZIV} value={naziv} onChange={(e) => setNaziv(e.target.value)} title="Naziv sestava, npr. Omara FBM-40S" className={POLJE} />
          <span className="font-normal text-ink-400">
            Mapa ostane <span className="font-mono">trening/modeli/{modelId}/</span>
          </span>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-600">
          Opis za AI (neobvezno)
          <textarea
            value={opis}
            maxLength={MAX_OPIS}
            onChange={(e) => setOpis(e.target.value)}
            rows={5}
            title="Kaj je sestav, kaj je znano o montaži"
            placeholder="Kaj je sestav, kaj je znano o montaži, na kaj naj bo AI pozoren ..."
            className="rounded-lg border border-ink-200 p-3 text-sm font-normal focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100"
          />
        </label>
        {napaka && <ErrorText>{napaka}</ErrorText>}
      </form>
    </Modal>
  );
}
