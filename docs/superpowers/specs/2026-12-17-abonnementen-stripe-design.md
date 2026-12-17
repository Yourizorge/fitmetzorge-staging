# Ontwerp: abonnementen, proefperiode, kortingscodes en Personal Coaching (Stripe)

17 december 2026. Owner: Youri Zorge. Status: ontwerp ter goedkeuring; daarna stappenplan.
Scope: **staging-kandidaat, lokaal** (`_offline/phase6e_server_v1`, duurzame lokale app op
PostgreSQL 127.0.0.1:5433, `start-lokaal.ps1`). Geen productie (`Yourizorge/fitmetzorge`,
Supabase `hgoygcviutmynaihcvpd`), geen echte betalingen, geen echte e-mail.

## Waarom

Youri AI is de kern van de betaalde app. Leden moeten zelf kunnen betalen, opzeggen en
proberen, zonder dat Youri iedere betaling handmatig regelt, ook als er veel leden komen.
Tegelijk wil Youri zelf blijven bepalen wie gratis toegang krijgt (bijv. zijn vriendin),
wie Personal Coaching heeft, en kortingsacties kunnen doen. De app komt later ook in de
App Store en Google Play; de keuze voor Stripe houdt die weg open (Apple Pay / Google Pay,
gangbare koppelingen die winkel- en webabonnementen samenvoegen).

## Doelen

1. **Gratis → proef → betaald, automatisch.** Toegangsniveaus: Gratis, Pro, AI
   ("gecoacht door Youri AI"), plus Personal Coaching (bevat AI).
2. **Proefperiode** van 30 dagen AI: één tik, zonder betaalgegevens, één keer per account,
   geen automatische verlenging; daarna terug naar Gratis (of Pro als dat loopt).
   Bestaande regels blijven: meldingen 7 dagen en 1 dag voor het einde en op de laatste dag.
3. **Betalen via Stripe Checkout** (gehoste betaalpagina, gekozen aanpak A): iDEAL,
   Apple Pay, Google Pay, kaart; per maand of per jaar.
4. **Opzeggen met een knop in de app** (Instellingen → Abonnement), niet alleen via Stripe.
5. **Kortingscodes** die Youri (samen met Claude) aanmaakt: bijv. "1 maand 50%" of
   "eerste maand gratis".
6. **Gratis toegang toekennen** door Youri per account (bijv. vriendin, sponsor), met of
   zonder einddatum.
7. **Personal Coaching**: lid kan zich via de app aanmelden; Youri krijgt een melding in de
   app en per e-mail; Youri kan ook zelf leden als PT-klant toevoegen.
8. **Trainerscherm** met per lid: Gratis / Pro / AI / proef / Personal Coaching / gratis
   toegekend, met einddata, en de acties hierboven.

## Niet-doelen (nu)

- Geen echte Stripe-account, geen echte betalingen, geen live webhook. Eerst een **lokale
  Stripe-nabootsing**; daarna Stripe-**testmodus** zodra Youri zelf een (gratis) account heeft.
- Geen App Store / Google Play-aankopen. Wel zo bouwen dat een tweede bron van toegang later
  past (toegang is een lijst grants per bron).
- Geen betaling van Personal Coaching-sessies via de app; de aanmelding is een aanvraag.
  Facturatie van PT blijft in de bestaande appfmz-facturatie.
- Geen echte e-mail; de e-mail aan Youri gaat lokaal naar een outbox (zichtbaar/testbaar).
- Geen wijziging aan productie of de live website.

## Anti-doelen (mislukt, ook als het technisch werkt)

- De telefoon/browser beslist over toegang. **Alleen de server** zet toegang, op basis van
  ondertekende Stripe-berichten (webhooks) of een vastgelegde trainersactie.
- Onbekende of ontbrekende bron wordt als toegang behandeld. Onbekend = op slot (bestaande regel).
- Een lid betaalt dubbel, of houdt toegang na opzegging + einde periode, of verliest toegang
  vóór het einde van een betaalde periode.
- Opzeggen is moeilijker dan aanmelden (wettelijk: opzeggen moet even makkelijk online kunnen).
- Betaalgegevens komen in onze app of database (alleen Stripe-id's opslaan).

## Gekozen aanpak en alternatieven

| Aanpak | Afweging | Besluit |
|---|---|---|
| **A. Stripe Checkout + eigen knoppen + webhooks** | Minste bouwwerk, veiligst (geen kaartdata bij ons), Apple/Google Pay en iDEAL automatisch, Stripe regelt verlenging, herhaalpogingen en facturen. Betalen gebeurt kort op een Stripe-pagina. | **Gekozen door Youri** |
| B. Stripe Elements in eigen scherm | Volledige vormgeving, maar veel meer werk (facturen, betaalmethode, fouten zelf bouwen). | Afgewezen |
| C. Losse betaallinks zonder koppeling | App weet niet vanzelf wie betaalde; Youri moet het zelf bijhouden. | Afgewezen |

Mollie werd overwogen (goedkoper per afschrijving, Nederlands); Youri koos Stripe vanwege
volwassen Apple Pay/Google Pay bij abonnementen en de latere App Store/Google Play-route.

## Besluiten van Youri (17 december 2026)

- Stripe, aanpak A.
- Knoptekst: **"Word gecoacht door Youri AI"** (niet "Word AI Coach"). Pro-knop: "Word Pro".
- **Opzegknop in de app**: Instellingen → Abonnement → "Abonnement opzeggen".
- Personal Coaching: lid kan zich **zelf aanmelden in de app**; Youri krijgt **melding in de
  app én e-mail**; Youri kan ook **zelf** mensen toevoegen.
- **Kortingscodes** maken (samen met Claude), bijv. korting voor één maand.
- **Gratis toegang** per account kunnen geven (bijv. vriendin).
- Prijzen (eerder vastgelegd in `MASTER_BUILD_PLAN.md`): Pro €9,99/mnd of €99,90/jr,
  AI €19,99/mnd of €199,90/jr. Proef 30 dagen, zonder betaalgegevens, geen automatische
  verlenging.

## Btw

Youri vroeg of exclusief btw beter is. Voor **consumenten moet de getoonde prijs inclusief
btw zijn** (Nederlandse prijsaanduidingsregels). De app toont dus altijd de prijs inclusief
21% btw; Stripe-facturen tonen het btw-bedrag apart. Of €19,99 de consumentenprijs inclusief
btw blijft (Youri houdt dan ca. €16,52 excl.) of dat €19,99 excl. wordt (consument betaalt
€24,19) is een **prijsbesluit van Youri**; de bouw maakt bedragen configureerbaar, zodat dit
het ontwerp niet verandert. Standaard in de test: de bestaande bedragen als **inclusief** btw.

Uitkomst expert panel (17 december 2026; jurist + ondernemer, geen bindend advies):
Youri zit **niet in de KOR** (eigen antwoord), dus hij rekent btw. De app-abonnementen
(Pro en Youri AI) zijn digitale diensten: **21%**. Beide experts adviseren **€19,99 / €9,99
inclusief btw** te houden; "exclusief" is voor consumenten in feite een prijsverhoging naar
€24,19 / €12,09. Prijsverhoging pas overwegen na de eerste betalende leden. Btw-percentage
configureerbaar houden (Stripe Price `tax_behavior=inclusive`). Personal training valt buiten
de app-checkout; het tarief daarvan (9% bij gebruik van een sportaccommodatie, anders 21%)
laat Youri door zijn boekhouder bevestigen.

## Hoe het voor het lid werkt

- **Gratis**: af en toe een niet-persoonlijke tip (bestaand), met knop "Probeer 30 dagen gratis".
- **Proef starten**: één bevestiging ("30 dagen Youri AI, je betaalt niets, stopt vanzelf"),
  daarna direct toegang. Account toont "AI-proef: nog N dagen". Na afloop terug naar Gratis;
  Youri AI zegt vriendelijk wat er stopt, met knop "Word gecoacht door Youri AI".
- **Abonnement nemen**: keuze Pro of Youri AI, maand of jaar, optioneel veld
  **kortingscode** → Stripe-betaalpagina → terug in de app → toegang zodra de server het
  Stripe-bericht verwerkt heeft (tussenstand "Betaling wordt verwerkt…", geen toegang op
  basis van alleen de terugkeer-URL).
- **Instellingen → Abonnement**: huidig niveau, volgende betaaldatum of einddatum, en:
  - **Abonnement opzeggen** → één bevestiging "Je houdt toegang tot [datum]" → opzegging
    loopt aan het einde van de betaalde periode. Tot die datum: knop **"Toch niet opzeggen"**.
  - **Overstappen** Pro ↔ Youri AI, maand ↔ jaar (Stripe rekent naar rato).
  - **Betaalmethode wijzigen** en **Facturen** → Stripe-klantportaal.
- **Mislukte betaling**: Stripe probeert opnieuw; lid krijgt een melding in de app;
  toegang blijft **7 dagen**; daarna terug naar Gratis tot de betaling alsnog lukt.
- **Personal Coaching aanvragen**: formulier in de app (doel, voorkeursdagen, korte
  toelichting, akkoord dat Youri contact opneemt) → status "Aanvraag verstuurd".

## Hoe het voor Youri (trainer) werkt

- **Ledenoverzicht abonnementen**: per lid niveau, bron (proef / Stripe / gratis toegekend /
  Personal Coaching), einddatum, status (actief, opgezegd per, betaling mislukt).
- **Gratis toegang geven**: niveau (Pro of AI), optioneel einddatum, reden (vrij tekstveld,
  alleen voor Youri). Intrekken kan altijd.
- **Personal Coaching**: aanvragen-inbox (accepteren / afwijzen); bij accepteren krijgt het lid
  Personal Coaching = AI-toegang zolang de coaching loopt (met einddatum of tot Youri stopt).
  Youri kan ook zelf een lid als PT-klant toevoegen.
- **Kortingscodes**: aanmaken met code-tekst, korting (% of €), duur (eenmalig / N maanden /
  altijd), geldig tot, maximaal aantal keer gebruiken, voor Pro/AI/beide. Pauzeren kan.
  Youri kan dit zelf in het scherm doen of Claude vragen het te doen.
- **Meldingen**: nieuwe PT-aanvraag → melding in de app + e-mail (lokaal: outbox).
  Optioneel later: melding bij nieuw abonnement of opzegging.

## Technische grenzen en bestaande code

- Bestaande regels hergebruiken, niet herschrijven: `access_policy.cjs::view`
  (prioriteit free < pro < ai, 30-daagse proef, vervalmeldingen), `parallel_access_v1/adapter.cjs`
  (envelope-/bronbinding), `youri_ai_v1/entitlement.cjs::gate`.
  Let op: `access_policy.view` eist per grant een eindtijd; "gratis zonder einddatum" en
  "PT tot Youri stopt" hebben dus een technische eindwaarde nodig (keuze bouwer, bijv. ver in
  de toekomst, of een voorzichtige uitbreiding met test).
- Nieuwe duurzame opslag in de lokale PG via een nieuwe migratie onder
  `supabase/migrations/` (zelfde mechanisme als `durable_local.py::ensure_schema`):
  grants (per bron), Stripe-klant-/abonnement-id's, verwerkte webhook-event-id's
  (dubbele verwerking voorkomen), kortingscodes, PT-aanvragen, e-mail-outbox, audit.
- Vervangt de vaste testtoegang in `youri_ai_v1/fixtures.cjs::entitlementFor` door de
  duurzame bron; de synthetische accounts houden hun scenario's via seed-data.
- **Stripe-adapter met twee standen**: (1) lokale nabootsing met dezelfde berichtvormen als
  Stripe (checkout.session.completed, customer.subscription.updated/deleted,
  invoice.paid, invoice.payment_failed) en een nep-betaalpagina; (2) later Stripe-testmodus
  met sleutels uit een lokaal, niet-gecommit bestand. Webhooks altijd met
  handtekeningcontrole en idempotentie.
- Geen geheimen in git of chat. Geen echte AI-aanroepen.

## Aan de bouwer overgelaten

Schermopbouw binnen de fjordhuisstijl, tabel-/kolomnamen, de exacte nabootsing,
naar-rato-weergave, teksten in EN/DE naast NL, testopzet (TDD), en de technische eindwaarde
voor grants zonder einddatum.

## Aanvullingen 17 december 2026 (na expert panel, bouwerscheck en Youri)

### Besluiten van Youri
- Prijzen **€19,99 / €9,99 (jaar €199,90 / €99,90) inclusief 21% btw**; geen KOR.
  AI-kosten per lid zijn begrensd (bestaand besluit: €3 + €1 speling per maand); bouw een
  overzicht van werkelijke AI-kosten per lid voor Youri.
- **Eerst PWA/web**: betalen gaat automatisch heen en terug (app → Stripe-betaalpagina in
  huisstijl → app). Opzeggen volledig in de app (server → Stripe), zonder doorsturen.
  App Store/Google Play-keuze (link-out met Apple-melding en commissie, of niet verkopen in
  de winkel-app) komt later; **het doorsturen mag nooit verborgen worden**.
- **"Zet op beginscherm"-hulp**, zo makkelijk mogelijk voor klanten:
  - Android/Chrome: eigen pop-up met knop **Installeren** (via `beforeinstallprompt`), één
    systeembevestiging, daarna "De app staat op je beginscherm".
  - iPhone/Safari: geen installeerknop mogelijk; pop-up met 2 geïllustreerde stappen
    (deel-icoon → "Zet op beginscherm"); app herkent start vanaf beginscherm en toont "Gelukt!".
  - Momenten: na betaling, na kiezen van Gratis/proef; knop in Instellingen; na "Later"
    pas na enkele dagen opnieuw. Uitleg dat meldingen op iPhone alleen werken vanaf het
    beginscherm. In-app-browsers (Instagram/Facebook): "Open in Safari/Chrome".

### Technische punten (betaal-engineer, overgenomen)
- iDEAL bij abonnementen → SEPA-incasso, betaling kan vertraagd falen: verwerk ook
  `checkout.session.async_payment_succeeded` / `..._failed`; toegang alleen bij
  `payment_status=paid`.
- Webhookvolgorde niet vertrouwen: bij elk event het actuele abonnement ophalen
  (`status`, `current_period_end`, `cancel_at_period_end`) en dat als waarheid nemen.
- Respijt niet als eigen timer: afleiden uit Stripe-status `past_due`; Smart Retries /
  dunning zo instellen dat ze na ca. 7 dagen eindigen en het abonnement dan stopt
  (lid → Gratis; opnieuw abonneren kan, geen nieuwe proef).
- Dubbele abonnementen blokkeren op de server vóór het maken van een Checkout-sessie;
  één Stripe-klant per account; idempotency-sleutels.
- Opzeggen = `cancel_at_period_end=true`, "Toch niet opzeggen" = `false`. Kortingscode
  voor N maanden = coupon `duration=repeating` + promotion code (`max_redemptions`,
  `expires_at`). Prijs: `tax_behavior=inclusive`.
- Nabootsing test ook: dubbele events, verkeerde volgorde, vertraagde SEPA-mislukking,
  `past_due`. Berichtvormen uit echte Stripe-voorbeelden; Stripe-testmodus (CLI, test
  clocks) direct na de lokale stap inplannen.

### Wettelijke punten (jurist, geen bindend advies; nu meebouwen, vóór live laten toetsen)
- Herroepingsrecht 14 dagen: vóór betalen een vinkje "Ik wil direct starten en weet dat
  mijn herroepingsrecht dan vervalt / ik naar rato betaal"; vastleggen met tijdstip en
  tekstversie; bevestiging per e-mail (lokaal: outbox). Een knop **Herroepen** zichtbaar
  in de eerste 14 dagen.
- Vóór de betaalknop een korte samenvatting: prijs, looptijd, verlenging, opzeggen.
  Betaalknoptekst met betalingsverplichting (bijv. "Betalen en starten").
- Jaarabonnement: herinnering vóór verlenging; na het eerste jaar maandelijks opzegbaar
  (instelling).
- Opzegging krijgt een bevestiging per e-mail (lokaal: outbox).

### Keuzes van Claude (bouwerscheck; Youri kan corrigeren)
1. **Personal Coaching accepteren** voegt alleen een grant toe (AI-toegang); het lid
   blijft op zijn eigen plan (route B). Youri als echte trainer in de app (route A) is
   het aparte masterplan-onderdeel "trainerroute".
2. **Gratis toegang of PT voor iemand die al betaalt**: niets automatisch opzeggen; het
   trainerscherm waarschuwt Youri en biedt "Betaald abonnement stoppen aan einde periode".
3. **Alleen het owner-account (Youri)** mag het abonnementenbeheer gebruiken (gratis
   toegang, kortingscodes, PT-aanvragen), niet elke trainerrol.
4. **Bestaande, vastgezette bestanden** (`access_policy.cjs`, `parallel_access_v1/*`,
   hash-pins) niet wijzigen; de nieuwe duurzame bron levert een envelope aan de bestaande
   adapter. Lukt dat niet zonder wijziging, dan stopt de bouwer en meldt het.

## Open punten voor Youri (bouwen kan al)

0. ~~Wat krijgt Pro extra?~~ **Besloten** (stond al in MASTER_BUILD_PLAN "Locked commercial
   direction" en DECISIONS Nutrition; Youri bevestigde 17-12): Pro = alles van Youri AI
   behalve de AI. Onbeperkt trainingsschema's en voedingsschema's, alle voedingslog-functies
   (volledige geschiedenis, favorieten, maaltijden/recepten, kopiëren), eigen plan maken,
   eigen trackers. Doelen uit de onboarding: de app adviseert een doel, het lid past het zelf
   aan ("je eigen coach, zelf de regie"). Gratis blijft zoals vastgelegd: max. 4 actieve
   trainingsdagen, voeding met 7 dagen geschiedenis en max. 10 eigen voedingsmiddelen,
   basis herstel, beperkte geschiedenis, geen AI.
   Let op: die grenzen worden nu afgedwongen in de staging-database, nog niet in de lokale
   kandidaat-app; daar zie je lokaal alleen het verschil in AI.

1. Prijsbesluit btw (zie Btw). Standaard: huidige bedragen inclusief btw.
2. Krijgt een lid met een **proef** die tijdens de proef betaalt, de resterende proefdagen
   erbij? Standaard: nee, betaald abonnement start direct; proef eindigt.
3. Echte e-mail later: via welke dienst (kost een account). Nu alleen lokale outbox.
