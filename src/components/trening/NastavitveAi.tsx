"use client";

import { useRef, useState } from "react";
import { ImageUp, Plus, Save, X } from "lucide-react";
import { vKodo, type AiModel } from "@/lib/trening";
import { shraniAi, shraniAiModela } from "@/lib/treningApi";
import { useNeshranjeno, lahkoZapustim } from "@/lib/neshranjeno";
import { Button, IconButton } from "@/components/ui/Button";
import { FilterCheckbox } from "@/components/ui/Filtri";
import { Modal } from "@/components/ui/Modal";
import { ErrorText } from "@/components/ui/Notice";
import { AiLogo } from "./AiLogo";

export const POLJE =
  "h-11 w-full min-w-0 rounded-lg border border-ink-200 bg-white px-3 text-base font-normal text-ink-900 focus:border-fines-500 focus:outline-none focus:ring-2 focus:ring-fines-100 sm:h-10 sm:text-sm";
export const OZNAKA = "flex min-w-0 flex-col gap-1 text-xs font-semibold text-ink-600";

const MAX_LOGO = 150 * 1024;

/** Nastavitve AI treninga: kateri AI-ji so na voljo (ime, orodje, model, logo). Shrani se v trening/ai.json. */
export function NastavitveAiOkno({ ai, onClose, onShranjeno }: { ai: AiModel[]; onClose: () => void; onShranjeno: () => Promise<void> }) {
  const [seznam, setSeznam] = useState<(AiModel & { nov?: boolean })[]>(ai);
  const [napaka, setNapaka] = useState<string | null>(null);
  const [delam, setDelam] = useState(false);
  useNeshranjeno(JSON.stringify(seznam) !== JSON.stringify(ai));

  const nastavi = (i: number, s: Partial<AiModel>) => setSeznam((x) => x.map((a, j) => (j === i ? { ...a, ...s } : a)));
  const zapri = () => lahkoZapustim() && onClose();

  async function shrani() {
    setNapaka(null);
    // koda novega AI nastane iz imena; je ime mape, zato se kasneje ne spreminja
    const zasedene = new Set(seznam.filter((a) => !a.nov).map((a) => a.koda));
    const zaShraniti: AiModel[] = [];
    for (const { nov, ...a } of seznam) {
      let koda = a.koda;
      if (nov) {
        const osnova = vKodo(a.naziv, 30);
        if (!osnova) return setNapaka("Vpiši ime novega AI.");
        koda = osnova;
        for (let n = 2; zasedene.has(koda) || ["vhod", "polizdelki", "celota"].includes(koda); n++) koda = `${osnova}-${n}`;
        zasedene.add(koda);
      }
      zaShraniti.push({ ...a, koda });
    }
    setDelam(true);
    try {
      await shraniAi(zaShraniti);
      await onShranjeno();
    } catch (e) {
      setNapaka((e as Error).message);
    } finally {
      setDelam(false);
    }
  }

  return (
    <Modal
      open
      title="Nastavitve AI treninga"
      onClose={zapri}
      sirina="max-w-3xl"
      noga={
        <div className="flex flex-wrap gap-2">
          <Button
            variant="success"
            icon={Plus}
            hint="Dodaj nov AI na seznam"
            onClick={() => setSeznam((s) => [...s, { koda: `nov-${Date.now()}`, naziv: "", orodje: "", model: "", logo: "", aktiven: true, privzet: false, nov: true }])}
          >
            Dodaj AI
          </Button>
          <Button className="ml-auto" variant="neutral" hint="Zapri okno brez shranjevanja" onClick={zapri}>
            Prekliči
          </Button>
          <Button variant="success" icon={Save} hint="Shrani nastavitve AI treninga" onClick={shrani} disabled={delam}>
            {delam ? "Shranjujem ..." : "Shrani"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-600">
          AI-ji, s katerimi lahko treniraš. Izklopljen AI ni na voljo za nove modele, njegovi poskusi pa ostanejo vidni.
        </p>
        {seznam.map((a, i) => (
          <section key={a.koda} className={`rounded-lg border border-ink-200 p-3 ${a.aktiven ? "" : "bg-ink-50"}`} aria-label={a.naziv || "Nov AI"}>
            <div className="flex items-start gap-3">
              <LogoPolje ai={a} onLogo={(logo) => nastavi(i, { logo })} onNapaka={setNapaka} />
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-3">
                <label className={OZNAKA}>
                  Ime AI
                  <input value={a.naziv} onChange={(e) => nastavi(i, { naziv: e.target.value })} title="Ime AI, kot se prikaže v aplikaciji" placeholder="Claude Fable 5.2" className={POLJE} />
                </label>
                <label className={OZNAKA}>
                  Ime modela
                  <input value={a.model} onChange={(e) => nastavi(i, { model: e.target.value })} title="Točno ime modela AI" placeholder="claude-fable-5-2" className={POLJE} />
                </label>
                <label className={OZNAKA}>
                  Orodje
                  <input value={a.orodje} onChange={(e) => nastavi(i, { orodje: e.target.value })} title="Kje AI dela, npr. Claude Code" placeholder="Claude Code v VS Code" className={POLJE} />
                </label>
              </div>
              {a.nov && <IconButton hint="Odstrani nov AI s seznama" icon={X} variant="danger" onClick={() => setSeznam((s) => s.filter((_, j) => j !== i))} />}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <FilterCheckbox label="Na voljo" checked={a.aktiven} onChange={(v) => nastavi(i, { aktiven: v, privzet: v && a.privzet })} hint="AI je na voljo za nove modele" />
              {a.aktiven && (
                <FilterCheckbox label="Predizbran pri novem modelu" checked={a.privzet} onChange={(v) => nastavi(i, { privzet: v })} hint="Predizbran v oknu Nov model" />
              )}
              {!a.nov && (
                <span className="ml-auto font-mono text-xs text-ink-400" title="Koda AI je ime mape poskusov">
                  {a.koda}
                </span>
              )}
            </div>
          </section>
        ))}
        {napaka && <ErrorText>{napaka}</ErrorText>}
      </div>
    </Modal>
  );
}

function LogoPolje({ ai, onLogo, onNapaka }: { ai: AiModel; onLogo: (l: string) => void; onNapaka: (n: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  function sprejmi(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(png|jpeg|svg\+xml|webp)$/.test(f.type) || f.size > MAX_LOGO) return onNapaka("Logo naj bo PNG, JPG, SVG ali WEBP do 150 KB.");
    onNapaka(null);
    const r = new FileReader();
    r.onload = () => onLogo(String(r.result));
    r.readAsDataURL(f);
  }
  return (
    <button
      type="button"
      title="Izberi logotip AI (PNG, JPG, SVG)"
      onClick={() => input.current?.click()}
      className="group relative flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-ink-200 bg-white hover:border-fines-500"
    >
      <AiLogo ai={ai} className="h-10 w-10" />
      <span className="absolute -bottom-1.5 -right-1.5 rounded-full border border-ink-200 bg-white p-1 text-ink-500 group-hover:text-fines-500">
        <ImageUp className="h-3.5 w-3.5" aria-hidden />
      </span>
      <input
        ref={input}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/svg+xml,image/webp"
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          sprejmi(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </button>
  );
}

/** Izbira AI-jev za model (Nov model, AI-ji modela). Zaklenjenega (ima poskuse) ni mogoče odznačiti. */
export function IzbiraAi({
  ai,
  izbrani,
  onChange,
  zaklenjeni = [],
}: {
  ai: AiModel[];
  izbrani: string[];
  onChange: (v: string[]) => void;
  zaklenjeni?: string[];
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label="AI-ji za trening">
      {ai.map((a) => {
        const zaklenjen = zaklenjeni.includes(a.koda);
        const izbran = zaklenjen || izbrani.includes(a.koda);
        return (
          <label
            key={a.koda}
            title={zaklenjen ? `${a.naziv} že ima poskuse tega modela` : `Treniraj z ${a.naziv}`}
            className={`flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${izbran ? "border-fines-500 bg-fines-50" : "border-ink-200 bg-white hover:bg-ink-100"}`}
          >
            <input
              type="checkbox"
              checked={izbran}
              disabled={zaklenjen}
              onChange={(e) => onChange(e.target.checked ? [...izbrani, a.koda] : izbrani.filter((k) => k !== a.koda))}
              className="h-4 w-4 shrink-0 accent-fines-500"
            />
            <AiLogo ai={a} className="h-6 w-6" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink-900">{a.naziv}</span>
              <span className="block truncate text-xs text-ink-500">{zaklenjen ? "ima poskuse" : a.orodje}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** Sprememba izbranih AI-jev obstoječega modela. */
export function AiModelaOkno({
  modelId,
  ai,
  izbrani,
  zaklenjeni,
  onClose,
  onShranjeno,
}: {
  modelId: string;
  ai: AiModel[];
  izbrani: string[];
  zaklenjeni: string[];
  onClose: () => void;
  onShranjeno: () => Promise<void>;
}) {
  const [v, setV] = useState(izbrani);
  const [napaka, setNapaka] = useState<string | null>(null);
  const [delam, setDelam] = useState(false);
  const skupaj = [...new Set([...v, ...zaklenjeni])];

  async function shrani() {
    setDelam(true);
    try {
      await shraniAiModela(modelId, skupaj);
      await onShranjeno();
    } catch (e) {
      setNapaka((e as Error).message);
    } finally {
      setDelam(false);
    }
  }

  return (
    <Modal
      open
      title="AI-ji tega modela"
      onClose={onClose}
      noga={
        <div className="flex justify-end gap-2">
          <Button variant="neutral" hint="Zapri okno brez shranjevanja" onClick={onClose}>
            Prekliči
          </Button>
          <Button variant="success" icon={Save} hint="Shrani izbrane AI-je modela" onClick={shrani} disabled={delam || !skupaj.length}>
            Shrani
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <IzbiraAi ai={ai.filter((a) => a.aktiven || izbrani.includes(a.koda))} izbrani={v} onChange={setV} zaklenjeni={zaklenjeni} />
        {napaka && <ErrorText>{napaka}</ErrorText>}
      </div>
    </Modal>
  );
}
