# Drone- og FPV-videoer

Klippene til FPV-seksjonen ligger her og listes i `videos.json`. Siden leser
listen selv. Du trenger ikke endre HTML eller JS.

## Enklest: ett script

```
python3 tools/add_video.py ~/Videos/DJI_0042.MP4 "Solnedgang over Nesodden" --place Nesodden --date 2026-11
git add v2/video && git commit -m "Nytt dronklipp" && git push
```

Scriptet lager `.mp4`, `.webm` og `.jpg` (poster) i denne mappa, regner ut
bildeformatet (også stående video) og legger klippet øverst i `videos.json`.
Nyeste står først. Krever `ffmpeg`. Nyttige valg: `--max-sec 20` (kort ned),
`--start 5` (start senere), `--height 1080` (høyere oppløsning), `--tag DJI`.

## For hånd

Legg `navn.mp4` (helst også `navn.webm` og `navn.jpg`) her og skriv en linje i
`videos.json`:

```json
{ "file": "navn.mp4", "title": "Tittel", "place": "Sted", "date": "2026-11", "ar": 1.7778 }
```

`ar` = bredde delt på høyde (16:9 = 1.7778, 9:16 = 0.5625). Valgfritt:
`tag` (liten tekst på bildet), `webm: false` / `poster: false` hvis du ikke har dem.
Rekkefølgen i listen er rekkefølgen på siden. Er listen tom, vises de to
ventende skjermene.

## Størrelse

Vercel tåler det, men siden skal være rask på telefon. Hold hvert klipp på
10–20 sekunder og under ca. 8 MB (720p, uten lyd; scriptet gjør dette).
Hele repoet bør helst holde seg under noen hundre MB. Lengre eller tyngre
filmer: legg dem på YouTube (kanalen er allerede lenket i seksjonen) og
bruk et kort utdrag her.

Klippene spilles av stille, i loop, bare når de er på skjermen, og lastes
først når FPV-seksjonen nærmer seg. Trykk på et klipp åpner det med lyd.

## Google Drive i stedet for filer i repoet

Har du klippet på Drive? Del filen som «Alle med lenken» (kan se), ta ID-en
ut av lenken (`drive.google.com/file/d/<ID>/view`) og skriv:

```json
{ "drive": "<ID>", "title": "Tittel", "place": "Sted", "ar": 1.7778, "poster": "navn.jpg" }
```

`poster` er valgfritt (et bilde i denne mappa). Klippet vises som en rute med
Spill-knapp og åpnes i Drives egen spiller på siden. Begrensninger: det
spilles ikke av selv, går ikke i loop og viser Drives kontroller. Det kan også
være tregt å starte, og Drive kan stoppe avspilling hvis filen får mye trafikk.
Egne filer i repoet (over) er best for korte klipp som skal spille i loop.
