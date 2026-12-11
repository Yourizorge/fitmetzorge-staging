# Registratie12 — oorspronkelijke targetverbinding aangesloten

Vervolg op productcheckpoint `b8483e4`. Uitsluitend lokale synthetische
ontwikkeling; geen nieuwe private/component-, PG/Auth- of hosted uitvoering.

Status: **LOCAL ORIGINAL TARGET PASS / INTEGRATION-PENDING**.

## Wat nieuw werkt

De opt-in targetfactory is aangesloten op de oorspronkelijke
`Store.connect()`, `RegistrationStore.read()/execute()` en het oorspronkelijke
Session-/transactieprotocol. Frozen bronnen zijn niet gewijzigd.
Eén vastgelegde connect-callable gaat naar zowel BackendBinding als attach;
er wordt geen extra doeltransactie gemaakt.

De expliciete hook krijgt workspace, operatie en bij schrijven de oorspronkelijke
request-ID, versie, payloadhash en foutscope. Scope, configuratie, capaciteit en
exacte oorspronkelijke connect-instance worden vóór uitvoering vergeleken.
Een afwijzing valt niet terug op een onbewaakte connectie.

De Binding-factory moet de targetverificatie expliciet aansluiten. Wanneer die
wordt vergeten, blokkeert de handle vóór target-SQL. De oorspronkelijke protocol-
call-ID blijft leidend; de factory maakt geen vervangende transactie-identiteit.
De juiste cryptografische payload- en bronbinding blijft behouden.

## Lokale controle

De nieuwe tests gebruiken de daadwerkelijk geïmporteerde oorspronkelijke
Store/RegistrationStore, oorspronkelijke handlers en consumer over loopback HTTP.
Driver, Auth, admission en serveropslag blijven expliciete doubles.
De normale keten heeft 13 oorspronkelijke targetconnecties, 111 target-SQL en
29 Auth-double-aanroepen; aparte observer-/meetkosten blijven afzonderlijk.

Getest: lezen, schrijven, replay, geplande rollback, verkeerde workspace/binding,
verkeerde/gewijzigde connect-instance, ontbrekende verifier, TLS-afwijzing,
verloop, onbekende commit en oorspronkelijke fout bij falende close.
Een onbekende commit wordt geen succes of bewijs dat er niets is gewijzigd.
Ontbrekend afsluitbewijs blijft cleanup blokkeren.

De nieuwe HTTP-fixture moest dezelfde oorspronkelijke Denied-klasse gebruiken
voor server, consumer en Auth-double. De eerdere fixture vermengde die met een
ander testtype en gaf daardoor een verkeerde foutafhandeling. Alleen die
testkoppeling is gecorrigeerd; productautorisatie is niet versoepeld.

De finale selectie staat in `REGISTRATION12_TARGET_ENDPOINT_RECEIPT_20261211.json`.
**369/369 PASS**, begin-/eindbronhashes gelijk, 135,422 seconden. Daarin zitten
de eerdere 343 tests plus 12 nieuwe factory-, 9 targetadapter-, 2 HTTP- en
3 kostenregistertests.
Gerichte overlappende agent-/Main-runs worden niet als extra tests opgeteld.
Eerdere receipts en incomplete rapportuitvoer blijven behouden.

## Kosten en open grens

Het register omvat 13 target- en 26 observerfactories. De oorspronkelijke
SQL/connect/close-slots worden niet dubbel geteld. De bekende deelprojectie
blijft **455 normaal / 495 capaciteit / 50 Auth**.

Voor deze 39 factories: maximaal 156 artifactwrites, 468 readbacks,
2.555.904 schrijfbytes, 7.667.712 leesbytes, 195 broncontroles en
117 admissionverificaties. Dit zijn afzonderlijke provideroperaties;
interne SQL, opslag-/IO-deadlines en volledige WAL zijn niet daarmee bewezen.
De gehele runbegroting en veilige afsluitreserve blijven open; grens 2.349
en eerder verbruikte eenmalige pogingen zijn niet veranderd.

De target-hook is nu code, maar authentieke oorspronkelijke endpoint-/driver-/
deadline-admission, echte drivercompatibiliteit, onafhankelijke serverafsluiting,
Auth-/subject-deletebewijs, beschermde controles en volledige kosten/WAL blijven
vereist. Lokale receipts verlenen die bevoegdheid niet.

De actuele app blijft **INTEGRATION-PENDING / READY=false**. Geen volledige
6E-11-PASS, telefoonvrijgave, owneracceptatie, freeze, Package21, mainmerge of
Pagesrelease. Geen hosted Supabase, echte leden-AI, externe AI/kosten, productie,
APPFMZ, website of JARVIS.
