# Fase 12 - de app als echte telefoon-app (samenvatting voor Youri)

Datum: 18 december 2026. Alles lokaal, op branch `claude/fase12-pwa`. Niets gepusht, niets online gezet,
geen echte klantgegevens, geen database aangeraakt.

## Wat is er veranderd
1. **Nieuw app-icoon.** Fjordblauw met het witte Fit Met Zorge-logo (was goud op wit). Werkt ook als rond
   icoon op Android. Ook een klein icoontje voor het browsertabblad.
2. **Lang indrukken op het icoon** geeft snelkoppelingen: Vandaag, Training, Voeding.
3. **Offline starten werkt.** Opent een lid de app vanaf het beginscherm zonder internet, dan krijgt hij een
   nette pagina "Je bent offline" in jouw huisstijl, in plaats van een foutmelding van de browser.
4. **Offline-balk in de app.** Valt het internet weg, dan staat bovenaan: "Je bent offline. Wat je invult
   blijft staan; opslaan lukt weer zodra je verbinding hebt." Komt het terug: "Je bent weer online."
   In het Nederlands, Engels en Duits. Ook in jouw eigenaar-menu.
5. **Niets meer kwijt.** Typt een lid zijn stappen of gewicht/maten en lukt opslaan niet, dan blijft wat hij
   typte staan. Hij tikt gewoon nog een keer op Opslaan.
6. **Past op elke telefoon.** De tegels op Vandaag staken rechts buiten het scherm; nu niet meer. Ook de pagina
   Cijfers in jouw menu schoof niet meer zijwaarts.
7. **Makkelijker tikken.** Alle knoppen zijn minstens 44 pixels (een vingertop): waterglazen, tabjes,
   Youri AI-suggesties, schakelaars, en de knoppen in Geld en Abonnementen op je telefoon.
8. **Beter te zien met toetsenbord.** Een duidelijke oranje-met-donkere rand om de knop waar je bent.
9. **Sneller openen.** De app downloadt bij opnieuw openen nog maar ~354 KB in plaats van ~1745 KB.
10. **Nette naam in het tabblad**: "Vandaag · Fit Met Zorge" (was "Lokale coachkandidaat").
11. **Pushberichten naar de telefoon: alleen voorbereid.** Er wordt niets echt verstuurd. Het ontwerp staat
    klaar: een melding zegt alleen "Je hebt een nieuwe melding", nooit wat erin staat; niet tussen 22:00 en
    07:00; maximaal 3 per dag.

## Schermafbeeldingen (telefoonbreedte, map `docs/screens/fase12/`)
- `01-vandaag-tegels-passen.png` - tegels passen nu op het scherm
- `02-herstel-glazen-44px.png` - grotere waterglazen
- `03-offline-balk.png` - de offline-balk
- `04-meting-offline-blijft-staan.png` - gewicht blijft staan als opslaan offline mislukt
- `05-weer-online.png` - melding "weer online"
- `06-profiel-schakelaars.png` - grotere schakelaar
- `07-duits-offline.png` - zelfde in het Duits
- `08-focusring.png` - de nieuwe focusrand
- `09-offlinepagina.png` - de pagina als je offline start
- `10-eigenaar-cijfers-geen-zijscroll.png`, `11-eigenaar-geld-knoppen-44px.png`, `12-eigenaar-agenda-week.png` - jouw menu op de telefoon
- `13-app-icoon.png` - het nieuwe icoon

Let op: deze foto's komen uit een testversie zonder database (alleen nep-gegevens). Daardoor zie je bij
voeding "(Test)"-namen en ontbreken meldingen/Youri AI-gegevens. In je echte lokale app zie je die wel.

## Keuzes die jij nog moet bevestigen
1. **Het nieuwe icoon** (fjordblauw, wit logo). Goed zo?
2. **Offline wordt niets vanzelf verstuurd.** Wat een lid invult blijft staan; hij slaat zelf opnieuw op.
   (Automatisch later versturen kan, maar is lastiger veilig te maken.)
3. **Je eigenaar-menu blijft alleen Nederlands.** De leden-app is NL/EN/DE.
4. **Pushberichten zonder inhoud**: alleen "Je hebt een nieuwe melding". Details pas in de app.
5. **Snelkoppelingen** op het icoon: Vandaag, Training, Voeding. Andere drie liever?
6. **De offline-tekst** zoals hierboven bij punt 4.
7. **Naam onder het icoon op Android**: "FitMetZorge" (aan elkaar, want "Fit Met Zorge" is te lang voor
   sommige telefoons). Op iPhone staat er "Fit Met Zorge".

## Wat (nog) niet gedaan is
- Echte pushberichten naar telefoons (daar is een aparte dienst en jouw ja voor nodig).
- Eigenaar-menu in het Engels/Duits.
- De oefeninganimaties (andere branch, komt later samen).
- Een test in de echte lokale app met database: die heb ik niet gestart (daarvoor is het wachtwoord in je
  privémap nodig, daar mag ik niet aan komen). Graag even zelf kijken met `start-lokaal.ps1`.
- De dagknoppen in de agenda-week zijn smaller dan 44 pixels (wel 64 hoog), anders past de week niet.

## Testen
Alle automatische tests slagen: **3512 van 3512** (`node --test`), waarvan 33 nieuw voor deze fase.
Ook 24 Python-tests rond de offlinepagina en releasepakketten slagen.

Meer technische details: `docs/FASE12_RELEASE_NOTES.md` (lijst met problemen, hoe terugdraaien).
