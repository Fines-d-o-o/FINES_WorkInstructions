"use client";

import { Lock, LockOpen } from "lucide-react";
import { MIN_OCENA } from "@/lib/trening";
import { Button, IconButton } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { WarningText } from "@/components/ui/Notice";

export const MIN_OCENA_BESEDILO = MIN_OCENA.toFixed(1).replace(".", ",");

/** Ključavnica ob gumbu za potrditev, kadar je ocena prenizka. Odklepanje potrdi okno z opozorilom. */
export function Kljucavnica({ odklenjeno, onOdkleni, onZakleni }: { odklenjeno: boolean; onOdkleni: () => void; onZakleni: () => void }) {
  return odklenjeno ? (
    <IconButton variant="warning" icon={LockOpen} hint="Znova zakleni potrditev zaradi nizke ocene" onClick={onZakleni} />
  ) : (
    <IconButton variant="warning" icon={Lock} hint={`Odkleni potrditev z oceno pod ${MIN_OCENA_BESEDILO}`} onClick={onOdkleni} />
  );
}

export function OdkleniOcenoOkno({ open, razlogi, onClose, onOdkleni }: { open: boolean; razlogi: string[]; onClose: () => void; onOdkleni: () => void }) {
  return (
    <Modal
      open={open}
      title="Odklenem kljub nizki oceni?"
      onClose={onClose}
      sirina="max-w-md"
      noga={
        <div className="flex justify-end gap-2">
          <Button variant="neutral" hint="Pusti potrditev zaklenjeno" onClick={onClose}>
            Prekliči
          </Button>
          <Button variant="warning" icon={LockOpen} hint="Odkleni potrditev kljub nizki oceni" onClick={onOdkleni}>
            Odkleni
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-sm text-ink-700">
        <WarningText>
          Ocena je nižja od {MIN_OCENA_BESEDILO}. Ali želiš vseeno odkleniti potrditev za generiranje?
        </WarningText>
        <ul className="list-disc space-y-1 pl-5">
          {razlogi.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p>Posledice:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>generirani videi so lahko slabi ali napačni,</li>
          <li>za uporaben video bo morda potrebnih več generacij,</li>
          <li>več generacij pomeni večje stroške (API krediti) in več dela s pregledovanjem.</li>
        </ul>
      </div>
    </Modal>
  );
}
