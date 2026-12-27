# Dagdoelen: slaapvraag, persoonlijke doelen bij het trainingsschema, stapjes per maand

Akkoord Youri 27-12-2026: "Ja bouw het zo en laat dus ook in je maandelijkse overzicht langzaam stapjes omhoog zetten bijvoorbeeld met meer stappen".

## Ontwerp
- **Ritme** (`doc.ritme` = {bed, up, sleep: goed|matig|slecht, day: zittend|staand|zwaar, at}): twee vragen in de welkom-intake en in het trainingsformulier van de chat (bestaande leden, vooraf ingevuld als het bekend is). Oude apps zonder ritme blijven werken.
- **Doelen** (`doc.goals` = {water, steps, sleep?, bed?, by?, at?}). `member_v1/doelen.js` rekent (server en app delen het bestand); Claude legt alleen uit en verzint geen getallen.
  - Stappen: gemeten gemiddelde (5+ dagen) + 500/1000, anders 6000 zittend / 8000 staand of zwaar / 7000 onbekend; 65+ 1000 lager; plafond 10000, 65+ 8000, hart/zwanger/net bevallen/niet gedeeld 7000 (wie al meer loopt houdt zijn gemiddelde).
  - Water: 30 ml per kg, 1500-3000 ml; bij hartklachten nooit boven 2000 ml. Advies van een arts gaat voor.
  - Slaap: eigen duur binnen 7-9 uur (65+ 7-8); bedtijd hooguit 30 minuten vroeger dan nu.
  - Zelf gekozen doelen (by 'zelf') blijven staan.
- **Bij het schema**: een nieuw trainingsvoorstel krijgt `data.doelen`; "Ja, gebruiken" zet schema en doelen samen aan. PT-klant: pas na Youri's goedkeuring; in het klantdossier ziet Youri het advies en kan hij de doelen zelf zetten (`owner_coach_goals_save`).
- **Slecht slapen**: Youri AI begint het schema rustiger; bij langer dan 3 weken slecht slapen verwijzen naar de huisarts.
- **Tonen**: Training (blok dagdoelen), Vandaag (slaaptegel met doel), Herstel (blok om zelf aan te passen).
- **Maandterugblik**: voorstel `goals` met een klein stapje (stappen +500/+1000, water +250 ml, bedtijd 15 min eerder), alleen bij 8+ gelogde dagen en 95% gehaald; omlaag als minder dan 60% gehaald. Niet omhoog bij lage energie/slaap, veel stress of een blessure. Hooguit een keer per maand, minstens 21 dagen na de vorige verandering, altijd pas na "ja". Kost geen tegoed.
- **Toestemming**: de tekst noemt slaap (versie 2026-12-27). Bijgehouden slaap gaat alleen naar Claude bij leden die deze versie gaven; anderen krijgen in de chat een losse vraag.

## Benaderingen
1. App rekent, Claude legt uit (gekozen): veilig, voorspelbaar, gratis te testen.
2. Claude kiest de getallen: minder controle, kans op rare doelen.
3. Vaste doelen voor iedereen: niet persoonlijk.

## Stappen
1. doelen.js + store/service. 2. intake + chatformulier. 3. voorstel + Claude + eigenaar. 4. schermen. 5. maandstap. 6. hele testset, frisse controle, schermfoto's.
