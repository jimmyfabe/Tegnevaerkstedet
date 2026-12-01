# STATUS — Tegneværkstedet (arbejdsnavn)

## 01-12-2026 kl. 11:39 — v0.3.0 gennemgået og klar til udgivelse
- **Code-review** af `29ea932..f91a2d2`: 0 HØJ, 0 MELLEM og 3 LAV. Alle 3 er rettet i `ed5b8d2`:
  - L-a: uret dækker også kroppen;
  - L-b: fire temaer på én række fra 1000 px (en 10,2"/9,7"-iPad gav 3+1);
  - L-c: fejlboblen trækker safe-area fra.
- **UI-review** (WebKit, lyst og mørkt tema, 640×360 → 1180×820): 0 HØJ og 1 MELLEM. MELLEM-fundet var, at gaven var usynlig i mørkt tema (1,27:1). Det er rettet i `f6cdfaf` med `--gave`. De 6 LAV venter (se nedenfor).
- Nye e2e-tests, der var røde mod den gamle kode: `tema-raekker` og `gave-moerk`. Unit-tests 14/14. Den fulde e2e er grøn: 18/18 (kl. 11:38, `scratchpad/e2e-fuld-0112`).
- De to små UI-rettelser er lavet i hovedsessionen, fordi ugekvoten var over 80 %. Det står i commit-beskederne.
- **LAV til næste version:**
  - fokus og valgt farve ligner hinanden i lyst tema;
  - ✓ står 8 px fra Viskelæder på telefon på langs;
  - der er tom himmel under Temaer på iPad;
  - Enhjørninger på højkant kræver rulning;
  - alle farver hedder «Farve» (aria-label);
  - e2e-billeder tages, før billederne er hentet.
- **Ikke afprøvet:** de sikre kanter på en rigtig iPhone og en rigtig iPad.
- Udgives ved at spole master frem (`fetch . tegn-med-mig-1:master`) og køre `git push origin master` (se Næste i afsnittet herunder).

## 01-12-2026 kl. 11:05 — Natreviewets fund er rettet (Jimmy: «du retter og fletter bare det hele»)
- 9 commits `bcbdd8d`…`f91a2d2`:
  - HØJ: farvelæg ved lav skærm på langs (værktøjer i 2 kolonner, farver i 3).
  - M-1: aftrykket dækker NOEGLE_RE, fraNoegle og lavFyld.
  - 2 × MELLEM-UI: fliserne bruger `auto-fit` på 260–300 px og 4 kolonner på lav skærm.
  - L-1–L-6: blandt andet fetch-timeout og den fælles `spaerKnap`.
  - Tomt galleri og knapskygge i mørkt tema (`--knap-skygge`).
- Hver rettelse har en test, der var rød mod den gamle kode.
- Test: unit 14/14 (kørt igen af hovedsessionen), e2e 16/16 med de nye `farvelaeg-lav` og `laer-dobbelttryk`. Versionen er v0.3.0, og formatet er uændret.
- Sprunget over: tavlens placering på mobil, ✓'s tre størrelser, T-rex-motivet og den skæve bjælke.
- Usikkert:
  - `safe center` kræver Safari 17.6+ (fallback er `center`);
  - de sikre kanter er ikke prøvet på en rigtig iPhone;
  - en 10,2" iPad viser 3+1 fliser.
- **Næste:**
  1. code-reviewer på `29ea932..f91a2d2`, derefter ui-reviewer (844×390, mørkt tema, iPad) — én ad gangen, fordi ugekvoten er på 83 %;
  2. ret fundene;
  3. spol master frem uden merge-commit (`git fetch . tegn-med-mig-1:master`; master er forfader, og hovedmappen står på v0212 med en anden sessions ucommittede fil, som ikke må røres);
  4. `git push origin master` efter projektets regel.
  5. Tilføj `farvelaeg-lav` og `laer-dobbelttryk` til tjeklisten i CLAUDE.md.

## 01-12-2026 kl. 02:23 — Review af v0.3.0 (`9580656`): code-reviewer + ui-reviewer (natkørsel, kun fund, intet rettet)
**Dom:** ikke klar til udgivelse. Der er 1 høj fejl (UI) og 1 mellem fejl (kode), som skal rettes først. Formatet for de gemte data er uændret. `node test/alle.js` er 14/14 grønne, og `test-sw` siger v0.3.0 med 44 filer. Ordlisten for privatliv gav 0 træf.
- **HØJ (UI, bekræftet på billedet):** farvelæg ved 844×390 (telefon på langs). Værktøjssøjlen skal bruge 576 px, men har kun 370 px, så Tynd, Mellem, Tyk og Færdig ✓ ligger under kanten. Farvesøjlen (`align-content: center` + `overflow: auto`) skærer den øverste og nederste række af. Det sker i `app.css:427-448`. Ret med en `@media (max-height: 520px) and (orientation: landscape)` for `.farvelaeg` (værktøjer i 2 kolonner eller i 52 px, plus `align-content: safe center`).
- **MELLEM (kode, målt med en mutant):** fingeraftrykket i `test/test-lektion-geometri.js:45-52` dækker ikke `lavFyld`/`farv` (`'p' + o.min`, `laer.js:177`), `fraNoegle` og `NOEGLE_RE`. Mutanten `o.min + 1` gav grønne tests. Læg dem ind og skriv aftrykket én gang, FØR v0.3.0 går live. Bagefter er det dyrt.
- **MELLEM (UI):** Temaer og Tegninger på iPad står som 4 små fliser til venstre (`auto-fill minmax(210px)` i `app.css:363-368`; brug `auto-fit` med 260–300 px og centrér). Ved 844×390 står den 4. flise halvt under kanten (brug 4 kolonner på lav skærm).
- **LAV (kode):**
  - L-1: G3 er overflødig ved siden af M1-nødfladen.
  - L-2: `fetch` uden timeout i `tegn.js:62`.
  - L-3: en billedfejl meldes to gange, og den uklare besked vinder (`app.js:720`).
  - L-4: et dobbelttryk på Næste i sidste trin kan ramme Farvs ✓.
  - L-5: værnene `skiftNr`/`antalNr` er utestede.
  - L-6: `e.error` er undefined i `laer.js:423`.
- **LAV (UI):**
  - mobilens tavle svæver med ca. 150 px luft;
  - bjælken er skæv, når ⚠ er skjult;
  - knapperne ser flade ud i mørkt tema;
  - et tomt galleri ruller 43 px ved 844×390;
  - ✓ har tre størrelser;
  - T-rex-motivet hænger dårligt sammen.
- **Set og i orden:**
  - ingen knap under 52 px og ingen vandret rulning;
  - ⚠ kom aldrig ved start;
  - fokusringen er tydelig;
  - mærket v0.3.0 står på forsiden og dækker intet;
  - 0 konsolfejl (kørt med bypassCSP).
- **Ikke set:** «Tegn på papir», animationerne (kørt med reduceret bevægelse), 360 px, iPad på højkant og en rigtig enhed.
- Billederne ligger i kladdemappen `ui-v030/`. Kodereviewets mutanter ligger i `cr-tmm-q7k2/`.
- **Næste (når Jimmy er der):** ret HØJ og M-1 (og helst de to MELLEM-UI-fund), lav et kort review af rettelsen, flet derefter ind i master og push. Intet går live før hans ja.

## 30-11-2026 kl. 01:23 — Review af stadie 1: ui-reviewer + code-reviewer (kun fund, intet rettet)
**Dom:** klar til, at Jimmy ser den på en iPad på langs. Må **ikke** flettes eller udgives, før M1, M4, U1–U3 og helst M3 er klaret. Ingen høje fund. 7 mellem og 21 lave. `node test/alle.js` er 13/13 grønne.

**Mellem, kode** (M1 og U3 er efterprøvet i koden af hovedsessionen):
- **M1** `app.js:583` (visFarv) og `:667` (visVis): `Laer.lavFyld` kører, før skærmen har en Hjem-knap. Kaster den (canvas-hukommelsen er brugt op på iPad), står barnet med en tom skærm og ⚠. Det er samme fejl som G3 på `v0212`.
- **M2** `laer.js:177,183-186`: nøglerne til de gemte farver er bundet til lektionens geometri. Ændres en udgivet lektion, lander farverne i forkerte felter. Mangler en fingeraftryk-test.
- **M3** e2e kører altid med `reducedMotion`. Derfor testes «stregen tegner sig selv» og filmen aldrig. `test-opstart` indlæser ikke laer.js/lektioner.js, så fejlvejene (fejlet gem, genoptagelse) er utestede.
- **M4** spidsen er `-udv.3` og mangler `v0212`. Før fletning: rebase på v0212 (konflikter i visForsiden/visFarvelaeg), hæv til v0.3.0 og kør `test-sw --opdater`.

**Mellem, UI** (skærmbilleder i kladdemappen `review-ui/billeder/`):
- **U1** Lektionsvalg på telefon på langs (844×390): kortene skubbes op under topbaren og kan ikke rulles frem. Årsag: `align-items:center` + `overflow:auto` i `.lektioner-holder` (`app.css:260`). Rettelse: `safe center`. Det rammer også iPad, når der kommer flere lektioner.
- **U2** Lektion og Farv på telefon på langs: ✓ og Færdig er skåret af, og paletten dækker «Sig det igen». Der er ingen media query for lav højde.
- **U3** Papir-kortet: den generelle `.papir` (`app.css:434`) overskriver `.valgkort` (`:282`), så hjørnerne bliver firkantede og skyggen en anden. Rettelse: omdøb klassen i `app.js:481`.

**Lave** (kort):
- Kode:
  - korkvæggen læser før gemmet lander (som LAV 7);
  - tre nye canvas pr. miniature;
  - farvernes rækkefølge i overlap;
  - slugte fejl (`decode`, `billede()` uden onerror, `sig()` uden onerror);
  - tal-parseren i `lav-lektioner.js` godtager `L. 30`;
  - `--tjek` ser ikke forældede PNG'er;
  - «Næste» uden dobbelttryk-spærre;
  - tekst i boble og logo på børneskærme (Jimmys valg);
  - `slags:'trin'` betyder nu lektion (skriv det i gem.js);
  - gavetælleren (bevidst).
- UI:
  - startprikken er 11 px og stregen 4 px på mobil;
  - guiden ligger under barnets blæk;
  - ✓ hopper 12 px mellem trin;
  - korkvæggens miniaturer er små;
  - mørkt tema gør knapperne flade;
  - versionsmærket dækker døren på mobil;
  - iPad på højkant har en tom flade;
  - niveauprikken har lærerens farve;
  - Hjem er 56 px i Mine tegninger;
  - små grafikfejl (regnbue i skyer, lyserød lava, beige pupil-skive, guidestumper i kronen);
  - fokusringen er tynd.

**Ikke set:** rigtig iPad/Safari (touch, Pencil, tale, et barns skæve streger), Vulkan-lektionen, mange tegninger i galleriet og mørkt tema i andre størrelser.

## 29-11-2026 kl. 21:04 — Stadie 1 af «Tegn med mig» på gren `tegn-med-mig-1` (v0.3.0-udv.3, intet live, gennemgået 30-11, se ovenfor)
Grenen er lavet fra `master` (v0.2.11). Den har ikke `v0212`-rettelserne og heller ikke STATUS-afsnittet fra 28-11, som kun ligger på `v0212`.

Børnene lærer at tegne trin for trin efter en model, i stedet for at farvelægge:
- **Forside:** læreren (dino eller enhjørning) med taleboble, en stor dør «Tegn med mig», Farvelæg og en opslagstavle af kork med de 3 nyeste tegninger og et tal.
- **Lektioner:** 4 lektioner, 2 pr. lærer, med lærerens egne øverst. Under hver tegning står prikker for sværhedsgraden.
- **Papir eller iPad:** to store kort. Valget gælder lektionen.
- **Trin for trin:** stregen tegner sig selv med en grøn startprik, og læreren siger replikken. Der er knapper til «se stregen igen» (øje), Fortryd (kun på iPad) og ✓. Prikker øverst viser trinnene.
- **Farv:** barnet farver sin egen tegning med spanden: 10 farver og Fortryd.
- **Vis frem:** tegningen står i en træramme, og filmen viser den blive tegnet. Derfra er der en knap til Mine tegninger.
- **Mine tegninger:** en opslagstavle af kork. Ufærdige lektioner har et mærke og fortsætter, hvor de slap.
- Farvelæg (det gamle spor) er uændret.

Lektionstegninger gemmes som `slags: 'trin'` i det eksisterende format: **ingen FORMAT-ændring og ingen migrering**.

**Se det lokalt (PowerShell, i projektmappen):**
```
git worktree add ..\tegn-med-mig-1 tegn-med-mig-1 ; py -m http.server 8094 --bind 127.0.0.1 --directory ..\tegn-med-mig-1
```
Åbn derefter http://localhost:8094.

**Tjek:**
- `node test/alle.js`: 13/13 grønne.
- e2e gennem låsen: 12/12 grønne, med de nye `laer-ipad` (1180×820), `laer-telefon` (390×844) og `laer-moerk` (mørkt tema, papir-sporet). Hver af dem tegner hele den lille dino med musen, farver, viser frem, finder tegningen i galleriet efter genindlæsning og tjekker:
  - at intet ruller;
  - at alle knapper er mindst 52 px;
  - at der ingen CSP-fejl er.
- Skærmbilleder: `kladde/ny-retning/stadie1/` (gitignoreret).
- **Ikke afprøvet på en rigtig iPad eller iPhone.** Der er hverken kørt ui-reviewer eller code-reviewer endnu.

**Virker ikke / usikkert:**
- Ingen Røst-stemme endnu. Læreren taler med iPad'ens indbyggede stemme (`speechSynthesis`), og kvaliteten er ukendt.
- Første gang appen åbnes, kan billederne komme ca. 2 s for sent, mens service workeren henter alle filer. Fra anden gang kommer de fra cachen.
- En ufærdig lektion fortsætter med de gemte streger, men starter forfra på trin 1.
- Gavetælleren tæller nu også lektionstegninger.
- Lærerbillederne fylder ca. 300 KB hver.
- Lærerne hedder midlertidigt «Dinoen» og «Enhjørningen».

**Afventer Jimmy (29-11)** — de 5 valg fra «Til far» (28-11). Jeg har valgt og bygget efter min anbefaling; alternativet står efter «ellers»:
1. **Retningen «Tegn med mig»:** ja, bygget som stadie 1. Ellers: bliv ved farvelægning og ryd kun op i v0.2.12.
2. **v0.2.11 bliver live:** intet er pushet eller flettet. Ellers: udgiv stadie 1 nu, uden test på en rigtig iPad.
3. **Plakaterne som privat pakke:** de kommer aldrig i repoet, og lektionerne er tegnet med kode. Ellers: plakaterne i appen, men kun hvis repoet ikke længere er offentligt.
4. **Maskotterne som lærere:** ja, læreren følger temaet, og pigerne kan skifte lærer på forsiden. De skal selv give dem navne. Ellers: én fælles lærer.
5. **To FLUX-nætter:** først efter dit ja til stadie 1, til flere lærerudtryk og lektionsmodeller. Stadie 1 bruger kun de FLUX-maskotter, der findes, og 4 lektioner, der er tegnet med kode. Ellers: kør nætterne nu, før retningen er afprøvet.

## 28-11-2026 kl. 05:35 — Gennemgang + smagsprøve «Tegn med mig» (intet nyt live)
Jimmy 27-11: «det ligner lort … skulle ikke bare være en farvelægningsbog». Gennemgangen (5 rapporter) og den nye retning ligger lokalt i `kladde/ny-retning/` (gitignoreret; `gennemgang/5-koncept.md` er planen, `smagsproeve/` er kilden til siden).
- **Smagsprøve 1** (privat side): https://claude.ai/artifact/BcW4uhzq5oJtNpf9WdNdZX — FLUX-maskotter (dino/enhjørning) som lærere, 7-trins dino-lektion med strøg der tegner sig selv, papir- eller iPad-spor, barnet farver sin egen tegning, film af tegningen, Min væg, kalejdoskop og «Til far».
- Tjek: skærmbilleder i Edge 1180×820 og 390 (iframe), mørkt tema, film-fade målt i browserpanelet. **Ikke afprøvet på iPad, ingen ui-/code-review** (kvoten: uge 96 %).
- v0.2.11 står stadig live. Gren `v0212` har 2 commits + en ucommittet `test/test-opstart.js` (urørt) og venter på dommen.

**Afventer Jimmy (28-11):** 5 valg står i «Til far» på siden: (1) retningen, (2) lad v0.2.11 stå live, (3) plakaterne som privat pakke, (4) maskotterne som lærere (pigerne navngiver dem), (5) to FLUX-nætter. Intet går live før hans ja.

## 27-11-2026 kl. 19:46 — v0.2.11: nyt app-ikon (pushet af Claude, `4bf4200`)
Regnbuen og penslen på fuld himmelblå baggrund, som Tumbi og Lystårnet: motivet er større og centreret (lukker LAV «motivet i ikonet sidder lavt»), inderste bånd er lilla for kontrast mod himlen, og stjerneglimtene er fri af regnbuen.
Tjek: alle 11 enhedstests grønne, røgtest som Pages (`roeg-ipad`, `roeg-telefon`, `c3`) grøn, og PNG 512/180 set med øjnene. Ingen ui-reviewer: ikonet ses kun på hjemmeskærmen, ikke i appen. Ikonet vises først på iPad'en, når det gamle hjemmeskærmsikon er fjernet og tilføjet igen.
Næste lille pakke: v0.2.12 med UI-LAV-listen herunder (værktøjslinjen, mellemrum ved 360 px, lange ord i boblen, fokusring, penselmærket, iPad på højkant) + review-3c-LAV.

## 27-11-2026 kl. 19:36 — v0.2.10 er LIVE på https://jimmyfabe.github.io/Tegnevaerkstedet/
Claude oprettede repoet `jimmyfabe/Tegnevaerkstedet` (Public) i browserpanelet, pushede `master` (db2ba28) og slog Pages til (`master` / `(root)`).
Målt bagefter: `version.js` live = v0.2.10, og alle 12 filer i `sw.js` + 29 motiver/ikoner/manifest svarer 200.
Fremover pusher Claude selv (Jimmy 27-11). Push kun `master`.

## 27-11-2026 kl. 00:35 — v0.2.10 klar (push-trinnene er udført 27-11 kl. 19:36, se ovenfor)

**Afventer Jimmy (27-11):**
- **Frisk historik.** Den gamle CLAUDE.md nævnte pigernes alder i alle tidligere commits (security-auditor M1). Derfor er `master` nu ét commit uden historik. Den fulde historik ligger kun lokalt: på `pages-klar` (samme filer, 72 commits) og på `master-historik` (den gamle master). Push aldrig de to grene, og brug aldrig `git push --all`.
  - Udgivet sådan 27-11. At skifte til den fulde historik nu ville kræve `--force` og gøre alderen offentlig, så lad være.

**Review C (trin C, `eeca10b..pages-klar`):**
- code-reviewer: 0 HØJ, 1 MELLEM. MELLEM: `test-sw` så kun på arbejdsmappen, så en fil, der ikke var i git eller havde forkerte store/små bogstaver, gav grøn test, men 404 på Pages. Rettet i `49387f2`. Den gamle test fandt ingen af 5 ødelagte kopier, den nye melder hver. LAV rettet samme sted: `lav-ikoner` viser årsagen, når den ikke finder Playwright.
- security-auditor: **KLAR til offentlig**. 0 træf på pigernes ord, hverken i historik, filer, commit-beskeder eller binære filer. Ingen nøgler, og CSP er stram. M1 (alder) er rettet med frisk historik. LAV:
  - L1: alle apps under `jimmyfabe.github.io` deler browserlager. Lego henter tesseract fra CDN uden `integrity`, og det kan i værste fald læse tegningerne. Rettes i Lego.
  - L2: Drev-stien til plakaterne står i CLAUDE.md.
  - L3: lokale stier i STATUS og CLAUDE.md.
  - L4: ingen `commit-msg`-hook.
- ui-reviewer (WebKit, understi, offline): 0 HØJ og 0 MELLEM. Ikonerne er skarpe uden sorte hjørner. ⚠ flytter intet ved 360, 375, 390, 820 og 1180 px. e2e er 9/9 under `/Tegnevaerkstedet/`, og appen åbner fra cachen, når serveren er stoppet. LAV til v0.2.11:
  - værktøjslinjen står 27 px til venstre på telefon (`justify-content: flex-start`);
  - for stort mellemrum mellem temakortene ved 360 px (`align-content: center`);
  - lange ord løber ud af boblen (`overflow-wrap: break-word`);
  - fokusringen ser ud som «valgt»;
  - motivet i ikonet sidder lavt;
  - penselmærket fylder på telefon;
  - iPad på højkant bruger landskabsopstillingen.

**Testliste til Jimmy (iPad og iPhone, efter push):**
1. Safari → adressen ovenfor → **Del** → **Føj til hjemmeskærm**. Er ikonet regnbuen, og hvordan står navnet?
2. Åbn fra hjemmeskærmen. Står der v0.2.10 nederst til højre?
3. Farvelæg med finger og Apple Pencil: spand, pensel, viskelæder, tykkelser og ✓.
4. Tegn med to fingre på én gang. Tegner kun den første (`isPrimary`)?
5. Hjem → Mine tegninger: ligger tegningen der, og kan du fortsætte den?
6. Flytilstand, og åbn igen fra hjemmeskærmen: virker den uden net?
7. iPhone på højkant: værktøjer øverst og farver nederst. Kan du nå alt med tommelfingeren?
8. Dukker ⚠ op: tryk på den, og send mig teksten.

## 26-11-2026 kl. 19:17 — v0.2.7: review 3-fundene er rettet på `fase-b`, men **ikke gennemgået**
- Rettet af frontend-dev, `091172c`..`3ea51df`, med én commit og én test pr. punkt. Hver test fejlede mod den gamle kode.
  1. HØJ: `ugemt` prøves igen ved Hjem og når appen kommer frem.
  2. MELLEM: ingen genindlæsning, når der kun gemmes i hukommelsen.
  3. Et tabt løft låser ikke penslen.
  4. AbortError prøves igen.
  5. Falsk IndexedDB: læsekø og `afslut()` kun én gang.
  6. ⚠ står præcis, så længe en tegning mangler sit gem.
  7. Danske tekster til den voksne.
- Hovedsessionen har målt `node test/alle.js` 11/11 og v0.2.7 begge steder, og at `FORMAT`/`MIGRERINGER` er uændrede. Agenten fik e2e 8/8 gennem låsen.
- **Review 3b, kl. 19:40:**
  - security-auditor har GODKENDT med 0 HØJ og 1 MELLEM. M1: `gemUgemt` kunne skrive en forældet kopi oven på et nyere gem.
  - Hovedsessionen har målt M1 med bevis-scriptet og dømt fundet reelt. Det er rettet i `7da33b3` (v0.2.8), og testen fejlede før («streg 11 blev overskrevet»). Den er nu grøn 5/5 og `node test/alle.js` 11/11.
  - De 3 LAV-fund står med indhold i `D:\Claude\Info\tegnevaerkstedet-review3-2026-11-26.md`, afsnit «Review 3b».
- **Review 3c, kl. 23:53:**
  - code-reviewer har fundet 0 HØJ og 0 MELLEM. Mutanttest: 21 af 26 dræbt. De to huller, hvor en tegning kunne gå tabt (G1: vagten i `gemUgemt`; G2: `nyeste()` i Mine tegninger), har nu hver sin test, og hver test fejler mod sin mutant.
  - ui-reviewer i WebKit har fundet én MELLEM: værktøjslinjen hoppede, når ⚠ kom og gik på telefonen (ved 360 px kom der en ekstra række). Rettet i `90c6185` (**v0.2.9**): pladsen til ⚠ er altid sat af på farvelæg. e2e `ui4` var rød før rettelsen og er grøn nu. Fuld e2e 9/9 og `alle.js` 11/11 er grønne.
  - `fase-b` er flettet til `master` (90c6185).
  - LAV-fundene står i `D:\Claude\Info\tegnevaerkstedet-review3-2026-11-26.md`, afsnit «Review 3c»:
    - Tallet på forsiden opdateres ikke efter `gemUgemt`.
    - Fokus lander på `BODY`, når ⚠ forsvinder.
    - ⚠ er sidste stop med tabulatortasten.
    - Boblen ligger midt på skærmen uden for farvelæg.
    - Versionsnummeret har en kontrast på 3,8:1.
    - Når et motiv ikke kan hentes, står barnet på en tom skærm uden Hjem-knap (fejlen fandtes før).
- **Næste:**
  1. ✅ Trin C (27-11 kl. ca. 00:10): `pages-klar` = `859b58a` (**v0.2.10**). Indhold: ikoner 180/192/512 fra en kopi af logo 1, manifest, `apple-touch-icon`, `.nojekyll`, og `test-sw` tjekker ikonerne. Røgtest under `/Tegnevaerkstedet/` 3/3, fuld e2e 9/9, `alle.js` 11/11. Kendt: e2e tjekker ikke, at service workeren installerer; det er målt én gang (36 filer).
  2.–4. ✅ Review, fletning og push-trin: se afsnittet 27-11 øverst.

## 26-11-2026 kl. 14:05 — fase B er reviewet: godkendt, men 1 HØJ og 1 MELLEM skal rettes før fletning

- **Review 3** (workflow, 3 reviewere og 3 Opus-dommere): fase B er godkendt. Node 10/10, og 16/16 mutanter er dræbt.
  - Dommerne holder fast i **HØJ sec-F2**: trykker barnet Hjem efter et fejlet gem, prøves der aldrig igen, så en tegning kan gå tabt.
  - De holder også fast i **MELLEM sec-F1**: når appen kun gemmer i hukommelsen, genindlæser en ny udgave appen, og tegningerne forsvinder.
  - Desuden 12 LAV. Begge de alvorlige fund fandtes før fase B.
  - Fundliste, rækkefølge og bevis-scripts: `D:\Claude\Info\tegnevaerkstedet-review3-2026-11-26.md`.
- **Næste:** rettelserne kommer som v0.2.7 på `fase-b`, med én test og én commit pr. punkt. Derefter genreview med code-reviewer og security-auditor, e2e gennem låsen og `git fetch . fase-b:master`.
  - Rettelserne starter først efter nulstillingen kl. 18:19, fordi 5-timers-vinduet var på 73 % kl. 14:01.
- **Jimmy 26-11 (svar i chatten):** offentlig på GitHub Pages, navnet «Tegneværkstedet» og app-ikonet logo 1 «Regnbuen». Han vil have besked, når appen er klar til at blive afprøvet. Han vil også selv have den på sin iPhone for at øve sig i at tegne, så testlisten skal dække både iPad og iPhone, og trin for trin kommer først i fase C. Det lukker de tre punkter fra 12-11 under «Afventer Jimmy».
- **Jimmy 26-11:** «kør alt færdig … forsæt med alle opgaver og ider». Efter fletningen kommer fase C fra planen 12-11: app-ikoner, flere dino-motiver (4 mod enhjørningens 10), havtemaet, trin for trin og voksenhjørnet.

## 21-11-2026 kl. 12:24 — fase B bygget på `fase-b` (v0.2.6), **ikke gennemgået**
- Grenen `fase-b` står på `7879257` med 13 commits fra `master` (`9fede1c`). Den indeholder R4-1..5, A1, A2, F1, F2 og L1–L4 fra `D:\Claude\Info\tegnevaerkstedet-review2-2026-11-19.md`. Hvert punkt har en test, som agenten så fejle mod den gamle kode. Hovedsessionen har målt `node test/alle.js` grøn (10/10) og v0.2.6 i både version.js og sw.js. Formatet på gemte data er ikke ændret.
- **Mangler før fletning:**
  - ~~e2e~~: grøn 21-11 kl. 13:04, 8 tjek gennem låsen mod `fase-b` v0.2.6 (c1, c3, c5, ui1–3 og røgtestene);
  - det fulde review-workflow (code-reviewer, security-auditor og en dommer), fordi `gem.js` er brugerdata. Det kører først efter ugekvotens nulstilling kl. 19:00 21-11 (kvoten var 96 % kl. 12:20).
- **Agentens forbehold, som reviewet skal se på:**
  - A2: den falske IndexedDB sætter kun skrivninger i kø, ikke læsninger bag en skrivning, der hænger.
  - L3: ventetiden kan blive dobbelt, når lageret hænger.
  - L1: et tabt løft af den finger, der tegner, er ikke dækket, og rettelsen kræver, at iOS sætter `isPrimary`.
  - Særtilfældet i `registrering.catch` gør ingen forskel efter R4-2.
- **Venter stadig på Jimmy og pigerne:** viskelæderets 400 ms og C5's nye localStorage-nøgle.

## 20-11-2026 kl. 13:40 — v0.2.5 flettet til `master` (lokalt, intet push)
- `master` = `rettelser-1911` = `c94004f` (fast-forward). Code-review 4 af `5e9cbad..c94004f` er godkendt med 0 HØJ og 0 MELLEM. Node 10/10, `test-sw` v0.2.5.
- 5 LAV-fund venter til fase B: `D:\Claude\Info\tegnevaerkstedet-review2-2026-11-19.md`, afsnittet «Fra code-review 4». Vigtigst er R4-1 (teksten «ikke gemt» bliver hængende efter et gem, der lykkes) og R4-2 (cookie-beskeden kan erstattes af «Luk appen helt»).
- Fase B starter først, når ugekvoten er under 70 %. Før en udgivelse skal `gem.js` have det fulde review, fordi tegningerne er brugerdata. Appen er ikke afprøvet på en rigtig iPad.
- Afsnittene herunder fra 13-11 er forældede. Den løbende status står i `D:\Claude\STATUS.md`.

## Ændringer efter godkendelse (13-11-2026)
Agenterne løb tør for kvote 13-11 om morgenen. Jimmy: «den der tegne en … begynde at afprøve den». Saga: byg en
**mindste udgave** i hovedchatten med de 24 motiver, der findes. Trin for trin, voksenhjørnet og flere motiver venter.

## Status 13-11-2026 kl. 11:55 — v0.1.0, **ikke gennemgået**
Ingen `ui-reviewer`, `code-reviewer` eller `security-auditor` endnu (venter til kvoten er nulstillet). Kun lokalt git,
intet på GitHub.

**Virker (testet i WebKit, iPad 1180×820 + telefon 390×844, `node test/test-e2e.js`):** første gang vælges dit tema
(dino/enhjørning) → forside (Farvelæg, Mine tegninger med antal, version nederst til højre) → vælg tema → vælg
tegning → farvelæg: spand (tryk fylder et felt), pensel (3 tykkelser, 12 farver + regnbue), viskelæder (tryk nulstiller
et felt, træk visker pensel), fortryd (også Ctrl/Cmd+Z), gemmer selv efter 0,8 s og ved skift/lukning, ✓ færdig →
konfetti → Mine tegninger. Genindlæsning: tegningen er der stadig. Ufærdige tegninger har en blyant og kan tegnes videre.
Niveau 3-tegninger (2 enhjørning) kommer som gave efter hver 3. færdige tegning.

**Mangler:** trin for trin (1 motiv findes, ingen skærm) · voksenhjørnet (lås, «prøv blyanten», vis alle) · havtemaet
(0 motiver) · flere motiver (23 farvelægninger nu, mål ca. 40) · app-ikoner (manifest uden ikoner) · fase 2 (plakaterne).

**Ikke afprøvet:** rigtig iPad og Apple Pencil (tryk, håndflade), offline via service worker, mørkt tema (findes ikke).

### Sådan prøver du den (PowerShell)
```powershell
cd D:\Claude\Tegnevaerkstedet; py -m http.server 8090 --bind 127.0.0.1 --directory D:\Claude\Tegnevaerkstedet
```
Åbn derefter http://localhost:8090/ i Edge eller Chrome på pc'en. (iPad'en kan ikke nå den adresse — se «Afventer Jimmy».)

### Testliste til Jimmy
1. Vælg dino eller enhjørning første gang → forsiden får temaets farve.
2. Farvelæg → et tema → en tegning. Tryk med spanden i felter; skift farve; prøv regnbuen.
3. Pensel i tre tykkelser; stregen skal ligge under de sorte streger.
4. Viskelæder: tryk på et fyldt felt (bliver hvidt); træk hen over en penselstreg.
5. Fortryd flere gange. Gå hjem midt i en tegning, og åbn den igen fra Mine tegninger (blyant-mærket).
6. ✓ → konfetti → tegningen står i Mine tegninger. Genindlæs siden: tallet på forsiden passer.
7. Kan pigerne finde rundt uden at læse? Er knapperne store nok?

## Afventer Jimmy
- (12-11) **Navn:** «Tegneværkstedet» er arbejdsnavnet. Ja, eller et andet?
- (12-11) **Offentlig eller privat?** Offentlig på GitHub Pages som Lystårnet, eller kun privat (hjemmeserver + Tailscale).
  Indtil da: kun lokalt git-repo, intet på GitHub, ingen plakater i repoet.
- (12-11) **Hvordan kommer den på iPad'en?** Følger af valget ovenfor (Pages-link → «Føj til hjemmeskærm», eller privat adresse).

## Plan for fase 1 (12-11-2026, Jimmys ja kl. 19:10)
Oplæg: `D:\Claude\Info\tegneapp-oplaeg-2026-11-12.html`. Stak som Lystårnet: rene statiske filer, ingen build, PWA (offline),
versionerede nøgler med migrering, e2e i WebKit.

1. **Rammen:** eget git-repo, spærre før commit (tests + private ord, også i filnavne), `version.js` + `sw.js` (offline,
   synligt versionsnummer), `gem.js` (tegninger i IndexedDB, indstillinger i `localStorage`, migrering med test).
2. **Motivformat** (`docs/MOTIV-FORMAT.md`): egne SVG-tegninger. Felter, der fyldes ved tryk, og streger ovenpå.
   Trin-motiver = streger i rækkefølge. `vaerktoej/lav-motivliste.js` tjekker filerne og skriver `motiver.js`.
3. **Indhold** (agenter, hver sin mappe): ca. 40 farvelægningstegninger i 5 temaer (dino/jungle, prinsesse/enhjørning,
   dyr, havet, jul) på 3 niveauer + ca. 12 trin-for-trin-motiver.
4. **Appen** (`frontend-dev`): forside (farvelæg størst, trin for trin, mine tegninger, lås til voksenhjørnet, version) →
   vælg tema → vælg tegning → **farvelæg** (spand, pensel med tryk fra Apple Pencil, viskelæder, 3 tykkelser,
   10 store farver + flere, fortryd, gemmer selv, ✓ færdig) · **trin for trin**: papir (trinene stort, frem/tilbage)
   eller «tegn her» oven på en svag hjælpestreg · **mine tegninger** (væggen) · **voksenhjørnet** (hold låsen):
   version, «prøv blyanten» (måler tryk og hældning), vis alle tegninger.
5. **Lyst til at tegne:** niveau 3-tegninger dukker op som gaver efter hver 3. færdige tegning (aldrig efter tid,
   kan ikke tabes). Ingen point, ur eller «forkert».
6. **Test og review:** enhedstests i Node, e2e i WebKit (iPad landskab, iPhone 390×844, desktop) gennem
   `tung-koersel.sh`, derefter `ui-reviewer`, `code-reviewer` og `security-auditor` (børnenes tegninger er brugerdata).

Fase 2 (voksendelen med de 43 plakater) bygges først, når fase 1 er gennemgået.
