import { createReadStream, promises as fs } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { jePriloga } from "@/lib/trening";
import { beriAi, jeVarnoIme, preveriDostop, razlogIzklopa, varnaPot } from "@/lib/treningStreznik";

const TIPI: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".log": "text/plain; charset=utf-8",
  ".csv": "text/plain; charset=utf-8",
  ".py": "text/plain; charset=utf-8",
};

/**
 * Samo sličica modela, priloge promptov in izhodi poskusov znanih AI-jev (celota ali polizdelek).
 * Brez "." in ".." v poti, da prek mape AI-ja ni mogoče priti do vhod/.
 */
async function dovoljena(pot: string): Promise<boolean> {
  const d = pot.split("/");
  if (d.some((x) => !x || x === "." || x === ".." || x.includes("\\"))) return false;
  if (d[0] !== "modeli" || !jeVarnoIme(d[1] ?? "")) return false;
  if (d.length === 3 && d[2] === "slika.png") return true;
  // priloge promptov: modeli/<model>/prompti/<del>/<ai>/<poskus>/<datoteka>
  if (d[2] === "prompti") return d.length === 7 && jePriloga(d[6]) && (await beriAi()).some((a) => a.koda === d[4]);
  const poskus = d[2] === "polizdelki" ? d.slice(4) : d.slice(2);
  return poskus.length >= 3 && (await beriAi()).some((a) => a.koda === poskus[0]);
}

/**
 * GET ?pot=modeli/<model>/<ai>/<poskus>/<datoteka>&t=<žeton> (ali modeli/<model>/slika.png)
 * Vrne izhodno datoteko poskusa. Podpira Range (premikanje po videu).
 * Vhodnih CAD datotek ne vrača - te ostanejo samo na disku.
 */
export async function GET(req: Request) {
  const izklop = razlogIzklopa();
  if (izklop) return new Response(izklop, { status: 403 });
  const ni = await preveriDostop(req);
  if (ni) return new Response(ni, { status: 401 });

  const pot = new URL(req.url).searchParams.get("pot") ?? "";
  if (!(await dovoljena(pot))) return new Response("Neveljavna pot.", { status: 400 });
  const abs = varnaPot(pot);
  if (!abs) return new Response("Neveljavna pot.", { status: 400 });

  let st;
  try {
    st = await fs.stat(abs);
  } catch {
    return new Response("Datoteka ne obstaja.", { status: 404 });
  }
  if (!st.isFile()) return new Response("Ni datoteka.", { status: 400 });

  const tip = TIPI[path.extname(abs).toLowerCase()] ?? "application/octet-stream";
  const glave: Record<string, string> = {
    "Content-Type": tip,
    "Accept-Ranges": "bytes",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (tip === "application/octet-stream") {
    glave["Content-Disposition"] = `attachment; filename="${path.basename(abs).replace(/[^\w.-]/g, "_")}"`;
  }

  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2]) && st.size > 0) {
    let zacetek = range[1] ? Number(range[1]) : NaN;
    let konec = range[2] ? Number(range[2]) : st.size - 1;
    if (Number.isNaN(zacetek)) {
      zacetek = Math.max(0, st.size - konec);
      konec = st.size - 1;
    }
    konec = Math.min(konec, st.size - 1);
    if (zacetek > konec) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${st.size}` } });
    }
    const tok = Readable.toWeb(createReadStream(abs, { start: zacetek, end: konec })) as ReadableStream;
    return new Response(tok, {
      status: 206,
      headers: { ...glave, "Content-Range": `bytes ${zacetek}-${konec}/${st.size}`, "Content-Length": String(konec - zacetek + 1) },
    });
  }

  const tok = Readable.toWeb(createReadStream(abs)) as ReadableStream;
  return new Response(tok, { headers: { ...glave, "Content-Length": String(st.size) } });
}
