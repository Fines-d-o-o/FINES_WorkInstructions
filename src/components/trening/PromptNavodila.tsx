"use client";

import { useId, type ClipboardEvent } from "react";
import { ClipboardPaste, FileText, Paperclip, RotateCcw, Save, X } from "lucide-react";
import { PRILOGE_KONCNICE, jeSlika, type Datoteka } from "@/lib/trening";
import { dodajPriloge, odstraniPrilogo } from "@/lib/treningApi";
import type { KljucPrompta } from "@/lib/treningStreznik";
import { Button } from "@/components/ui/Button";
import { PoljeDatotek } from "@/components/ui/PoljeDatotek";
import { useToast } from "@/components/ui/Toast";
import { velikost } from "./oblika";

/** Navodila za naslednji prompt: komentar (samo prvi prompt) in priloge (vsak prompt). */
export function PromptNavodila({
  kljuc,
  komentar,
  onKomentar,
  spremenjeno,
  shranjujem,
  onShrani,
  onPreklici,
  priloge,
  nalagam,
  onNalagam,
  url,
  onSpremenjeno,
}: {
  kljuc: KljucPrompta;
  /** null = prompt nima komentarja (komentar je v oceni prejšnjega poskusa). */
  komentar: string | null;
  onKomentar: (v: string) => void;
  spremenjeno: boolean;
  shranjujem: boolean;
  onShrani: () => void;
  onPreklici: () => void;
  priloge: Datoteka[];
  nalagam: boolean;
  onNalagam: (v: boolean) => void;
  url: (pot: string) => string;
  onSpremenjeno: () => Promise<void>;
}) {
  const notify = useToast();
  const idPolja = useId();

  async function izvedi(f: () => Promise<unknown>, sporocilo: string) {
    onNalagam(true);
    try {
      await f();
      notify("success", sporocilo);
    } catch (e) {
      notify("error", (e as Error).message);
    }
    await onSpremenjeno();
    onNalagam(false);
  }

  const dodaj = (f: File[]) => {
    if (f.length && !nalagam) izvedi(() => dodajPriloge(kljuc, f), "Priloge so dodane k promptu.");
  };

  function obPrilepi(e: ClipboardEvent) {
    const f = Array.from(e.clipboardData.files);
    // Excel in Word kopirata besedilo skupaj s sliko - v polje gre besedilo
    if (!f.length || e.clipboardData.types.includes("text/plain")) return;
    e.preventDefault();
    dodaj(f);
  }

  async function prilepi() {
    try {
      const slike: File[] = [];
      for (const i of await navigator.clipboard.read()) {
        const tip = i.types.find((t) => t === "image/png" || t === "image/jpeg");
        if (tip) slike.push(new File([await i.getType(tip)], tip === "image/png" ? "slika.png" : "slika.jpg", { type: tip }));
      }
      if (slike.length) dodaj(slike);
      else notify("error", "V odložišču ni slike.");
    } catch {
      notify("error", "Odložišča ni mogoče prebrati - dovoli dostop ali sliko povleci v polje.");
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-ink-200 bg-ink-50 p-3" onPaste={obPrilepi}>
      <h3 className="text-sm font-bold text-ink-800">
        {komentar === null ? "Priloge za" : "Navodila za"} prompt {kljuc.poskus}
      </h3>
      {komentar !== null && (
        <div className="flex flex-col gap-1 text-xs font-semibold text-ink-600">
          <label htmlFor={idPolja}>Komentar</label>
          <textarea
            id={idPolja}
            value={komentar}
            maxLength={10_000}
            onChange={(e) => onKomentar(e.target.value)}
            disabled={shranjujem}
            rows={5}
            title="Navodila in podrobnosti za prvi prompt"
            placeholder="Zaporedje montaže, način spajanja, orodje, na kaj naj bo AI pozoren, kaj kaže posamezna slika ..."
            className="rounded-lg border border-ink-200 bg-white p-3 text-base font-normal text-ink-800 focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 sm:text-sm"
          />
          {spremenjeno && (
            <div className="mt-1 flex flex-wrap items-center justify-end gap-2">
              <span className="flex-1 text-warn-700">Neshranjeno (gumb Prompt {kljuc.poskus} shrani sam)</span>
              <Button variant="neutral" icon={RotateCcw} hint="Zavrzi neshranjene spremembe navodil" onClick={onPreklici} disabled={shranjujem}>
                Prekliči
              </Button>
              <Button variant="success" icon={Save} hint="Shrani navodila za prvi prompt" onClick={onShrani} disabled={shranjujem}>
                {shranjujem ? "Shranjujem ..." : "Shrani navodila"}
              </Button>
            </div>
          )}
        </div>
      )}
      <PoljeDatotek
        naslov={nalagam ? "Nalagam ..." : "Priloge"}
        opis="Slike, PDF, Excel, Word, besedilo - povleci ali klikni"
        accept={PRILOGE_KONCNICE.join(",")}
        icon={Paperclip}
        hint="Dodaj slike in datoteke k promptu"
        stevilo={priloge.length}
        onemogoceno={nalagam}
        onFiles={(f) => dodaj(Array.from(f ?? []))}
      />
      <PrilogeSeznam
        priloge={priloge}
        url={url}
        onOdstrani={
          nalagam
            ? undefined
            : (ime) => {
                if (window.confirm(`Izbrišem prilogo ${ime}?`)) izvedi(() => odstraniPrilogo(kljuc, ime), "Priloga je izbrisana.");
              }
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-[min(100%,12rem)] flex-1 text-xs text-ink-500">
          {komentar === null
            ? "Komentar za ta prompt vpiši v oceno poskusa, na sliko se skliči z imenom datoteke."
            : "Na sliko se v komentarju skliči z imenom datoteke."}
        </p>
        <Button variant="success" icon={ClipboardPaste} hint="Dodaj sliko iz odložišča k promptu" onClick={prilepi} disabled={nalagam}>
          Prilepi sliko
        </Button>
      </div>
    </div>
  );
}

/** Priloge prompta: sličica ali ikona, klik odpre datoteko. Brez onOdstrani samo za branje. */
export function PrilogeSeznam({ priloge, url, onOdstrani }: { priloge: Datoteka[]; url: (pot: string) => string; onOdstrani?: (ime: string) => void }) {
  if (!priloge.length) return null;
  return (
    <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {priloge.map((d) => (
        <li key={d.pot} className="relative min-w-0 rounded-lg border border-ink-200 bg-white p-2 text-xs">
          <a href={url(d.pot)} target="_blank" rel="noreferrer" title={`Odpri ${d.ime} v novem zavihku`} className="block">
            {jeSlika(d.ime) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url(d.pot)} alt={d.ime} loading="lazy" className="h-24 w-full object-contain" />
            ) : (
              <span className="flex h-24 items-center justify-center text-ink-400">
                <FileText className="h-8 w-8" aria-hidden />
              </span>
            )}
            <span className="mt-1 block truncate font-mono text-fines-600">{d.ime}</span>
            <span className="text-ink-500">{velikost(d.velikost)}</span>
          </a>
          {onOdstrani && (
            <button
              type="button"
              title={`Izbriši prilogo ${d.ime}`}
              aria-label={`Izbriši prilogo ${d.ime}`}
              onClick={() => onOdstrani(d.ime)}
              className="absolute right-1 top-1 rounded-lg border border-ink-200 bg-white p-2 text-nok-500 hover:bg-nok-50"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
