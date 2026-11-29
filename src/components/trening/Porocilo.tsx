"use client";

import { useId } from "react";
import { Lightbulb } from "lucide-react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

// react-markdown ne izriše surovega HTML - besedilo piše AI, zato je to pomembno.
const ELEMENTI: Components = {
  h1: ({ children }) => <h3 className="mb-2 mt-1 text-lg font-bold text-ink-900">{children}</h3>,
  h2: ({ children }) => <h3 className="mb-2 mt-4 text-base font-bold text-ink-900">{children}</h3>,
  h3: ({ children }) => <h4 className="mb-1 mt-4 text-sm font-bold text-fines-600">{children}</h4>,
  h4: ({ children }) => <h5 className="mb-1 mt-3 text-sm font-bold text-ink-800">{children}</h5>,
  p: ({ children }) => <p className="my-2 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1.5 pl-5 marker:text-fines-500">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1.5 pl-5 marker:font-semibold marker:text-fines-600">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-ink-900">{children}</strong>,
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noreferrer" title="Odpri povezavo v novem zavihku" className="text-fines-600 hover:underline">
      {children}
    </a>
  ),
  blockquote: ({ children }) => <blockquote className="my-2 rounded-lg border-l-4 border-fines-500 bg-fines-50 px-3 py-1">{children}</blockquote>,
  code: ({ children }) => <code className="break-words rounded bg-ink-100 px-1 py-0.5 font-mono text-[0.85em] text-ink-800">{children}</code>,
  pre: ({ children }) => (
    <pre className="my-2 overflow-x-auto rounded-lg bg-ink-900 p-3 text-xs [&_code]:break-normal [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-ink-100">
      {children}
    </pre>
  ),
  hr: () => <hr className="my-4 border-ink-200" />,
  // slik iz besedila ne nalagamo (lahko bi kazale na zunanji naslov)
  img: ({ alt }) => <span className="text-ink-500">[{alt || "slika"}]</span>,
  // tabela v besedilu poročila - ni tabela s podatki, zato brez razvrščanja
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto pb-1 [--fp-thead-top:0px]">
      <table className="w-full min-w-[28rem] text-sm [overflow-wrap:break-word]">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="fp-thead">{children}</thead>,
  tr: ({ children }) => <tr className="border-b border-ink-100 align-top">{children}</tr>,
  th: ({ children, style }) => <th style={style} className="px-2">{children}</th>,
  td: ({ children, style }) => <td style={style} className="min-w-28 px-2 py-1.5">{children}</td>,
};

const brezKomentarjev = (s: string) => s.replace(/<!--[\s\S]*?-->/g, "");

export function MarkdownBesedilo({ children }: { children: string }) {
  return (
    <div className="min-w-0 text-sm text-ink-700 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [overflow-wrap:anywhere]">
      <Markdown remarkPlugins={[remarkGfm]} components={ELEMENTI}>
        {brezKomentarjev(children)}
      </Markdown>
    </div>
  );
}

/** Razdeli besedilo po naslovih "## " (zunaj blokov kode). */
function razdelki(besedilo: string): { naslov: string | null; vsebina: string }[] {
  const out: { naslov: string | null; vrstice: string[] }[] = [{ naslov: null, vrstice: [] }];
  let koda = false;
  for (const v of brezKomentarjev(besedilo).replace(/\r\n/g, "\n").split("\n")) {
    if (/^\s*(```|~~~)/.test(v)) koda = !koda;
    const n = koda ? null : /^##\s+(.+)$/.exec(v);
    if (n) out.push({ naslov: n[1].replace(/[*`]/g, ""), vrstice: [] });
    else out[out.length - 1].vrstice.push(v);
  }
  return out.map((r) => ({ naslov: r.naslov, vsebina: r.vrstice.join("\n").trim() })).filter((r) => r.naslov || r.vsebina);
}

/** Poročilo: uvod, kazalo razdelkov (skok) in razdelki z jasno ločenimi glavami. */
export function Porocilo({ children }: { children: string }) {
  const id = useId();
  const vsi = razdelki(children);
  const naslovljeni = vsi.filter((r) => r.naslov);
  const zapis = (i: number) => `${id}-${i}`;
  let st = 0;
  return (
    <article className="flex min-w-0 flex-col gap-3">
      {naslovljeni.length > 2 && (
        <nav aria-label="Razdelki poročila" className="flex flex-wrap gap-1.5">
          {naslovljeni.map((r, i) => (
            <button
              key={i}
              type="button"
              title={`Pojdi na razdelek ${r.naslov}`}
              onClick={() => document.getElementById(zapis(i))?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="rounded-full border border-ink-200 bg-white px-2.5 py-1 text-xs font-semibold text-ink-600 hover:bg-ink-100"
            >
              {r.naslov}
            </button>
          ))}
        </nav>
      )}
      {vsi.map((r, i) => {
        if (!r.naslov) return <MarkdownBesedilo key={i}>{r.vsebina}</MarkdownBesedilo>;
        const n = st++;
        return (
          <section key={i} id={zapis(n)} className="scroll-mt-20 overflow-hidden rounded-lg border border-ink-200">
            <h3 className="border-b border-l-4 border-ink-200 border-l-fines-500 bg-ink-50 px-3 py-2 text-base font-bold text-ink-900">{r.naslov}</h3>
            <div className="p-3">
              {r.vsebina ? <MarkdownBesedilo>{r.vsebina}</MarkdownBesedilo> : <p className="text-sm text-ink-400">Ni vsebine.</p>}
            </div>
          </section>
        );
      })}
    </article>
  );
}

/** Spoznanja: alineje "- [Kategorija] besedilo" združi po kategorijah; ostalo besedilo ostane nad njimi. */
export function Spoznanja({ children }: { children: string }) {
  const uvod: string[] = [];
  const skupine = new Map<string, string[]>();
  let zadnja: string[] | null = null;
  for (const v of brezKomentarjev(children).replace(/\r\n/g, "\n").split("\n")) {
    const m = /^[-*]\s+(?:\*\*)?\[([^\]]+)\](?:\*\*)?\s*(.*)$/.exec(v);
    if (m) {
      zadnja = skupine.get(m[1]) ?? [];
      skupine.set(m[1], zadnja);
      zadnja.push(m[2]);
    } else if (zadnja && /^\s+\S/.test(v)) zadnja[zadnja.length - 1] += `\n${v.replace(/^ {2}/, "")}`;
    else {
      if (v.trim()) zadnja = null;
      uvod.push(v);
    }
  }
  if (!skupine.size) return <Porocilo>{children}</Porocilo>;
  return (
    <div className="flex flex-col gap-3">
      {uvod.join("").trim() && <MarkdownBesedilo>{uvod.join("\n")}</MarkdownBesedilo>}
      {[...skupine].map(([kategorija, seznam]) => (
        <section key={kategorija} className="overflow-hidden rounded-lg border border-ink-200">
          <h3 className="flex items-center gap-2 border-b border-l-4 border-ink-200 border-l-fines-500 bg-ink-50 px-3 py-2 text-base font-bold text-ink-900">
            <Lightbulb className="h-4 w-4 shrink-0 text-fines-500" aria-hidden />
            {kategorija}
            <span className="ml-auto text-xs font-semibold text-ink-500" title="Število spoznanj v kategoriji">
              {seznam.length}
            </span>
          </h3>
          <ol className="divide-y divide-ink-100">
            {seznam.map((s, i) => (
              <li key={i} className="flex gap-3 px-3 py-2.5">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-fines-50 text-xs font-bold text-fines-700">{i + 1}</span>
                <MarkdownBesedilo>{s}</MarkdownBesedilo>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
