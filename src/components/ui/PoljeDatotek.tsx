"use client";

import { useRef, useState } from "react";
import { CheckCircle2, type LucideIcon } from "lucide-react";

/** Polje za dodajanje več datotek (povleci in spusti ali klikni); zeleno, ko so datoteke dodane. */
export function PoljeDatotek({
  naslov,
  opis,
  accept,
  icon: Icon,
  hint,
  stevilo,
  onemogoceno = false,
  onFiles,
}: {
  naslov: string;
  opis: string;
  accept: string;
  icon: LucideIcon;
  hint: string;
  stevilo: number;
  onemogoceno?: boolean;
  onFiles: (f: FileList | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [nad, setNad] = useState(false);
  return (
    <>
      <button
        type="button"
        title={hint}
        disabled={onemogoceno}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setNad(true);
        }}
        onDragLeave={() => setNad(false)}
        onDrop={(e) => {
          e.preventDefault();
          setNad(false);
          if (!onemogoceno) onFiles(e.dataTransfer.files);
        }}
        className={`relative flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border-2 px-3 py-3 text-center text-sm transition-colors disabled:cursor-wait disabled:opacity-50 ${
          nad
            ? "border-solid border-fines-500 bg-fines-50"
            : stevilo
              ? "border-solid border-ok-500 bg-ok-50"
              : "border-dashed border-ink-300 bg-ink-100 hover:border-ink-400"
        }`}
      >
        {stevilo > 0 && <CheckCircle2 className="absolute right-2 top-2 h-4 w-4 text-ok-500" aria-hidden />}
        <Icon className={`h-6 w-6 ${nad ? "text-fines-500" : stevilo ? "text-ok-600" : "text-ink-400"}`} aria-hidden />
        <span className="font-semibold text-ink-800">{naslov}</span>
        <span className="text-xs text-ink-500">{stevilo ? `${stevilo} dodanih` : opis}</span>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={accept}
        hidden
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </>
  );
}
