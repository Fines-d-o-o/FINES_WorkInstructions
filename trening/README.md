# AI trening (training ground)

Igrišče za trening AI-jev pri izdelavi 3D video navodil za montažo iz STEP modela. AI-ji so nastavljeni v `ai.json` (aplikacija: **Nastavitve**), za vsak model izbereš, kateri delajo.

Vsak AI dobi isto nalogo ([NALOGA_ZA_AI.md](NALOGA_ZA_AI.md)) in piše v svojo mapo. Rezultate oceniš v aplikaciji: **Priprava navodil → AI orodja → AI trening** (`/admin/trening`). Zavihek *Pregled* pokaže vse treninge, zavihek *Trening* posamezen model.

## Celoten proces

1. **Trening:** vodja razvoja trenira model in ocenjuje poskuse.
2. **Definicija polizdelkov:** naloži STEP in kosovnico, potrdi ujemanje in izbere elemente polizdelkov. Nastane `polizdelki.json`, povzetek gre v označen blok v `ZNANJE.md`.
3. **Potrdi za generiranje:** model se objavi, družina (prost seznam, tabela `wi_ai_druzine`) se odklene.
4. **AI generiranje videov:** razvojnik izbere družino in odda zahtevo za vse ali izbrane videe. Če ustrezne družine ni, odda zahtevo izven družine, vodja jo kasneje doda družini ali ustvari novo.

API ključi niso potrebni: AI-ja delata v VS Code, aplikacija samo bere mapo z diska.

## Postopek

1. **Dodaj model**: v aplikaciji klikni *Nov model* (naziv, opis, STEP datoteka). Druga možnost je ročno: ustvari `modeli/<id>/model.json` in STEP daj v `modeli/<id>/vhod/`.
2. **Dodaj navodila (neobvezno)**: v panelu AI-ja vpiši komentar za prvi prompt in dodaj priloge (slike, PDF ...). Priloge lahko dodaš tudi vsakemu naslednjemu promptu, komentar pa takrat vpišeš v oceno.
   **Kopiraj prompt**: v aplikaciji na strani Astre klikni *Prompt 01* in ga prilepi v Codex, enako na strani Fable za Claude Code.
3. Počakaj, da oba končata, nato v aplikaciji klikni **Osveži**.
4. Primerjaj videa (*Predvajaj oba*), poročila, korake in dele. Vsak poskus oceni v zavihku **Ocena**.
5. Za izboljšavo kopiraj *Prompt 02*. AI prebere svojo oceno in komentar, poišče vzrok težav in boljšo rešitev ter naredi nov poskus. Diagnozo zapiše na začetek poročila.
6. **Znanje**: v zavihku *Spoznanja* AI predlaga, kaj se je naučil. Dobre predloge prenesi v [ZNANJE.md](ZNANJE.md) (ročno ali prosi enega od AI-jev). Ta datoteka velja za oba AI-ja in vse naslednje poskuse, zato vanjo sodijo tudi tvoja pravila (npr. kateri sklopi so polizdelki).

## Sličica modela

Pregled treningov pokaže sličico sestava iz STEP (`modeli/<id>/slika.png`, 640 × 480, izometrični pogled, barve iz CAD, brez besedila). Izriše jo skripta `orodja/slika_modela.py` v okolju `okolje/fable` (OpenCascade + VTK):

```
trening/okolje/fable/venv312/Scripts/python.exe trening/orodja/slika_modela.py <id> [--gor z|y]
```

Aplikacija jo zažene sama ob *Nov model* in ob prenosu zahteve v trening, ročno pa z gumbom *Sličica iz STEP* v zavihku Trening. Privzeto je os Z navzgor (STEP sestav); če model leži, uporabi `--gor y`.

## Produkcija (objava)

Na Vercelu mape `trening/` ni. Gumb **Objavi na produkcijo** (samo lokalno) prenese modele, poskuse (meta, deli, koraki, poročila, spoznanja), ocene in ZNANJE.md v tabele `wi_ai_*`, video, predogled in sličico modela pa v zaseben bucket `wi_trening` (največ 50 MB na datoteko). Produkcija jih pokaže samo za branje, uporabnikom s stranjo AI trening ali AI generiranje videov. Že naloženih datotek z isto velikostjo ponovna objava ne nalaga znova.

## Zahteve razvojnikov (AI generiranje videov)

Razvojnik na strani **AI orodja → AI generiranje videov** naloži STEP, kosovnico, slike in pojasnila (bucket `wi_ai_vhod`). Značka v meniju pokaže čakajoče zahteve. Lokalno gumb **V trening** ustvari model `modeli/z<id>-<naziv>/` (datoteke v `vhod/step`, `vhod/kosovnica`, `vhod/slike`, pojasnila v `model.json`), nato naprej po zgornjem postopku.

## Struktura

```
trening/
  NALOGA_ZA_AI.md          skupna naloga in format izhoda (enaka za oba AI-ja)
  ZNANJE.md                potrjena pravila in spoznanja (bereta oba, ureja človek)
  okolje/<ai>/             orodja in venv posameznega AI-ja (ni v gitu)
  modeli/<id>/
    model.json             naziv, opis (gumb Uredi; ime mape ostane isto)
    vhod/                  STEP (kasneje BOM) - ni v gitu
    prompti.json           tvoja navodila za prvi prompt (piše aplikacija)
    prompti/<del>/<ai>/01/ ...  priloge posameznega prompta - niso v gitu
    ocene.json             tvoje ocene (piše aplikacija)
    polizdelki.json        definicija polizdelkov (piše aplikacija)
    <ai>/01/, 02/ ...      poskusi celotnega izdelka
    polizdelki/<del>/<ai>/01/ ...  poskusi polizdelka
```

## Git

V git **ne gredo** (`.gitignore`): `vhod/`, `prompti/` (priloge), `okolje/`, STEP, video, GLB/OBJ in Blender datoteke. To so interni konstrukcijski podatki, poleg tega so datoteke velike. V git gredo `meta.json`, `porocilo.md`, `deli.json`, `koraki.json`, skripte in ocene, tako da ostane zgodovina primerjav.

## Varnost

Stran deluje samo na lokalnem strežniku (na Vercelu je izklopljena) in samo za uporabnike s stranjo AI trening (Podatki → Dostop uporabnikov). Lokalni strežnik teče na `0.0.0.0`, zato API preveri prijavo za vsako datoteko. Vhodnih STEP datotek API ne vrača.
