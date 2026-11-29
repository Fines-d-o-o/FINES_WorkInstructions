/** Ozek trak napredka 0-100 % z napisom (zelen od meje naprej, sicer rumen). */
export function NapredekTrak({ odstotek, vRedu, naslov, napis, hint }: { odstotek: number; vRedu: boolean; naslov: string; napis: string; hint: string }) {
  const o = Math.min(100, Math.max(0, odstotek));
  return (
    <div title={hint}>
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className="font-semibold text-ink-600">{naslov}</span>
        <span className="font-bold tabular-nums text-ink-900">{napis}</span>
      </div>
      <div
        className="mt-1 h-2 overflow-hidden rounded-full bg-ink-200"
        role="progressbar"
        aria-label={naslov}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.floor(o)}
        aria-valuetext={napis}
      >
        <div className={`h-full rounded-full transition-[width] ${vRedu ? "bg-ok-500" : "bg-warn-500"}`} style={{ width: `${o}%` }} />
      </div>
    </div>
  );
}

/** Krogec, ki se polni kot torta: od vrha v smeri urinega kazalca (zelen od meje naprej, sicer rumen). */
export function NapredekKrog({ odstotek, vRedu, napis, hint }: { odstotek: number; vRedu: boolean; napis: string; hint: string }) {
  const o = Math.min(100, Math.max(0, odstotek));
  const barva = vRedu ? "var(--color-ok-500)" : "var(--color-warn-500)";
  return (
    <span className="inline-flex h-10 shrink-0 items-center gap-2" title={hint} role="img" aria-label={hint}>
      <span
        className={`h-7 w-7 rounded-full border-2 ${vRedu ? "border-ok-500" : "border-warn-500"}`}
        style={{ background: `conic-gradient(${barva} ${o}%, var(--color-ink-100) ${o}%)` }}
        aria-hidden
      />
      <span className="text-sm font-bold tabular-nums text-ink-800" aria-hidden>
        {napis}
      </span>
    </span>
  );
}
