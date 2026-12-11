# Registratie12 — oorspronkelijke opslagtransactie aangesloten

Status: **LOCAL ORIGINAL STORE PASS / INTEGRATION-PENDING**. Vervolg op
productcheckpoint `63d7906`; geen private/component-, PG/Auth- of hosted poging.
De bestaande browser-/appbestanden zijn sindsdien ongewijzigd.

## Wat nu werkelijk is aangesloten

De opt-in `store_backend_binding.bound_store_type()` roept de oorspronkelijke
`RegistrationStore.read()` aan. De bestaande autorisatie, sessiecontrole,
databasebinding, projectie, transactie, rollback en close blijven behouden.
`BackendBinding.attach()` observeert die transactie via de bestaande hooks en
maakt geen tweede doeltransactie. De oorspronkelijke call-ID, native handle en
vooraf vastgelegde backendidentiteit blijven aan dezelfde eventstream gebonden.

De oorspronkelijke consumer-observers ontvangen de targetevents en rekenen die
eenmaal af. De aanvullende capture en terminalsample worden afzonderlijk
geregistreerd. Alle factories, bronverificatie, deadlines, reservering en originele
bewijsproviders blijven verplicht; deze code maakt geen eigen toelating.

De bronverificatie bewaakt oorspronkelijke klasse/methoden/protocol, effectieve
instance-methoden, exacte connect en callbacks. Concurrerende/re-entrante reads,
veranderde bronnen, hergebruikte binding, ontbrekende precharge, onbekende
dispatches en onbevestigde afsluiting leveren geen succesvolle meetketen op.
Oorspronkelijke fouten blijven primair wanneer rollback, close of nameting faalt.

`execute()` is in deze **afzonderlijke read-adapter** expliciet geblokkeerd.
De volgende stap is dezelfde aansluiting voor de bestaande registratie-, replay-
en geïnjecteerde rollbacktransacties; geen nieuwe productworkflow of regel.

## Uitgevoerd lokaal bewijs

269/269 hostadaptertests PASS, begin-/eindbronhashes gelijk:

- 236 bestaande tests opnieuw in de samengestelde selectie;
- 19 Store-attachmenttests, inclusief oorspronkelijke geïmporteerde Store- en
  RegistrationStore-code met driver/Auth/domain-/bewijsdoubles;
- 5 bron-/kostenregistertests;
- 4 volledige oorspronkelijke consumer-/HTTP-/Store-tests;
- 5 aanvullende HTTP-/read-attachmenttests.

De volledige oorspronkelijke registratieketen gebruikt 13 targetverbindingen:
10 reads × 8 SQL, 12 voor eerste registratie, 8 voor replay en 11 voor de geplande
rollback. Samen 111 target-SQL plus 44 onafhankelijke sample-SQL = 155. De
bestaande consumer doet 29 Auth-aanroepen naar de expliciete Auth-double.
De testdriver modelleert transactionele toestand; dit is **geen** PG-atomiciteits-,
RLS-, duurzaamheid-, CA- of echte Auth-validatie.

Met de nieuwe read-adapter slagen de oorspronkelijke login-, Today- en
actieautorisatielezingen. Het eerste schrijven wordt bewust geweigerd. Capture-
en terminalfouten leveren geen HTTP-succes; een gedeeltelijk terminalresultaat
kan niet als complete consumer-witness worden gebruikt. De eigen HTTP-listener
wordt gesloten, zonder echte account- of fixturecleanup.

Twee eerste lokale testverwachtingen zijn gecorrigeerd: de testdriver gebruikte
een verkeerd updateparameterindex; de samengestelde fouttest moest ook de
daadwerkelijke veiligheidsfase `quiesce` verwachten. Geen productregel is
verzwakt. Historische rode uitvoer wordt niet als PASS gepresenteerd.

## Kosten en resterende grens

Niet alleen de vijf zichtbare readbacks hebben een doeltransactie: aanmelden,
heraanmelden en actieautorisatie brengen het totaal op tien succesvolle reads.
Vier geweigerde trainer-/outsider-methodcalls mogen geen targetverbinding openen;
hun Auth-aanroepen staan al in het oorspronkelijke register.

Per succesvolle read: 8 target + 4 capture + 4 terminal = 16 expliciete SQL;
capaciteit 17 met de originele rollbackreserve. De oorspronkelijke 80/90
target-SQL zitten al in de bestaande deelbegroting. Alleen 80 aanvullende
observer-SQL worden toegevoegd, plus 20 observerconnects en 20 closes.
De illustratieve deelprojectie wordt daarmee **431 normaal / 465 capaciteit /
50 Auth**. Dit is geen volledige runbegroting of nieuwe budgettoestemming.

Observerterminaliteit, authentieke providers/deadlines, schrijf-/deletebewijs,
Auth, protected-control, volledige WAL, interne SQL en totale fout-/cleanupreserve
blijven open. De grens 2.349 en verbruikte eenmalige pogingen veranderen niet.
`READY=false`; geen ownertelefoontest, freeze, Package21 of serverrelease.

Receipt: `REGISTRATION12_STORE_BINDING_RECEIPT_20261211.json`, met actuele
bronhashes en hashes van de originele lokale outputs. App-/browserbewijs blijft
afzonderlijk in `CORE_APP_PARALLEL_RECEIPT_20261211.json` op zijn eigen bron.

Geen mainmerge, Pageswijziging, hosted Supabase, productie, APPFMZ, website,
JARVIS, echte ledengegevens of externe AI/kosten.
