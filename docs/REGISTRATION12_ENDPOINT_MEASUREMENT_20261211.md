# Registratie12: endpoint, context, metingen en dependencycleanup

Status: **LOCAL ADAPTER/COMPOSITION PASS — EXECUTION NOT ADMITTED**.
Basis `aab31f95d097578c61b59b3f88c25630532e2df8`, productbranch
`product-parallel-next`. De hoofdthread bouwde endpoint-/meetkoppeling en register;
de parallelle agent bouwde dependencycleanup en reviewde beide andere adapters.
Een extra agent kon door de platformlimiet niet worden gestart; die grens is niet
omzeild. Geen private dispatch, PostgreSQL/Auth-run of hosted handeling uitgevoerd.

## Wat nu uitvoerbaar is

### Endpoint en oorspronkelijke context

`registration12_host_v1/endpoint_context.py` biedt een opt-in `EndpointContext`.
Constructie start niets. De operator moet oorspronkelijke run-, stack-, bron- en
toelatingsbewijzen aanleveren en vóór uitvoering capaciteit reserveren.

`prepare(bootstrap, base, token=..., claim=...)` controleert de bestaande
bootstrapidentiteit, een verse eigen loopback-inspectie en exact dezelfde
app-Auth-handle. De bestaande `LocalAuth.verify` verricht één `/user`-controle.
Een afzonderlijke verbinding via de bestaande `Store.connect` controleert:

- dezelfde geconfigureerde loopbackpoort; CA, `verify-full` en werkelijk TLS;
- `BEGIN TRANSACTION READ ONLY` en exacte bevestiging `on`;
- database, rol, PG17-versie en system identifier tegenover een **onafhankelijk
  oorspronkelijk stackbewijs**, niet tegenover een verwachte waarde uit deze query;
- aanwezigheid/geldigheid van precies de geregistreerde synthetische sessie.

Er volgen altijd een rollbackpoging waar BEGIN mogelijk is uitgevoerd en sluiting
van de eigen handle. Onbekende resultaten blijven belast. De bronverifier krijgt
ook de concrete runtimehandles, zodat losse bestandsdigests geen vervanging zijn
voor controle van de daadwerkelijk gebruikte driver/klassen.

Daarna kan dezelfde adapter als bootstrap-facade naar `HostComposition.run`.
Zijn `context` roept de **oorspronkelijke** `Bootstrap.context` aan. De routecallback
werkt uitsluitend tijdens die export, voor dezelfde handles en de exacte B-token/
claim. Uitwisseling van DSN, Auth, admin of Playwright-handle faalt. Bewijs blijft
maximaal 30 seconden bruikbaar; tijd wordt ook ná readback en vóór contextretour
opnieuw gecontroleerd. De tokenreferentie wordt na die ene export gewist.
Dit is een korte bewijslevensduur, geen nieuwe uitvoeringsdeadline of toestemming.

Een serverzijdige usercontrole is sterker dan alleen lokaal tokenparsen; de
[officiële Supabase-documentatie](https://supabase.com/docs/reference/python/auth-getuser)
beschrijft die verificatie. `verify-full` controleert de CA-keten én hostname,
zoals vastgelegd in de [PG17-documentatie](https://www.postgresql.org/docs/17/libpq-ssl.html).
De adapter houdt beide bestaande voorwaarden intact. De huidige tests gebruiken
expliciete doubles: **echte CA-, Auth- en PG-identiteit zijn hiermee nog niet bewezen**.

### Tekstvrije oorspronkelijke meetqueries

`measurement_collector.py` voert alleen vooraf geregistreerde meetslots uit.
Gebruikte bronnen blijven ongewijzigd: `selected_auth_metadata.QUERY`,
`integral_io.SNAPSHOT` en `auth_protocol.STATS`. Voor psycopg verandert uitsluitend
de parameterplaats van `$1` naar `%s`; zowel bronhash als draadqueryhash worden
vastgelegd. De Auth-statistiekexpressie krijgt een expliciete `select ... value`.

Per slot: exclusieve intentopslag, één verse verbinding, expliciete read-only
transactie, controle, één begrensde query, rollback, sluiting, exclusieve resultaat-
opslag en byte-exact teruglezen. Er is geen retry, querytekststatistiek of volledige
databasefingerprint. De exacte vier synthetische identiteiten, sessies, queryfamilies
en verwachte aantallen zijn vóór uitvoering vastgelegd. Wijzigen daarvan achteraf
blokkeert. Een after zonder originele before, dubbele slotuitvoering, ontbrekend
resultaat of hergebruikte verbinding stopt de collector.

De paarlezer hergebruikt de oorspronkelijke numerieke deltafuncties. Veranderde
of nieuwe geregistreerde queryfamilies buiten de fase-intent zijn een fout;
ongewijzigde bestaande families mogen blijven. Eigen temp writes, verdwenen of
geresette counters, verkeerde aantallen en verhoogde waargenomen IO-wait blokkeren.
Databasebrede achtergrond-temp-bytes blijven apart gerapporteerd.

Auth-eindtellingen zijn geen deletebewijs en geen complete Auth-writeset. Daarom
zijn `unexpected_writes` bij die tellingen **onbekend**, `all_writes_proven=false`,
`backend_terminal_proven=false` en `full_wal=false`. Ook een compleet meetpaar
krijgt nooit de `complete=true`-gate van de consumer. De lokale wiringtest bewijst
dat een dergelijk observatieresultaat de oorspronkelijke gate niet kan openen.

### Dependencycleanup in de consumer

De nieuwe cleanupadapter is op de echte `cleanup_workspace`-callback aangesloten
en lokaal doorlopen met de originele consumer en HTTP-handler. Het uitvoerbare
delete-/auditcontract en de fouten staan in
[REGISTRATION12_DEPENDENCY_CLEANUP_20261211.md](REGISTRATION12_DEPENDENCY_CLEANUP_20261211.md).

De belangrijke open grens blijft expliciet: M45 heeft geen subject-write-trigger.
Een zelfstandige, oorspronkelijk toegelaten subject-write-observer ontbreekt nog.
De adapter **weigert vóór mutatie** als die niet bewezen gereed is. Een nieuwe
subjectobserver wordt niet stilzwijgend geïnstalleerd of afgeleid uit de eerdere
proef op een andere tabel. Onafhankelijke after- en serverterminalproviders blijven
eveneens verplicht. Testdoubles daarvoor zijn geen toegangs- of uitvoeringsbewijs.

## Kosten, bronbinding en review

`adapter_register.py` bouwt een afzonderlijke uitbreiding op het ongewijzigde
register van 10 december. Het neemt expliciete SQL, Auth HTTP, Dockerinspectie,
connect en close apart op; niet als één fictieve eenheid.

| Component | Expliciete SQL normaal / capaciteit | Overige zichtbare kosten |
|---|---:|---|
| Bestaande bekende componenten | 255 / 287 | 49 Auth HTTP |
| Nieuwe endpointcontrole | 4 / 4 | 1 Auth HTTP; 3 inspecties; 1 connect + close |
| Nieuw meetslot | 4 / 4 | 1 connect + close |
| Dependencycleanup | 12 / 14 | 2 connect + close; onafhankelijke providers extra |

Het testregister bevat **één illustratieve fase** met vier Auth-metadata-, één
native IO- en één managed Auth-IO-paar: 12 slots, 48 SQL. Inclusief bovenstaande
componenten geeft dat 319 normale SQL, 353 componentcapaciteit en 50 Auth HTTP.
**Dit is nadrukkelijk niet het volledige uitvoeringsschema of een nieuw plafond.**
Providerkosten, nieuw aangemelde sessies, inrichting, intrekking, finale controles,
interne SQL, volledige WAL en veilige afsluitreserve blijven afzonderlijk nodig.
De grens 2.349 en verbruikte eerdere pogingen worden niet als nieuwe toelating gebruikt.

De onafhankelijke review vond twee fouten in de nieuwe kandidaat: verlopen bewijs
tijdens readback en activiteit van een geregistreerde queryfamilie buiten de intent.
Beide zijn hersteld; de reviewer heeft de twee gerichte regressies afzonderlijk
bevestigd. Die twee tests zitten ook in de onderstaande suite en worden niet extra
bij het totaal opgeteld.

## Verificatie en nog open

De volledige getroffen host-/adaptersuite: **160 tests PASS**, 15,906 seconden
gemeten runnerduur, gelijke bronhashes vóór en na. Dit omvat 70 nieuwe tests en de
90 bestaande hosttests; de eerdere 90 worden niet nog eens toegevoegd. De originele
handler gebruikt lokaal echte loopback-HTTP; PG, Auth en admission/witnesses zijn
doubles. Eén test combineert de nieuwe endpointfacade, oorspronkelijke
`Bootstrap.context`, consumer, handler en nieuwe cleanupadapter.

Bewijs en bronhashes:
[REGISTRATION12_ADAPTER_RECEIPT_20261211.json](REGISTRATION12_ADAPTER_RECEIPT_20261211.json).
De definitieve selectie staat in lokale map `r3`. `r1` blijft als eerdere PASS
bewaard. `r2` stopte vóór tests door een verkeerd relatief pad in de lokale
manifesthulp; die preflightfout blijft bewaard. Het kandidaatpad is hersteld en
de definitieve meting bindt ook de oorspronkelijke query-/validatorbronnen en
testhelpers. Geen private componentpoging is daardoor gebruikt.
De afzonderlijke behoudscontrole bevestigt 152 ongewijzigde assets per werkboom,
de vijf oorspronkelijke wijzigingen/status, 40 historische receipts en de vier
oude uitgevoerde kandidaten. Geen oorspronkelijke nulmeting of receipt vervangen.

De eerstvolgende concrete technische aansluitingen zijn:

1. De originele stack-/endpointbewijzen en actuele sessieversies aan deze adapters
   leveren; de lokale doubles mogen niet naar echte toelating worden gepromoveerd.
2. De onafhankelijke dependencyreader, subject-write-observer en serverterminal-
   providers aansluiten op dezelfde run en hun kosten in het volledige register
   opnemen. Eindtellingen vervangen geen transactiegebonden insert/update/delete.
3. Auth-write-, beschermd-control- en volledige IO/WAL-dekking afronden, inclusief
   sluiting en oorspronkelijke artefacten. Pas een volledig begrensde kandidaat
   kan aanleiding zijn voor één concrete nieuwe proefvraag.

Er is nu **geen nieuwe proef gestart of gevraagd**: de kandidaat heeft nog geen
volledige toelating. De app is nog niet klaar voor een ownertelefoontest.
Geen main-merge, Pages-runtimewijziging, nieuwe CI-run, hosted Supabase, JIT,
accounts, migrations, Edge of echte cleanup. Geen owneracceptatie/freeze.

External AI calls/cost: **0 / EUR 0.00**. Real-member AI enabled: **NO**.
Production touched: **NO**.
