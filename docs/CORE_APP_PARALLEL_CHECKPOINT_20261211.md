# Kernapp — grotere parallelle bouw- en herstelcyclus

Vervolg na dit checkpoint: `REGISTRATION12_STORE_TRANSACTIONS_20261211.md`
sluit oorspronkelijke reads én writes aan en bevat het nieuwe 303-testbewijs.
De onderstaande eerdere getallen blijven bij hun oorspronkelijke bron horen.

Status: **LOCAL PRODUCT PASS / SERVER GATES OPEN**. Basis `d4cb890`,
`product-parallel-next`; twee werkers, gescheiden bestanden, hoofdthread
integreert en publiceert alleen gecontroleerde branchcode. Geen mainmerge/Pages.

## Nieuwe gebruikerswaarde

1. Lidbevestiging, trainergoedkeuring, afwijzing en blokkering hebben nu exacte
   teruglezing. Een ontvangen antwoord alleen wordt niet als succes getoond.
   Bij onvolledig bewijs kan alleen de uitkomst opnieuw worden opgehaald of
   dezelfde oorspronkelijke aanvraag gecontroleerd worden.
2. De status noemt de echte volgende stap. Route A houdt beide goedkeuringen en
   toepassing gescheiden; Route B heeft geen verborgen trainerstap. Geldige
   decimale bronwaarden worden niet afgewezen of afgerond.
3. Beide complete bestaande reizen zijn doorlopen: herstel-/planbron wijzigen,
   voorstel, besluit, aparte toepassing, herladen/heraanmelden, afwijzen,
   blokkeren en herstellen als nieuwe versie. Ongeldige oudere brongeneraties
   worden niet stilzwijgend als geldig herstelplan gebruikt.
4. Eerste aanmelding is beschermd tegen een late toegangscontrole die invoer
   wist. Expliciet onderbreken blijft mogelijk; late antwoorden mogen geen
   nieuwere accountsessie vervangen.

Zie `PRODUCT_DECISION_FLOW_20261211.md`, `PRODUCT_STARTUP_ACCESS_20261211.md`
en `CORE_APP_REMAINING_ROUTE_20261211.md` voor bediening en verdere integratie.

## Afzonderlijke backenduitkomst

De oorspronkelijke native Session-ID en backendidentiteit worden vóór target-
SQL vastgelegd en aan de oorspronkelijke eventstream/seal gekoppeld.
`BackendBinding` levert de echte lokale prebinding-/seal-provider aan de bestaande
`BackendTerminal`. Alleen driver-/attestatiedoubles; geen nieuwe echte PG/Auth.

De capture voegt vier SQL per target toe; de terminalsample blijft vier aparte
SQL. Targetaantal en providerkosten blijven onbekend en buiten de bekende
deelprojectie. De oorspronkelijke target-SQL wordt niet nogmaals opgeteld.
351 normaal / 385 capaciteit / 50 Auth is uitsluitend een illustratief deel,
geen complete runbegroting. De latere grens 2.349 blijft ongewijzigd.

`REGISTRATION12_BACKEND_BINDING_20261211.md` en
`REGISTRATION12_BINDING_RECEIPT_20261211.json` bevatten interface, kosten en bewijs.

## Definitieve brongebonden controles

| Selectie | Resultaat | Bewijsgrens |
|---|---|---|
| Relevante JS-selectie | 784/784 PASS | Inclusief 33 nieuwe besluit- en 16 startup-tests, plus 20 bestaande authregressies |
| Onafhankelijke Python/Node-outboxvergelijking | 1 test / 9 numerieke en Unicode-gevallen PASS | Bestaande Pythoncanonicalisatie, geen database |
| Complete Route A/B-browserreizen | 12 / 576 assertions PASS | Alle NL/EN/DE × licht/donker × mobiel/desktop-combinaties |
| Besluit-/toegangsnegatieven | 42 / 216 assertions PASS | Verkeerde ack, verlopen toegang, intrekking, late response, vreemde actor en veranderde sibling |
| Vertraagde opstartbrowser | 16 / 216 assertions PASS | Eerste 200/401, transportfout, lokale onderbreking en nieuwe actor |
| Bestaande productbrowser | 12 / 504 assertions PASS | Brede bestaande opt-in bediening behouden |
| Bestaande workoutbrowser | 12 / 276 assertions PASS | Registreren, aparte afronding, Vandaag, invoer-/accountbehoud |
| Samengestelde hostadapterselectie | 236/236 PASS | 214 bestaande + 21 binding- + 1 registertest; oorspronkelijke code met doubles |

De definitieve receipt bindt 356 bronbestanden en originele lokale outputhashes.
Assertions zijn geen extra tests; historische overlappende runs worden niet
opgeteld. Alle definitieve genoemde runs hebben gelijke begin-/eindbronhashes.
HTTP/Auth en opslag in browsertests zijn synthetisch/procesgeheugen. Refresh en
herlogin bewijzen daar geen duurzame PostgreSQL-opslag. Telefoonformaten zijn
geëmuleerd, geen fysieke ownertest.

## Gevonden fouten en behouden historie

- Verkeerde member-only toegangshelper voor een trainerreadback hersteld.
- Decimalen en de retourstatus bij toegangsverlies na readback onafhankelijk
  gevonden en hersteld; geen succes omdat alleen de pendingreferentie verdween.
- Tegenstrijdige bevestigingstekst na lidbevestiging gecorrigeerd.
- Late initiële 401/inputverlies daadwerkelijk in de browser gereproduceerd en
  met gecontroleerd vertraagde antwoorden opnieuw bewezen.
- Testsetup die een plan uit een verouderde brongeneratie wilde herstellen is
  gecorrigeerd; de productblokkade is behouden. Een vreemde actor wordt door de
  bestaande queuecontrole sterker geweigerd dan de eerste test verwachtte.
- De ene oude Python-aliasfout is met de bestaande gepinde runtimeconfiguratie
  opgelost, zonder daarvoor appcode te wijzigen. Het onafhankelijke Unicode-
  testtransport gebruikt expliciete UTF-8.
- Tussenruns met bronwijzigingen tellen niet als definitieve toelating. De
  oorspronkelijke outputs, rode runs en eerdere historische receipts blijven
  intact; geen ontbrekend bewijs wordt achteraf PASS genoemd.

## Concrete volgende aansluiting

Koppel de oorspronkelijke `RegistrationStore.read()` via zijn injecteerbare
connect-/SQL-/lifecycle-hooks aan prebinding en terminalobservatie. De huidige
`BackendBinding.run()` rond de gehele Store aanroepen zou de verkeerde extra
transactie creëren en is daarom geen oplossing. De opt-in aansluiting moet
de oorspronkelijke Store-transactie en call-ID behouden, events doorgeven en
targetkosten precies eenmaal tellen. Frozen producenten blijven intact.

Ook daarna blijven authentieke providers/deadlines, observerterminaliteit,
subject-delete-/Auth-writebewijs, protected-control, volledige WAL/kosten en
nieuwe afzonderlijke uitvoeringstoestemming open. Component-PASS maakt de
complete witness niet `complete=True`. **READY=false.**

Geen private/hosted proef, JIT, migration, Auth-account, echte databasecleanup,
ownertelefoontest, owneracceptatie, freeze, Package21 of 6E-12-serverrelease.
152 runtime-assets, frozen/executed bronnen, vijf oorspronkelijke wijzigingen
en historische bewijzen blijven behouden. Lokale previewservers van tests zijn
na hun eigen run gestopt. Productie, APPFMZ, website en JARVIS zijn onaangeraakt.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
