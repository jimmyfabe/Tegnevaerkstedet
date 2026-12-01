# CLAUDE.md — Tegneværkstedet (arbejdsnavn)

Tegneapp til to børn i indskolingsalderen, der næsten ikke kan læse (iPad i landskab i tastaturcover, finger og evt. Apple Pencil): mest farvelægning,
trin for trin (på papir eller på iPad'en) og senere en voksendel. Den skal give lyst og udvikle dem, ikke bare være leg.
Oplægget: `D:\Claude\Info\tegneapp-oplaeg-2026-11-12.html`. Status og testliste: `STATUS.md`.

## Regler
- **Pigernes navne, skole, by, fødselsdag og fotos må aldrig i repoet eller i filnavne.** Spærren før commit
  (`.githooks/pre-commit`, slås til med `git config core.hooksPath .githooks`) kører alle tests og afviser ord fra den
  private liste `~/.claude/private/pigernes-ord.txt` i tilføjede linjer og filnavne. Aldrig `--no-verify`.
- **Børneregler** (som Lystårnet): trykflader ≥ 52 px, ingen tekst barnet skal læse (ikoner + `aria-label`), højst
  3–5 valg pr. skærm, intet ur, ingen point, intet «forkert». Tekst kun i voksenhjørnet.
- **Tegningerne er pigernes eneste kopi** (IndexedDB `tegnevaerk`, indstillinger i `tv_indstillinger_v1`): ændres
  formatet, så hæv `FORMAT` i `gem.js`, skriv en migrering i `MIGRERINGER` og en test i `test/test-gem.js`.
- **Synligt versionsnummer:** `version.js` og `VERSION` i `sw.js` hæves ved HVER udgivelse (samme værdi), derefter
  `node test/test-sw.js --opdater`. Testen er rød, hvis en app-fil er ændret uden at VERSION er hævet.
  Commits undervejs på en gren bruger forudgaver `vX.Y.Z-udv.1`, `-udv.2` …; det sidste commit, der rører en app-fil,
  sætter `vX.Y.Z`. En `-udv`-udgave må aldrig være spidsen ved en fletning.
- **Motiverne er vores egne SVG'er** efter `docs/MOTIV-FORMAT.md`. Ingen kendte figurer, ingen tekst. `motiver.js`
  skrives kun af `node vaerktoej/lav-motivliste.js` (som også tjekker filerne).
- **Plakaterne** i `G:\Mit drev\Tegning` (fase 2) må ikke i repoet, før Jimmy har valgt offentlig/privat (`plakater/`
  er i `.gitignore`). Bliver appen offentlig: aldrig Warhammer 40K (nr. 14), bilmærker (08, 27, 35) og tegneseriefigurer (36).
- Ingen nye afhængigheder uden Jimmys ja. Ren HTML/CSS/JS uden build. Intet forlader iPad'en (ingen analyse, ingen upload).
- **Udgivelse (Jimmy 26-11-2026):** offentlig på GitHub Pages som `jimmyfabe/Tegnevaerkstedet` fra `master`.
  Navnet er «Tegneværkstedet», og app-ikonet er logo 1 «Regnbuen» (`ikoner/ikon.svg`; PNG'erne laves af `vaerktoej/lav-ikoner.js`).
  Claude pusher selv efter grøn review + test (Jimmy 27-11-2026): `git push origin master`, aldrig andre grene, aldrig `--all`/`--force`.
  Afviser filteret pushet, så giv Jimmy kommandoen.
  Alt i repoet kan læses af alle.

## Filer
`index.html` (skal + CSP) · `app.js`/`app.css` (skærmene) · `gem.js` (lagring, rene funktioner testes i Node) ·
`motiver.js` (genereret) · `motiver/farvelaeg/<tema>/*.svg`, `motiver/trin/*.svg` · `sw.js` + `version.js` (offline +
version) · `vaerktoej/kontaktark.html` (alle motiver på ét ark; `?tema=dino`, `?farve=1`, `?trin=1`).

## Kommandoer (Git Bash, fra projektmappen)
```
node test/alle.js                         # alle enhedstests + motivtjek (kører også før hvert commit)
node vaerktoej/lav-motivliste.js          # tjek motiverne og skriv motiver.js
node test/test-sw.js --opdater            # efter at VERSION er hævet
node test/test-lektion-geometri.js --opdater   # fingeraftryk for NYE lektioner (en udgivet lektions streger må ikke ændres)
py -m http.server 8090 --bind 127.0.0.1   # lokalt → http://localhost:8090/ (aldrig file://)
NODE_PATH=C:/Users/Jimmy/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules \
  bash ~/.claude/tung-koersel.sh "tegnevaerk: e2e" node test/test-e2e.js http://localhost:8090 test-resultater
  # … test-resultater roeg-ipad c3   → kun de nævnte tjek: roeg-ipad, roeg-telefon, laer-ipad, laer-telefon, laer-moerk, laer-langs, laer-bevaegelse, laer-dobbelttryk, c1, c3, c5, ui1–ui4, farvelaeg-lav, tema-raekker, gave-moerk (uden navne: alle)
# Røgtest som Pages (understi): git archive <gren> | tar -x -C <kladde>/pages/Tegnevaerkstedet; py -m http.server 8092 --bind 127.0.0.1 --directory <kladde>/pages; … test-e2e.js http://localhost:8092/Tegnevaerkstedet <kladde>/e2e roeg-ipad roeg-telefon c3
bash ~/.claude/tung-koersel.sh "tegnevaerk: ikoner" node vaerktoej/lav-ikoner.js   # ikoner/ikon.svg → PNG 180/192/512 (NODE_PATH som e2e)
```
Testhjælpere: `test/falsk-idb.js` (falsk IndexedDB: hænger, tabt/lukket forbindelse, genåbn fejler, transaktion
hænger) og `test/test-opstart.js` (app.js i en `vm` med falsk DOM; `falskTegn` udskifter tegnemotoren med stubbe, så
`tilTegning` kan åbne farvelæg-skærmen uden SVG og canvas). Mangler den
falske DOM noget, så udvid `lavElement`.
Skærmbillede af kontaktarket: Edge headless (`msedge.exe --headless=new --screenshot=… --virtual-time-budget=4000`) gennem
`tung-koersel.sh` — højst én browser ad gangen på pc'en.

## Faldgruber
- iOS kan ikke åbne lokale `.html`-filer; test på iPad kræver en adresse (Pages eller privat server).
- Tryk og hældning fra Apple Pencil i en hjemmeskærms-app er ikke målt endnu: voksenhjørnet → «Prøv blyanten».
- Tjek porten, før serveren startes (PowerShell `Get-NetTCPConnection -State Listen -LocalPort <port>`): Pythons
  http.server kan dele en port på Windows, så en anden agents server kan svare i stedet.
- Windows runder `setTimeout` op til ca. 16 ms. En test med en fast ventetid på 30 ms fejlede 12 af 15 gange (26-11). Vent derfor på svaret (et løfte eller en hændelse), ikke på et fast antal ms.
- Spanden fylder ved løft eller senest 150 ms efter berøringen (`ANDEN_FINGER_MS`, håndfladeafvisning); blyant og mus
  fylder straks. En test af spanden med fingeren skal styre `setTimeout` (se `gaa()` i `test/test-tegn.js`).
