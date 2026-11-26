# Motivformat — kontrakten mellem tegningerne og appen

Alle tegninger er vores egne, håndskrevne SVG-filer. Ingen tekst, ingen billeder, ingen kopier af kendte figurer
(Disney, Pokémon, Peppa, bilmærker, Warhammer …). `node vaerktoej/lav-motivliste.js` tjekker hver fil og skriver
`motiver.js`; en fil, der bryder reglerne nedenfor, stopper værktøjet med en fejl.

## Fælles for alle filer
- Rod: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 800" data-navn="T-rex" data-niveau="1">`
  - `data-navn`: dansk navn (vises kun for voksne; børnene ser billedet).
  - `data-niveau`: 1, 2 eller 3 (se nedenfor).
- Tilladte elementer: `svg g path circle ellipse rect polygon polyline line`. Tilladte attributter: `id class d cx cy r rx ry
  x y width height points x1 y1 x2 y2 transform data-navn data-niveau xmlns viewBox`.
- **Forbudt:** `style`, `fill`, `stroke` og andre farve-/stregattributter (appen bestemmer udseendet), `<text>`, `<image>`,
  `<use>`, `<script>`, `<foreignObject>`, `href`, `on…`-attributter, kommentarer med navne.
- Højst 40 KB pr. fil. Koordinater med højst 1 decimal.
- Filnavn = id: små bogstaver a–z, tal og bindestreg, fx `t-rex.svg`, `enhjorning-regnbue.svg` (æ→ae, ø→oe, å→aa).
- Hele motivet inden for 30–970 × 30–770 (lidt luft til kanten).

## Farvelægning: `motiver/farvelaeg/<tema>/<id>.svg`
Temaer: `dino` (jungle og dinosaurer), `enhjorning` (prinsesse og enhjørning), `dyr` (dyr og natur), `hav` (havet),
`jul` (jul og vinter).

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 800" data-navn="T-rex" data-niveau="1">
  <g id="felter">
    <rect id="himmel" x="0" y="0" width="1000" height="800"/>   <!-- valgfri baggrund som første felt -->
    <path id="krop" d="M …Z"/>
    <ellipse id="oeje" cx="…" cy="…" rx="…" ry="…"/>
  </g>
  <g id="streger"><path d="M …"/></g>   <!-- valgfri: linjer, der ikke er felter (smil, skæl, græsstrå) -->
  <g id="sort"><circle cx="…" cy="…" r="9"/></g>  <!-- valgfri: små sorte flader (pupiller, næsebor) -->
</svg>
```

- **`felter`**: hvert barn er én LUKKET flade med et unikt `id` (a–z, 0–9, bindestreg). Appen tegner felterne to gange:
  nederst som farvefladerne (hvide fra start, fyldes ved tryk) og øverst som sorte omrids. Penslens streger ligger
  imellem, så de aldrig dækker omridsene.
- **Malerrækkefølge:** bagest først. Et felt ovenpå et andet (øje på hoved) står senere i filen. Et tryk fylder det
  øverste felt under fingeren. Lav derfor hellere «hoved» som én flade og «øje» ovenpå end at skære huller.
- `streger`: åbne linjer (appen giver dem sort streg uden fyld). `sort`: små lukkede flader, der fyldes sorte.
- Omrids tegnes af appen med ca. 6 enheder (niveau 3: ca. 4). Tegn derfor ikke detaljer under ca. 12 enheder.

### Niveauer (det er her, de udvikler sig)
| Niveau | Felter | Mindste felt | Til |
|---|---|---|---|
| 1 | 6–15 | ca. 60 × 60 | store, runde former; en lille finger rammer altid |
| 2 | 15–35 | ca. 35 × 35 | flere detaljer, baggrund med himmel/jord |
| 3 | 35–90 | ca. 18 × 18 | mønstre, skæl, blomsterranker — kræver pen eller præcis finger |

### Stil
- Søde, venlige figurer med store hoveder og store øjne (øjet hvidt som felt, pupillen i `sort`).
- Eksempler: `motiver/farvelaeg/dino/t-rex.svg` (niveau 1) og `motiver/trin/kat.svg`.
- Tydelige, bløde former (kurver frem for takker), ingen skræmmende tænder eller blod.
- En lille scene giver mere at farve: jord, himmel, sol, buske, sten — især på niveau 2–3.
- Symmetri og mønstre (striber, prikker, skæl) som egne felter på niveau 2–3.

## Trin for trin: `motiver/trin/<id>.svg`
Til «tegn på papir» og «tegn her». Hvert trin er en gruppe streger, der tegnes oven på de forrige.

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 800" data-navn="Kat" data-niveau="1">
  <g class="trin"><circle cx="500" cy="300" r="140"/></g>            <!-- 1: hovedet -->
  <g class="trin"><path d="M 400 200 L 380 90 L 460 170"/></g>        <!-- 2: ørerne -->
  …
</svg>
```

- 4–10 trin. Niveau 1: 4–6 trin af store, enkle former (cirkel, oval, trekant, bue). Niveau 2–3: flere og mindre trin.
- Hvert trin er det, et barn kan tegne med ÉN tanke: «en stor cirkel», «to trekanter», «et smil».
- Kun linjer (appen tegner dem uden fyld): det sidste trin må være små sorte flader i en `<g class="trin sort">`.
- Første trin er den største form; detaljer (øjne, mønster) til sidst.
- Appen viser tidligere trin grå, det nye trin i en kraftig farve, og en grøn prik, hvor det nye trin starter
  (første punkt i første figur i gruppen).

## motiver.js (skrevet af værktøjet, rettes ikke i hånden)
`self.MOTIVER = { farvelaeg: [{ id, tema, navn, niveau, fil, felter }], trin: [{ id, navn, niveau, fil, trin }] }`
