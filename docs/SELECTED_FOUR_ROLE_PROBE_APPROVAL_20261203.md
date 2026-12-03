# Vierrollen-Auth: concrete volgende proef

Status: **PREPARED — OWNER GO REQUIRED; READY=false.** Dit document vraagt één
nieuwe componentpoging. Het installeert of activeert niets. De eerdere private
een-accountpoging 47133974075 blijft verbruikt.

## Resultaat dat deze proef kan bewijzen

De kandidaat gebruikt daadwerkelijk selected_auth_bootstrap.Bootstrap, geen
alternatieve vierrollenimplementatie. Exact vier nieuwe synthetische identiteiten:
A-lid, B-lid, trainer en buitenstaander. Per identiteit: vooraf afwezigheid,
accountaanmaak, wachtwoordlogin, servercontrole via /user, controle van de
bijbehorende databasesessie, nieuwe eigendomscontrole, globale logout, nul
sessies, afzonderlijke delete en onafhankelijke nameting.

Een laatste telling zoekt op zowel de exacte eigen adressen als de vastgelegde
UUID's, inclusief overgebleven sessies. Geen onbekende create-uitkomst wordt
geadopteerd, opnieuw geprobeerd of op adres verwijderd. De afzonderlijke
verwijdering van de volledig eigen wegwerpcontainers blijft bereikbaar bij een
fout. Ontbrekend bewijs blijft INCOMPLETE; fysieke containerverwijdering vervangt
geen ontbrekend rij-deletebewijs.

De vier namen bewijzen nog geen apprechten. Deze proef voert **geen** Store,
appschema, Route A/B-workflow, migratieopbouw, appserver, browser of hosted
Supabase-handeling uit. De bestaande drie-/vijfrollenbootstrap blijft bytegelijk.
De route naar de echte LocalAuth-loopbackcontext en de volledige integratie
blijft een aparte, nog onbewezen aansluiting.

## Harde grenzen en expliciete begroting

| Onderdeel | Grens / reserve |
|---|---:|
| Geaccepteerde handmatige dispatches | 1, ook bij vroege uitval verbruikt |
| Werkfase inclusief Auth-afsluiting | 300 seconden |
| Laatste deadline voor nieuwe bootstrapdispatches | 220 seconden |
| Resterende Auth-afsluiting | 80 seconden binnen de werkfase |
| Eigen fysieke container-/netwerkcleanup | afzonderlijk maximaal 120 seconden |
| Dockerwerkcommando's | maximaal 128; normaal maximaal 103 |
| Fysieke cleanupcommando's | afzonderlijk maximaal 24 |
| Auth-aanvragen | maximaal 21: 1 health + 4 × create/login/user/logout/delete |
| Expliciete psql-aanroepen | maximaal 26, inbegrepen in Dockerwerk |
| Expliciete SQL-slots | maximaal 120, inclusief protocolcommando's |
| Containers | 3 creaties; maximaal 2 gelijktijdig |
| Netwerk | 1 eigen intern netwerk |
| Accounts | 4 nieuwe synthetische accounts |
| Automatische retries / tweede dispatch | 0 |
| Bewijsexport | 8 gesloten JSON-bestanden; maximaal 128 KiB per bestand / 1 MiB totaal |
| Private bewaring | 90 dagen; oorspronkelijke bytes/hash/teruglezen controleren |
| Hosted Supabase / externe AI / nieuwe kosten | 0 |

De 103 Dockerwerkcommando's zijn 41 behouden startup/observer/afsluitcommando's
(inclusief maximaal tien oorspronkelijke PG-readinesspolls), 42
eigendominspecties vóór de 21 Auth-aanvragen en 20 extra metadatatransacties.
Deze readinesspolls zijn geen nieuwe uitvoering of Auth-retry.

De 120 SQL-slots zijn 15 setupstatements, 20 × 5 metadatastatements, vier
numerieke waarnemingen en één onafhankelijke eindtelling. De psql-metadatalezer
gebruikt één verse backend per meting: BEGIN, SET READ ONLY, SHOW via één gset,
de begrensde SELECT en ROLLBACK. De psql-if weigert de SELECT tenzij SHOW een
geldige read-onlytoestand oplevert. Fout/afgebroken psql blijft onzeker en krijgt
geen verzonnen terminalreceipt. Alle dispatches worden vooraf afgeschreven;
onzekere uitkomsten krijgen geen refund.

Een deadline garandeert niet dat startup of cleanup slaagt. Bij runnerverlies,
SIGKILL, te trage startup, een eigendomsmismatch of ontbrekende nameting blijft de
uitkomst INCOMPLETE. Geen verruiming van bestaande requesttimeouts.

De gepinde images blijven PostgreSQL 17.6 en GoTrue 2.197.0:

- PG: supabase/postgres@sha256:6942962433a569e87f228b4d4ab7e11db5deca64e43babb3a038443ad6c4f1bb
- Auth: supabase/gotrue@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b

De bestaande CPU-/geheugen-/PID-/tmpfs-grenzen, TLS/CA/verify-full tussen Auth en
de eigen PostgreSQL-container, interne netwerkbinding en geen-containerlogs
blijven behouden. Geheimen bestaan uitsluitend in de tijdelijke uitvoeromgeving
en worden niet naar Git, Pages, logs of artefacten geëxporteerd.

## Wat onbekend blijft

De 120 slots zijn **geen bovengrens voor alle interne SQL**. Initdb, interne
GoTrue-migraties, utility/startup/background/shutdown en door Auth veroorzaakte
SQL blijven deels onbekend. Numerieke statistieken en LSN/WAL-waarnemingen worden
apart bewaard; volledige WAL-toerekening blijft onbewezen. Deze afzonderlijke
component vraagt expliciete aanvaarding van die meetgrens, zoals de eerdere
een-accountproef. De latere integrale grens **2349** blijft onveranderd.

De 47 integrale kostenposten worden hiermee niet gesloten. Ook de veertien
volledige foutpaden en de 205-stappenappketen krijgen geen automatische PASS.
Uitvoer is uitsluitend **OBSERVATIONS_ONLY** of **INCOMPLETE**.

## Bronbinding en installatie na akkoord

De uitvoerbare bestanden staan in _offline/phase6e11/four_role_probe_v1.
sources.json bindt iedere gebruikte kandidaatbron, de drie ongewijzigde
historische configuratiebronnen en de daadwerkelijke
Bootstrap/metadata/protocol-modules. De goedkeuringsvraag noemt de exacte
publieke broncommit, manifesthash en workflowhash.

Installatie mag daarna alleen met exact die bytes in de bestaande private
repository Yourizorge/fitmetzorge-staging-evidence. Publieke broncommit en
private workflowcommit worden afzonderlijk vastgelegd. De preflight vereist
de juiste repository-ID, private zichtbaarheid, owneractor, handmatige run,
run_attempt 1, expliciete nieuwe GO-string en geen eerder intent voor deze
nieuwe poging. Een oorspronkelijk intent wordt vóór containers privé opgeslagen
en teruggelezen. Voor installatie ook alle eerdere dispatches controleren;
artefactverval mag nooit een nieuwe poging creëren.

Na de geaccepteerde dispatch de workflow uitschakelen, ook bij vroege uitval.
De originele export wordt alleen geaccepteerd met juiste run/sourcebinding,
oorspronkelijke bytes, native archivehash, 90-dagenverval en geweigerde anonieme
toegang. HTTP 503 telt niet als bewijs van afscherming.

## Blijvende integratiegrenzen

De app heeft nog echte same-source/same-run bewijzen nodig voor duurzame
opslag/herlogin, RLS en rolrechten, request-/transactiebinding, conflicten,
versieherstel, onbekende commituitkomsten en volledige eigen cleanup.
De vierrollenproducent en gedeelde bronclosure zijn daarvoor voorbereid;
nepverifiers of geschreven PASS-velden mogen de ontbrekende producers niet
vervangen. Pakket 21 blijft uit. Geen owneracceptatie/freeze of telefoontest
afleiden uit deze component.

De officiële sessiedocumentatie bevestigt dat JWT/session-row-controles
afzonderlijk nodig zijn; gebruikersverwijdering alleen bewijst geen onmiddellijke
JWT-intrekking: [Supabase Sessions](https://supabase.com/docs/guides/auth/sessions).
De recente CLI-changelog is gecontroleerd; deze proef behoudt de bestaande pins
en voert geen CLI-upgrade of configuratiemigratie uit:
[officiële changelog](https://supabase.com/changelog.md).

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO.
