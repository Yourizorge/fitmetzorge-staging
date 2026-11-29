# 6E-11 — lokale bron- en verbindingsbinding, 29 november 2026

**Lokale correcties PASS; integrale 6E-11 blijft NO-GO / READY=false.**
Start-HEAD lokaal en remote: `7bea7239dc795e1c67816746dfa0594cc6c9b25d`.
Main heeft de twee bestaande agents hergebruikt. Geen nieuwe component-CI,
PG17/GoTrue-stack, hosted Supabase, JIT, migration, fixture of ownervenster gestart.
De ongebruikte hosted poging blijft ongebruikt; de vorige componentpoging was al verbruikt.

## Werkende lokale correcties

- Twee achterlopende platformpins zijn opnieuw aan gecontroleerde bronnen gebonden.
  `admission_ci.Gate.install` en `bind_modules` blijven gelijk aan de gecontroleerde
  historische AST's. Het oude admission-geheelbestand is niet als exact Git-diff bewezen;
  de oorspronkelijke inventaris en de daadwerkelijk vergelijkbare methoden zijn apart bewaard.
- De eerste `cli db start` heeft nu een aangesloten observer. Rootreservering,
  monitor-intent en durable startup-intent gaan vóór de bestaande callback. Exacte
  argv, oorspronkelijke timeout, één poging en behoud van de primaire fout worden
  gecontroleerd. Exit zero blijft onbekende interne SQL-kosten, geen nulmeting.
- Auth-cleanup vergelijkt de effectieve DSN-parameters inclusief de bestaande
  backend-overrides met één private eigenaarssnapshot vóór dispatch. Andere host,
  rol, database, CA, poort, ontbrekende velden en conflicterende parameters stoppen
  vóór de verbinding. Geen DSN of geheim komt in de receipt.
- Scope-observer en bootstrap-closeout gebruiken dezelfde frozen factory via een
  uitsluitend lokale wrapper. Connect en owned close zijn aan de werkelijk gebruikte
  parameters gebonden. Een sluitfout blijft zichtbaar en vervangt geen primaire fout.
- Beide nieuwe helpers staan expliciet in de kandidaat-inventarissen. De frozen
  `native_runtime.py`, `auth_failure.py` en oorspronkelijke kostenmanifesten zijn intact.

## Originele testresultaten

| Controle | Resultaat | Grens |
| --- | --- | --- |
| Definitieve volledige offline selectie | 452 PASS, 0 skips | 754 bronbestanden; geen echte PG/Auth |
| Native binding en betrokken regressies | 71 PASS | Inclusief twee bestaande SQLite-geheugentests; geen PostgreSQL |
| Lokale HTTP/context/parent-engine | 26 PASS | Echt loopback-HTTP; database, GoTrue en rootledger zijn doubles |
| Kandidaat-import, handoff en runner | 46 PASS | Fresh-process kandidaatkopie; geen stackstart |
| Platformpins en aangesloten startup-observer | 35 PASS | 14 oorspronkelijke test-ID's via expliciete fixture-adapter, 6 pinchecks, 10 observerchecks, 5 integratiechecks |
| Node hookgrenzen | 5 PASS | Werkelijke parser/hook, synthetische connectiedouble |
| Closeout-bronpin | 11 PASS | Vier oorspronkelijke SQL-commando's identiek; kostenpoort blijft dicht |

Deze selecties overlappen en worden niet opgeteld. Alle originele JSON-resultaten
staan in `_offline/phase6e11/endchain_v1/offline-workpackage-20261129/`.
De bare oude platformfixture gebruikt dummy-argv; de nieuwe testmodule past alleen
die fixture aan en behoudt de oorspronkelijke assertions. Productieguards accepteren
geen dummy-argv. De adapter is expliciet, test-only en na uitvoering hersteld.

Rode resultaten blijven bewaard: de eerste HTTP-testharness weigerde de lokale
reverse lookup; daarna bleek de testfixture checkout/candidate verkeerd te binden;
Windows sandbox-loopback gaf vervolgens fout 10013. De uiteindelijke uitvoering
gebruikte normale auto-review voor uitsluitend 127.0.0.1. Een afzonderlijke volledige
suite stopte vóór testselectie op de sandbox-tempmap; daarna vond de eerste echte
452-run één verouderde closeout-pin. Geen fout is achteraf tot PASS verklaard.
Na vergelijking van de ongewijzigde SQL-literals is alleen de actieve bronpin hersteld.

## Bronbinding en kosten

Definitief manifest: `assembly_checks/sources-current-20261129-r2.json`, SHA256
`7fb8d8e4ccb0277410250e8a48f402a931f751c6e1dd95140a5e95ede8e1c492`.
605-bestandenkandidaat: SHA256
`ca0c15f4e73980732f808add5c9d5281b0fea88ecff98f13c68eef8298e61d84`,
11.803.722 bytes, uitsluitend lokaal voorbereid. Geen nieuwe CI-runbinding geclaimd.

**0/47 volledige kostenposten gesloten.** De parameter- en dispatchbindingen hierboven
zijn concrete deelverbeteringen, geen complete begroting. `cost-followup-current.json` behoudt
alle 47 IDs en onderscheidt nieuw lokaal bewijs van het oude brongebonden register.
Het oude register wordt niet stilzwijgend tegen gewijzigde bronnen heruitgegeven.
Normaal pad en veertien foutpaden hebben nog geen volledige bovengrens; onbekend is
geen nul, onzekere dispatches worden niet teruggeboekt. Maximum blijft **2.349**.

Concrete platformoorzaak: eerste startup gebruikt de gepinde release 2.117.0 voordat
de TypeScript-hook wordt gebouwd. De beschikbare TypeScript-connectielogica vermeldt
zelf afwijkende retries tegenover de Go-implementatie. Bovendien verbinden de image-
entrypoints/migratiecontainers zelfstandig. Een hook in de latere CLI dekt dit niet.
De nieuwe observer verbetert het buitenste bewijs, maar sluit deze interne kosten niet.
36 buitenste processen en 13 expliciete SQL-slots blijven deelinventarisaties.

Quota-read blijft afzonderlijk open: de aangeleverde base-runtime en het strikte
profile-eigenaarscontract moeten samen aan effectieve parameters worden gebonden.
Er is geen private-parametertruc of verruiming naar willekeurige runtimeklassen toegepast.
WAL-dekking blijft onvolledig; geen vierde oude proef, flush of ruimere IO-/timeoutgrens.

## Behoud en publicatie

1.376 beschermde bestanden gecontroleerd: 1.372 byte-identiek en alleen de vier al
eerder toegestane documentatie/attributesverschillen. Nul nieuwe afwijkingen.
De vijf oorspronkelijke tracked wijzigingen zijn byte-identiek behouden en worden
niet meegenomen in de commit. Historische ongecommitteerde bestanden blijven staan.
Oorspronkelijke meetparen, incomplete stap 113, oude rode runs en manifests zijn behouden.

Alleen de in dit rapport genoemde offline bronnen, tests en bewijsdocumentatie worden
gecommit. Git-indexbinding, remote HEAD, Pages, 152 live runtime-assets en private
HTTP-paden worden na push afzonderlijk gecontroleerd. Een HTTP 503 telt nooit als
bewezen afscherming. De originele publicatiereceipt wordt afzonderlijk bewaard.

## Exact resterende poorten

1. Eén nieuw expliciet vrijgegeven componentpoging op deze gecontroleerde kandidaat
   is nodig voor echte PG17/GoTrue-, prefix-, worker-, foutmatrix- en cleanupreceipts.
   De verbruikte poging wordt niet heropend. Bestaande runs blijven:
   [startup failure 43095501354](https://github.com/Yourizorge/fitmetzorge-staging/actions/runs/43095501354)
   en [ImportError 43196418228](https://github.com/Yourizorge/fitmetzorge-staging/actions/runs/43196418228).
2. Matching release/container-startupcode en de daadwerkelijke caller-, managed
   Auth- en afsluitroutes moeten het volledige register en alle veertien foutpaden sluiten.
   Geen willekeurige nieuwe budgetaanvraag op basis van een gedeeltelijk totaal.
3. Representatieve WAL-bron/actorbinding en planning/utility/achtergrond/serialisatiedekking
   blijven nodig. Geen gecombineerde CI zolang deze harde poorten openstaan.
4. Pas daarna gecombineerde brongebonden toelating. Hosted en ownertelefoontest blijven NO-GO.

[De officiële Supabase-changelog](https://supabase.com/changelog.md) is read-only gecontroleerd. Nieuwe CLI-configdefaults
zijn geen reden om de gepinde 2.117.0-stack of bestaande config.toml te upgraden.
Geen production-branchrechten aangevraagd en geen Supabase-instelling gewijzigd.

Package 21 blijft ongeaccepteerd en uit; geen owneracceptatie/freeze namens de owner.
External AI calls/cost: 0 / EUR 0.00. Real-member AI enabled: NO. Production touched: NO.

Git-indexcontrole vóór commit: 789 unieke bestanden, 773 raw byte-matches en 16 uitsluitend reeds goedgekeurde CRLF/LF-paren.
De oorspronkelijke Git-batch bleef incompleet en is gestopt. De complete oorspronkelijke 740 records zijn tegen hun Git-objectidentiteit gevalideerd; alleen de 49 ontbrekende objecten zijn via de directe Git-executable en afzonderlijke bestanden uitgelezen, maximaal tien seconden per object. De gedeeltelijke batch is niet achteraf tot PASS verklaard.
Deze receipt en deze documentatieregel zijn daarna afzonderlijk byte-gecontroleerd; de geteste code bleef gelijk.
