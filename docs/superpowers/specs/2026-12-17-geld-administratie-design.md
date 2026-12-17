# Geld: eenvoudige administratie met App / PT / Alles en PT-facturen

Datum: 17 december 2026 · Eigenaar: Youri · Plek: staging (lokale duurzame app), niet live.

## Waarom

Youri doet zijn administratie en btw-aangifte zelf, zonder boekhouder of boekhoudprogramma.
De administratie in de actieve appfmz is compleet maar boekhoudkundig (12 pagina's, grootboek,
debet/credit, bankregels koppelen, 6+ btw-vakjes per bon) en kan niet wisselen tussen de app
en PT. Hij wil één eenvoudig overzicht dat hij zelf kan gebruiken en meteen kan meegeven
voor de aangifte.

## Doelen

- Eén scherm **Geld** in Beheer (alleen eigenaar) met drie knoppen: **App**, **PT**, **Alles**.
- Per periode (kwartaal standaard; ook maand en jaar) vier getallen: **Binnen**, **Uit**,
  **Btw betalen**, **Over voor jou**, plus één lijst met alle regels.
- **App-geld komt vanzelf binnen** uit billing_v1: betalingen, terugbetalingen
  (herroepen), Stripe-kosten en AI-kosten. Niets intypen.
- **Zelf toevoegen** in vier vakjes: bedrag, datum, waarvoor (soort, met de juiste btw
  al ingevuld), foto van de bon (optioneel). Plus bij welk deel: App, PT of Gedeeld.
  Gedeeld wordt verdeeld (standaard 50/50, per regel aan te passen).
- **PT-facturen** (Youri: "Ja"): factuur maken voor een PT-klant, als PDF, versturen,
  markeren als betaald; terugkerend per pakket (elke 4 weken of per maand) als concept
  dat Youri met één tik verstuurt. Verstuurde PT-facturen tellen als PT-geld binnen op de factuurdatum
  (factuurstelsel, Youri 17-12-2026); "Betaald" is alleen een status. Een creditfactuur telt
  negatief op zijn eigen datum.
- **Btw-hulp per kwartaal** in gewone taal: welk bedrag in welk vakje van de aangifte
  (omzet 21%, btw daarover, voorbelasting, te betalen). Melding vóór de deadline.
- **Download** per kwartaal/jaar: Excel (CSV) met alle regels en een PDF-overzicht.
- **Kilometerlijst**: datum, van, naar, km, App/PT; de app rekent de aftrekpost uit.

## Niet-doelen (nu)

- Geen grootboek, debet/credit, balans, afschrijvingen, bankregels koppelen, bank-import.
- Geen aangifte indienen bij de Belastingdienst (de app helpt alleen invullen).
- Geen overzetten van de oude administratie uit de actieve appfmz (later, apart besluit).
- Niets aan de actieve appfmz of de live database veranderen.
- Geen echte e-mail (lokale outbox, zoals billing_v1); geen echte betaallink voor PT-facturen.

## Anti-doelen

- Youri moet boekhoudwoorden kennen om het te gebruiken.
- Een getal dat niet klopt met de lijst eronder.
- Een verstuurde factuur die verdwijnt of stil wordt veranderd (wettelijk: alleen
  corrigeren met een creditfactuur; 7 jaar bewaren).
- Dubbele factuurnummers met de oude appfmz.

## Aanpak (gekozen: A)

- **A. Nieuwe eenvoudige module `geld_v1` in de lokale staging-app**, met dezelfde opbouw als
  billing_v1 (eigen opslag in de lokale database, server rekent, scherm toont). Leest
  billing_v1 voor het app-geld. Eenvoudig, los van de live app. *Gekozen.*
- B. Een eenvoudig scherm bovenop de bestaande boekhouding van appfmz (`fmz_accounting`).
  Hergebruikt veel, maar zit vast aan de live database en het boekhoudmodel. Afgewezen:
  raakt productie en brengt de complexiteit mee.
- C. Een extern boekhoudprogramma (Moneybird e.d.). Kost geld per maand en past niet bij
  "een systeem dat ik zelf gebruik in mijn app". Afgewezen.

## Hoe het eruitziet

```
 [ App ]  [ PT ]  [ Alles ]          ◀ 4e kwartaal 2026 ▶
 Binnen      Uit        Btw betalen    Over voor jou
 + Geld binnen   + Geld uit   + Factuur   + Kilometers
 lijst: datum · omschrijving · bedrag · App/PT/Gedeeld · (bon)
 [ Btw-hulp ]  [ Download Excel ]  [ Download PDF ]
```

PT-facturen: lijst met Open / Te laat / Betaald; knoppen "Nieuwe factuur", "Versturen",
"Betaald", "Corrigeren (creditfactuur)". Klant: een lid met Personal Coaching, of iemand
zonder app-account (naam, adres, e-mail).

## Rekenregels (mijn calls, door Youri/adviseur te controleren)

- Bedragen in centen; ingevoerd inclusief btw, de app rekent btw en excl. uit.
- Btw-soorten per categorie vooraf ingevuld: 21%, 9%, 0%/geen btw (o.a. Stripe-kosten,
  bankkosten, verzekeringen). Aanpasbaar per regel.
- Buitenlandse diensten (bijv. AI-kosten) waar btw verlegd is: de app rekent het
  automatisch mee in de btw-hulp; Youri hoeft dat niet te weten.
- App-geld: omzet = betaald bedrag incl. 21% btw; herroepen = negatieve omzet.
- Factuurnummer: FMZ-JJJJ-n, Youri stelt eenmalig het startnummer in (aansluitend op de
  oude appfmz) zodat er geen dubbele nummers ontstaan.
- Factuur bevat wettelijke gegevens (bedrijfsnaam, KvK, btw-nr, IBAN uit instellingen;
  klant, datum, nummer, omschrijving, excl., btw %, btw-bedrag, totaal).
- Kilometers: tarief per km is een instelling (standaard het fiscale bedrag van dat jaar).
- Btw-aangifte per kwartaal (instelling; maand/jaar mogelijk). Deadline: einde van de maand
  na het kwartaal; melding 7 dagen ervoor.

## Aan de bouwer overgelaten

Opslag en precieze scherm-opmaak (fjord-huisstijl, zelfde stijl als Beheer), PDF-techniek,
lijst-filters, testopzet.

## Open voor Youri (bouwen kan al)

1. Startnummer van de facturen (laatste nummer uit de oude appfmz).
2. Bedrijfsgegevens voor op de factuur (KvK, btw-nr, IBAN, adres) — lokaal testen met
   nepgegevens.
3. Later: de oude administratie overzetten, en PT-facturen online laten betalen (iDEAL via Stripe).
