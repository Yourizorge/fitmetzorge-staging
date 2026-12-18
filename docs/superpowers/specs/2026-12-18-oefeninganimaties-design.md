# Oefeningen: animatie met mini-Youri, Engelse namen, eigen uitleg

Datum: 2026-12-18. Goedgekeurd door Youri ("Ja dat is prima maak ze maar!") na de proef met
Bench Press, Incline Bench Press en Barbell Squat (`mock/oefeningen.src.html`, sessiemap).

## Waarom
Youri wil dat elke oefening in de app laat zien hoe je hem doet, met dezelfde mini-Youri als
op de badges, zodat leden zonder trainer erbij de oefening goed uitvoeren. De namen zijn altijd
Engels, zoals in de sportschool ("Side raise", niet "Zijwaarts heffen"), ook als de app in het
Nederlands of Duits staat. Alleen de namen; de rest van de app volgt de gekozen taal.

## Doelen
- Eén vaste oefenbibliotheek in de lokale app: de 898 oefeningen uit staging (`public.exercises`).
- Elke oefening een eigen animatie die echt die oefening laat zien, met het juiste materiaal
  (bank plat/schuin/af, halter, dumbbells, kabel met handvat/touw/stang, machine, elastiek,
  kettlebell, optrekstang, bal, box, mat, enz.). Geen gedeelde "basisbeweging" voor verschillende
  oefeningen.
- Per oefening een eigen, makkelijke uitleg (zelf geschreven, niet gekopieerd): 3 tot 5 stappen,
  één "Let op"-tip, de spieren en het materiaal. In nl, en en de.
- Youri kiest in zijn schema's oefeningen uit deze lijst (zoeken op Engels of Nederlands).
  Oude vrij getypte namen worden één keer gekoppeld via een lijst met bijnamen.

## Geen doelen
- Geen video's of foto's, geen echte AI, niets online of in productie.
- Geen nieuwe oefeningen verzinnen buiten de 898 (Youri kan later toevoegen).

## Anti-doelen
- Een poppetje dat de verkeerde beweging laat zien. Dat is erger dan geen animatie.
- Starende ogen (Youri: "eng"). Ogen half dicht, kijken naar het werk, de lach blijft.
- Uitleg in moeilijke woorden of met medische beloftes.

## Stijl (vastgelegd in de proef)
- Mini-Youri: hoofd van de badges (`member_v1/kit.js`), gespierd lichaam (brede schouders en
  borst, biceps, onderarmen, dijen, kuiten), zwart FitMetZorge-shirt, donkere short, witte schoenen.
- Zijaanzicht, 2D, dikke contour, kleuren uit de app (fjord-palet). Verre arm en been iets donkerder.
- Eén herhaling loopt rond: rustig de zware kant, even stil, terug, korte rust. Pauzeknop (44px).
  Bij "minder beweging" op de telefoon start de animatie niet vanzelf.
- Kaart: Engelse naam groot (Zilla Slab), korte Nederlandse omschrijving eronder, chips voor
  spieren en materiaal, genummerde stappen, gele "Let op".

## Aanpak (gekozen)
Overwogen:
1. Eén poppetje met ±25 basisbewegingen die oefeningen delen. Afgewezen door Youri: elke oefening
   moet echt zichzelf zijn.
2. Per oefening een losse, met de hand getekende animatie (898 tekeningen). Te veel werk en niet
   te onderhouden.
3. **Gekozen:** één beweegbaar poppetje (skelet met ellebogen en knieën die zichzelf uitrekenen)
   plus een materiaalset, en **per oefening een eigen bewegingsbeschrijving**: houding, standpunt van
   handen, voeten, heup en schouder in de begin- en eindstand (en zo nodig tussenstanden), welke
   bank of machine, welk materiaal, waar hij naar kijkt. Zo heeft elke oefening een eigen,
   kloppende animatie, maar blijft alles klein en snel.

## Controle door Youri
Per spiergroep (borst, rug, schouders, armen, benen, billen, buik/core, kuiten, onderarmen, nek,
rekken, cardio) krijgt Youri een overzichtsplaat en bewegende plaatjes. Wat niet klopt wordt
opnieuw gemaakt. Een groep telt pas als klaar na zijn akkoord.

## Regels voor de bouwer
- Bron van de lijst: staging, alleen lezen. Eerst nagaan of de bronlijst
  (`kinetic-place/exercises-json`) vrij te gebruiken is; zo niet, Youri vragen.
- Alle oefeningnamen in de leden- en eigenaar-schermen komen uit `name_en` van de bibliotheek.
- Een test bewaakt: elke oefening heeft een animatie en uitleg in drie talen; geen twee
  oefeningen hebben dezelfde bewegingsbeschrijving; elke stand is fysiek mogelijk (ledematen
  niet langer dan het skelet toelaat, voeten op de grond of op het materiaal).
- Uitleg: max. ±25 woorden per stap, geen cijfers over gewicht, geen medische beloftes.

## Aan de bouwer overgelaten
Bestandsindeling, hoe de bewegingsbeschrijvingen per groep worden opgeslagen, de precieze
materiaaltekeningen, en de volgorde binnen een groep.
