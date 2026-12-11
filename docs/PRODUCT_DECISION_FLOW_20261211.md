# Lid- en trainerbesluiten in de geïntegreerde productkandidaat

Werkbasis `d4cb890`, geïsoleerde branch `product-parallel-next`.
Nieuwe opt-in modules: `decision_review.js`, `decision_flow.js`,
`decision_flow.css`. Alleen de bestaande opt-in assetlijst wordt uitgebreid;
de oorspronkelijke domeinregels, handlers en frozen productcontracten blijven intact.

## Wat de gebruiker nu kan

- Bij een voorstel zien welke bevestiging nog nodig is. Route B heeft geen
  trainerstap. Route A toont lidbevestiging en trainergoedkeuring afzonderlijk.
- Bevestigen, goedkeuren, afwijzen en blokkeren zonder dat een HTTP 200 op zichzelf
  als succes geldt. De exacte nieuwe versie wordt eerst teruggelezen.
- Bij een ontvangen besluit met afwijkende teruglezing **alleen het resultaat
  opnieuw ophalen**. Dat doet geen tweede wijzigingsverzoek.
- Bij een verloren ontvangstbevestiging expliciet dezelfde oorspronkelijke
  aanvraag controleren. Actor, workspace, versie, payload en request-ID blijven
  ongewijzigd; er volgt geen automatische retry of toepassing.
- Bij blijvende onzekerheid expliciet opnieuw aanmelden voor de actuele status.
  De tekst noemt het eerdere besluit onbevestigd en zegt dat een eventuele
  intrekking nog niet is verstuurd. Er is geen stille annulering van een
  mogelijk al verwerkt besluit en geen automatische intrekking.
- Een foutieve ontvangstversie blokkeert replay/toepassing. Onbewaarde invoer
  blokkeert het versturen van een nieuw besluit; de invoer wordt behouden.

Het actieve plan verandert bij geen van deze vier besluiten. De bestaande
afzonderlijke toepas-/herstelreview blijft noodzakelijk. Terugzetten naar een
geldige eerdere versie maakt een voorstel en pas na de vereiste nieuwe
goedkeuringen een nieuwe actieve versie; historie blijft behouden.

## Exacte teruglezing en privacy

De binding bewaart een immutable originele view en aanvraag. Alleen de
voorgeschreven approval/status/revision/audit-/outboxmutatie mag verschillen.
Bronnen, actieve planversie, eerdere registraties, historie, rechten,
consent/safety, andere workspaces en capabilities mogen niet ongemerkt veranderen.
Een latere andere account-epoch kan geen oud resultaat overnemen.

De trainer gebruikt de bestaande minimale projectie: alleen de bevoegde
trainings-/voorstelvelden, zonder privéchat, herstel-, voedings- of andere
persoonlijke broninhoud. De nieuwe UI voegt geen trainerrechten toe. Een
browserbinding is geen serverautorisatie.

Geldige decimale bronwaarden zoals 75,5 kg blijven exact behouden. De
meldingssleutel volgt de bestaande Python-outboxcanonicalisatie na de
oorspronkelijke domein-JSON. Een onafhankelijke Python/Node-controle vergelijkt
decimale waarden, exponentnotatie, Unicode, nul en null. Geen afronding,
RIR/RPE-omrekening of nieuwe fysieke regel.

## Samenhangende demonstratieroute

Start de bestaande `product_extensions_preview.cjs` met een expliciete vrije
loopbackpoort. Dit gebruikt uitsluitend gesimuleerde HTTP/Auth en procesgeheugen.
De in de preview genoemde fictieve login is geen echte stagingidentiteit.

1. Route B: `next1` → Herstel → ontbrekende laatste herstelwaarde registreren →
   Voorstel. Bron en reden zijn zichtbaar, maar het actieve plan is nog oud.
2. Bevestigen → status noemt afzonderlijk toepassen, geen verborgen trainer.
   Toepassen heeft de bestaande eigen reviewknop. Refresh/herlogin leest alleen
   dezelfde nog draaiende geheugensimulatie terug.
3. Binnen bestaande opties een maaltijdmoment wijzigen → voorstel → bevestigen
   → toepassen. Een geldig historisch plan kan daarna als nieuw voorstel worden
   teruggezet of afgewezen. Een plan uit een oudere brongeneratie wordt niet
   stilzwijgend als geldig hersteldoel gebruikt.
4. Route A: `trainee1` bevestigt; `coach1` keurt afzonderlijk goed; daarna past
   `trainee1` apart toe. Dezelfde stappen gelden opnieuw voor versieherstel.
   Blokkeren door de trainer wijzigt het actieve plan niet.

## Bewijs en grenzen

Zie `CORE_APP_PARALLEL_RECEIPT_20261211.json` en het gezamenlijke checkpoint
voor definitieve bronhashes, resultaten, eerdere fouten en behouden outputs.
Nieuwe browsercontroles gebruiken echte klikken tegen de bestaande lokale
fixture; HTTP-login, opslag en serverreacties blijven expliciete simulaties.
Er is geen nieuwe private CI/PG/Auth-proef, echte database-integratie, duurzame
opslag, RLS-toelating, fysieke telefoontest of owneracceptatie bewezen.

De nieuwe bediening is opt-in. Package21, echte leden-AI en hosted
Supabase blijven uit. Main, Pages, 152 runtime-assets en frozen bronnen blijven
behouden. Voor echte serverinzet moeten dezelfde readback-, sessie-, rechten-,
conflict- en idempotencyvoorwaarden nog aan de toegelaten duurzame bron worden
bewezen. READY blijft false.
