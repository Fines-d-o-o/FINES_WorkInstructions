import { CELOTA, KRITERIJI, kljucOcene, type Ocena } from "@/lib/trening";
import {
  beriAi,
  beriIndeks,
  dodajVhod,
  izFile,
  jeVarnoIme,
  objaviNaProdukcijo,
  potrdiDruzino,
  preveriDostop,
  razlogIzklopa,
  sestavaModela,
  shraniAi,
  shraniAiModela,
  shraniOceno,
  shraniPolizdelke,
  ustvariModel,
  uskladiZahtevo,
  ustvariSliko,
  zahtevaVTrening,
  zetonIz,
  type Potrditev,
} from "@/lib/treningStreznik";

/**
 * Indeks training grounda: modeli, vhodne datoteke, poskusi AI-jev in ocene.
 * ?sestava=<model> vrne STEP drevo in kosovnico modela (imena in količine, brez geometrije).
 * ?stanje=1 vrne samo, ali gre za lokalni strežnik (za prikaz lokalnih akcij).
 */
export async function GET(req: Request) {
  const izklop = razlogIzklopa();
  if (izklop) return Response.json({ omogoceno: false, razlog: izklop, produkcija: true, lokalno: false });
  if (new URL(req.url).searchParams.get("stanje")) return Response.json({ lokalno: true });
  const ni = await preveriDostop(req);
  if (ni) return Response.json({ napaka: ni }, { status: 401 });
  try {
    const sestava = new URL(req.url).searchParams.get("sestava");
    if (sestava) return Response.json(await sestavaModela(sestava), { headers: { "Cache-Control": "no-store" } });
    return Response.json(await beriIndeks(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return napaka((e as Error).message, 500);
  }
}

/**
 * POST JSON { akcija: "ocena", model, ai, poskus, ocena } - shrani oceno poskusa v ocene.json.
 * POST multipart (akcija=model, id, naziv, opis, datoteke) - ustvari nov model.
 * POST JSON { akcija: "objavi" } - objavi trening na produkcijo (Supabase).
 * POST JSON { akcija: "zahteva", id } - zahtevo AI generiranja videov prenese v nov model treninga.
 * POST multipart (akcija=vhod, id, datoteke) - doda STEP / kosovnico obstoječemu modelu.
 * POST JSON { akcija: "ai" | "ai-modela" | "polizdelki" | "potrdi", ... } - nastavitve, polizdelki, potrditev družine.
 * POST JSON { akcija: "slika", model } - (ponovno) ustvari sličico modela iz STEP.
 */
export async function POST(req: Request) {
  const izklop = razlogIzklopa();
  if (izklop) return Response.json({ napaka: izklop }, { status: 403 });
  const ni = await preveriDostop(req);
  if (ni) return Response.json({ napaka: ni }, { status: 401 });

  try {
    if (req.headers.get("content-type")?.includes("multipart/form-data")) {
      const f = await req.formData();
      const id = String(f.get("id") ?? "").trim().toLowerCase();
      if (!jeVarnoIme(id)) return napaka("ID modela: male črke, številke, - ali _ (do 64 znakov).");
      if (f.get("akcija") === "vhod") {
        const vhod = f.getAll("datoteke").filter((d): d is File => d instanceof File && d.size > 0);
        await dodajVhod(id, await Promise.all(vhod.map(izFile)));
        return Response.json({ ok: true, slikaNapaka: vhod.some((d) => /\.(stp|step)$/i.test(d.name)) ? await ustvariSliko(id) : null });
      }
      const naziv = String(f.get("naziv") ?? "").trim();
      if (!naziv) return napaka("Vpiši naziv modela.");
      const datoteke = f.getAll("datoteke").filter((d): d is File => d instanceof File && d.size > 0);
      await ustvariModel(
        id,
        { naziv, opis: String(f.get("opis") ?? "").trim(), ai: String(f.get("ai") ?? "").split(",").filter(Boolean), ustvarjen: new Date().toISOString() },
        await Promise.all(datoteke.map(izFile)),
      );
      return Response.json({ ok: true, id, slikaNapaka: await ustvariSliko(id) });
    }

    const b = (await req.json()) as { akcija?: string; model?: string; ai?: unknown; poskus?: string; ocena?: Ocena; id?: number; del?: string;
      polizdelki?: unknown;
      potrditev?: Potrditev;
    };
    if (b.akcija === "objavi") return Response.json({ ok: true, ...(await objaviNaProdukcijo(zetonIz(req)!)) });
    if (b.akcija === "ai") {
      await shraniAi(b.ai);
      return Response.json({ ok: true });
    }
    if (b.akcija === "ai-modela") {
      await shraniAiModela(b.model ?? "", b.ai);
      return Response.json({ ok: true });
    }
    if (b.akcija === "polizdelki") {
      await shraniPolizdelke(b.model ?? "", b.polizdelki);
      return Response.json({ ok: true });
    }
    if (b.akcija === "potrdi") return Response.json({ ok: true, ...(await potrdiDruzino(zetonIz(req)!, b.potrditev!)) });
    if (b.akcija === "uskladi-zahtevo") {
      if (!Number.isInteger(b.id)) return napaka("Neveljavna zahteva.");
      await uskladiZahtevo(zetonIz(req)!, b.id!);
      return Response.json({ ok: true });
    }
    if (b.akcija === "zahteva") {
      if (!Number.isInteger(b.id)) return napaka("Neveljavna zahteva.");
      const r = await zahtevaVTrening(zetonIz(req)!, b.id!);
      return Response.json({ ok: true, ...r, slikaNapaka: await ustvariSliko(r.koda) });
    }
    if (b.akcija === "slika") {
      if (!b.model || !jeVarnoIme(b.model)) return napaka("Neveljaven model.");
      const n = await ustvariSliko(b.model);
      return n ? napaka(n, 500) : Response.json({ ok: true });
    }
    if (b.akcija !== "ocena") return napaka("Neznana akcija.");
    const del = b.del ?? CELOTA;
    const ai = (await beriAi()).find((a) => a.koda === b.ai)?.koda;
    if (!b.model || !jeVarnoIme(b.model) || !jeVarnoIme(del) || !ai || !b.poskus || !jeVarnoIme(b.poskus)) {
      return napaka("Neveljaven model / AI / poskus.");
    }
    const kriteriji: Ocena["kriteriji"] = {};
    for (const k of KRITERIJI) {
      const v = b.ocena?.kriteriji?.[k.koda];
      if (typeof v === "number" && v >= 1 && v <= 5) kriteriji[k.koda] = Math.round(v);
    }
    await shraniOceno(b.model, kljucOcene(ai, b.poskus, del), {
      kriteriji,
      komentar: String(b.ocena?.komentar ?? "").slice(0, 5000),
      datum: new Date().toISOString(),
    });
    return Response.json({ ok: true });
  } catch (e) {
    return napaka((e as Error).message, 500);
  }
}

const napaka = (sporocilo: string, status = 400) => Response.json({ napaka: sporocilo }, { status });
