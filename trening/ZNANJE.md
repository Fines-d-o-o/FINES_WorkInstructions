# Znanje training grounda

Potrjena spoznanja in pravila za izdelavo 3D video navodil. Bereta ga **oba AI-ja** pred vsakim poskusom. Pravila tukaj imajo prednost pred predlogi v `NALOGA_ZA_AI.md`.

Kako se dopolnjuje:
- AI predloge zapiše v `spoznanja.md` svojega poskusa (v aplikaciji: zavihek **Spoznanja**).
- Človek predlog preveri in ga prenese sem. AI-ja te datoteke ne spreminjata.
- Vsaka točka ima vir (model / poskus ali odločitev človeka), da se ve, od kod je.

Oznake: **PRAVILO** = obvezno upoštevaj · **DEJSTVO** = preverjeno · **DOMNEVA** = še ni potrjeno, preveri.

---

## Proces montaže (polizdelki in končni izdelki)

> V pripravi. Montaža sledi procesu izdelave polizdelkov in končnih izdelkov, ki iz kosovnice ni (v celoti) razviden. Tukaj bodo navodila, kateri sklopi so polizdelki, kateri končni izdelki in v kakšnem zaporedju nastajajo.

- PRAVILO: Zaporedja montaže in delitve na polizdelke ne sklepaj samo iz kosovnice ali oblike. Kar ni določeno tukaj ali v `model.json`, označi kot `ni znano / zahteva potrditev`. (vir: odločitev, 21. 11. 2026)

<!-- POLIZDELKI:ZACETEK (piše aplikacija, ne urejaj ročno) -->
## Polizdelki po modelih

Pri drugi različici iste družine so šifre drugačne: ustrezen sklop poišči po nazivu, klasifikatu in mestu v kosovnici. Če ni enoličen, ga označi kot `ni znano / zahteva potrditev`.

### Vitrina SCH 4 (`modeli/sch4/polizdelki.json`)

- PRAVILO: Število videov: 4 - celoten izdelek in polizdelke Stikalna (upravljalna) plošča, Led svetilo, Vrata vitrine. (vir: definicija polizdelkov)
- PRAVILO: Polizdelek **Stikalna (upravljalna) plošča** (36 elementov): Plošča elektro in upravljalna - sestav S (099-10412, MLU126016500); Krmilnik Evco (MTC321003500); Šablona upravljalne plošče SCH-4 (MTC326049401); šablona za tečaje in magnet (MTC321030902). Stikalna plošča na sprednjem delu. Vsebuje ploščo, sponke, ožičenje, magnete. Stikalno se z vso opremo privijači na sprednji del vitrine.
- PRAVILO: Polizdelek **Led svetilo** (7 elementov): Nosilec LED svetil levi - sestav SCH 4 (099-10416, MLU126023100). Led svetilo z led trakom, alu profilom in kovinskim ogrodjem.
- PRAVILO: Polizdelek **Vrata vitrine** (17 elementov): Vrata leva - sestav SCH 4 (099-10418, MLU126015700); Steklo vrat 646x485x4 (MTC326045200); Levi sestav steklenih vrat vitrine (027-10069, MLU126015800); Tečaj vitrine - zvarjenec SCH (097-10134, MLU122028802). Vrata s steklom, tečaji, prekrivi

<!-- POLIZDELKI:KONEC -->

## CAD uvoz (STEP)

- DEJSTVO: STEP vsebuje natančno B-Rep geometrijo (ploskve, robovi), ne trikotnikov. Za prikaz / animacijo jo je treba z CAD jedrom (npr. OpenCascade) tesselirati v mrežo. (vir: splošno znanje, 21. 11. 2026)
- PRAVILO: Ne predpostavljaj, da STEP ohrani drevo sestava, imena ali podatke iz izvornega CAD-a (Inventor). Preveri na dejanski datoteki. (vir: začetni kontekst)

## Mreža (tesselacija)

## Identifikacija delov

## Montaža

## Animacija

## Render / video

## Orodja in okolje

- DEJSTVO: Na delovnem računalniku so Windows 11, Python 3.15, ffmpeg 9.0, Node 24; Blender in FreeCAD nista nameščena. (vir: preverjeno 21. 11. 2026)
- DOMNEVA: CAD paketi za Python (`cadquery`, `OCP`) morda še nimajo izdaje za Python 3.15. V tem primeru uporabi starejši Python v `trening/okolje/<ai>/`. (vir: 21. 11. 2026, ni preverjeno)

## Ocenjevanje (kaj človek pričakuje)

- PRAVILO: Ob slabi oceni se pričakuje diagnoza vzroka in boljša rešitev (orodje, postopek, kontrola), ne samo ponovno generiranje z drugimi parametri. (vir: odločitev, 21. 11. 2026)
