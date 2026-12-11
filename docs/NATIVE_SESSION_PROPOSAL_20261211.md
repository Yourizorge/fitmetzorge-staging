# Volgende begrensde PG17/Auth-proef — oorspronkelijke connector

**PREPARED / NEW EXACT EXECUTION APPROVAL REQUIRED / READY=false.**

Dit is een nieuwe, afzonderlijke kandidaat. Run48591742805 en alle oudere
eenmalige pogingen blijven verbruikt. Hun bronnen en resultaten veranderen niet.
Er is nog geen private installatie, dispatch, PG/Auth-uitvoering of hosted actie.

## Vraag die deze proef werkelijk beantwoordt

Kan de oorspronkelijke `Store.connect()` met de gepinde psycopg-driver,
hostnamecontrole en TLS een eigen PG17-verbinding openen, het oorspronkelijke
transactieprotocol uitvoeren en de actuele GoTrue-sessie van het exact
geregistreerde synthetische B-account bevestigen? Is die targetbackend daarna
afwezig voordat de eigen dependencyrij en accounts worden opgeruimd?

Dit sluit eerst de echte connector-/sessiegrens. Het is **geen** uitvoering van
RegistrationStore.read, de registratie12-consumer, RLS of de productworkflow.
De recent gebouwde target-/observerfactories en hun provideradmission blijven
afzonderlijk aan echte uitvoering te koppelen. Een positieve componentuitkomst
heft die blokkades niet op. Geen volledige SQL-/WAL- of 6E-11-PASS.

## Uitvoerbare samenstelling

Nieuwe map: `_offline/phase6e11/native_session_candidate_v1`. De eerdere
guarded-cleanupkandidaat blijft byte-identiek. De nieuwe variant behoudt de
vierrollenbootstrap, eigen FK-fixture, geplande consumerstop vóór contextexport,
vijf onafhankelijke dependency-nametingen, exact-owned Auth-cleanup, tijdelijke
containers en private gesloten export. Zij voegt vóór de geplande stop toe:

1. De eigen PostgreSQL-container publiceert uitsluitend `127.0.0.1:65432`.
   De gegenereerde lokale CA/leaf bevat ook SAN `localhost`. De uitsluitend
   tijdelijke PG-HBA-regel voor de native postgresverbinding bindt aan de
   gecontroleerde Docker-gateway met `/32`; geen wijziging aan hosted rechten.
2. De originele Store, protocol, outbox/planning-importen en drie driverwheels
   zijn bron-/SHA256-gebonden. De native child draait geïsoleerd met `-I`.
   Ephemere credentials gaan alleen via stdin. Er is geen nieuwe echte secret.
3. Eén oorspronkelijke `Store.connect()` met verify-full, 5s connecttimeout,
   5s statementtimeout, 1s locktimeout, `prepare_threshold=None` en autocommit.
4. Origineel protocol: BEGIN, SET TRANSACTION READ ONLY, SHOW, één begrensde
   metadata-/sessiequery en COMMIT. Bij fout probeert hetzelfde protocol ROLLBACK
   en close. COMMIT sluit alleen deze read-only transactie, geen applicatiewrite.
5. De query koppelt exact B-user-UUID en session-UUID aan `auth.sessions`,
   controleert verval, PG17, TLS, database/rol en registreert backend-PID en
   serveridentiteit. Export bevat alleen technische metadata en SHA256's.
6. Een verse psql-transactie controleert read-only en nul backendrijen voor
   exact die PID op dezelfde server. Geen polling/retry of globale activiteitsscan.
7. Pas na bevestigd native resultaat **en** afsluitende nameting mag de bestaande
   guard verder met dependency-delete en Auth-cleanup. Onbekende child-, SQL- of
   closeuitkomst blokkeert die logische cleanup. Alleen de aantoonbaar eigen
   wegwerpcontainers/netwerk mogen dan begrensd fysiek worden gesloten.

Die fysieke sluiting wordt nooit als bewezen logische accountcleanup vermeld.
De oorspronkelijke fout en incomplete bewijsstatus blijven behouden.

## Volledig expliciet componentbudget

| Onderdeel | Maximum / reservering |
|---|---:|
| Normale meetfase / fysieke cleanup | 300s / 120s |
| Vooraf gepinde driverinstallatie | 60s, 3 exacte hashgebonden wheels, geen retry |
| Native child / connect | 1 child, 15s childdeadline, 1 connect; 512MiB/10CPU-s/64fd |
| Auth | 21 aanvragen inclusief health, 4 synthetische accounts |
| Containers / tegelijk / netwerk | 3 / 2 / 1 intern eigen netwerk |
| Dockerwerk / fysieke cleanup | 128 / 24 commando's |
| Bronafgeleid maximaal normaal Dockerpad | 113, inclusief alle readiness-observaties |
| Expliciete psql-dispatches | 35 |
| Expliciete SQL normaal / capaciteit | 170 / 171, inclusief protocol en rollbackreserve |
| Runner bewijs-GETs | 38, exclusief apart genoemde 3 wheel-downloads |
| Installatie-/operatoraanvragen | 123: 118 GET, 5 mutaties |
| Private bewaring | 90 dagen; maximaal 2 artifacts, elk maximaal 1MiB export |
| Automatische retry / extra dispatch / betaald verbruik | 0 / 0 / EUR0 |

SQL-capaciteit: setup15 + Auth-metadata100 + guardfixture40 + numerieke
observaties4 + onafhankelijke accountnameting1 + native6 + targetafwezigheid5
= **171**. Het normale native pad gebruikt5 van6 slots. Onzekere dispatches
worden niet teruggeboekt. Native startup/afsluitingswerk, interne Auth-SQL,
volledige WAL en interne GitHub/registry/installer-transportkosten blijven
gedeeltelijk onbekend. Geen volledige bovengrens of nulclaim voor die kosten.
De latere hosted grens **2.349** blijft ongewijzigd.

Operatorfasen: preflight20, installatie38, dispatchcontrole17, dispatch1,
polling20, sluiten17, teruglezen10. De27 afsluit-/terugleesverzoeken blijven
vóór iedere eerdere fase gereserveerd. De machineversie staat in
`operator_register.json`. De operator is inerte lokale code zonder owner-go.

Een geaccepteerde dispatch verbruikt precies deze nieuwe poging, ook bij vroege
infrastructuur-, wheelinstallatie- of toelatingsfout. Geen tweede dispatch.
Privézichtbaarheid, retentie, exacte kandidaatbytes, aparte private workflowcommit,
eerdere disabled workflows en ongebruikte nieuwe poging worden bij goedgekeurde
uitvoering opnieuw gecontroleerd. De workflow wordt na afloop uitgeschakeld.

## Beoordeling en grenzen

Lokale voorbereiding gebruikt driver-, HTTP- en Docker-doubles. Alleen de
toekomstige originele private runneroutput kan echte PG/Auth-uitvoering bewijzen.
Actions-contextvalidatie en bron-/export-/negatieve tests worden afzonderlijk
vastgelegd in de definitieve receipt; dit voorstel geeft zelf geen autorisatie.

Het oorspronkelijke appdomein, alle152 gepubliceerde assets, vijf oorspronkelijke
werkboomwijzigingen, frozen contracten, migrations en historische receipts blijven
behouden. Geen mainmerge, gewijzigde Pages-runtime, hosted Supabase/JIT,
productintegratierun, echte leden, ownerfreeze of Package21-activering.

De actuele officiële documentatie is gecontroleerd: de gepinde self-hosted stack
blijft behouden en het bestaan/vervallen van een server-sessie wordt afzonderlijk
van JWT-geldigheid behandeld. Deze proef bewijst geen onmiddellijke intrekking
van eerder uitgegeven JWT's. [Self-hosting](https://supabase.com/docs/guides/self-hosting/docker),
[sessies](https://supabase.com/docs/guides/auth/sessions),
[changelog](https://supabase.com/changelog). Geen aanleiding om binnen deze
proef dependencies, hosted instellingen of bevoegdheden te upgraden.
