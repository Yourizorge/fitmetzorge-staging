# Registratie12-B: samengestelde hostvoorbereiding — 10 december 2026

Status: **LOCAL COMPOSITION PASS / NOT ADMITTED. READY=false.**

Startbron: `4d73e9f5996594ceb0bfc65c8132b8a93f31f428` op
`product-parallel-next`. Dit vervolg wijzigt geen eerder uitgevoerde proef,
frozen bron, runtime-asset, migration, workflow of Auth-account.

## Concrete aansluiting

`registration12_host_v1/composition.py` verbindt de bestaande `Consumer` met
`OwnedHTTP`, de oorspronkelijke `LocalAuth`-subklasse met teller en de expliciet
meegegeven `ScopedSample`. Er is geen credentialdetectie, netwerk-/DB-import,
standaard witness, automatisch gestart proces of automatische toelating.
De parent moet dezelfde Auth-instantie vóór de bootstrapcontextexport gebruiken.

De bestaande registratieflow wordt niet herschreven: Route B inloggen,
oorspronkelijke registratie lezen, registreren, uitloggen, opnieuw inloggen,
dezelfde request herhalen, trainer-/outsiderweigering en rollback na receipt.
De oorspronkelijke consumer bewaakt zijn tien admissionvoorwaarden, bronbinding,
identiteiten, voor-/nameetparen, writesets, primaire fouten en cleanupgate.

Nieuw in deze aansluiting:

- Alle zes hostmodules moeten in het bronmanifest staan; de bytes worden vóór
  uitvoering en per consumerstap opnieuw gecontroleerd, naast de oorspronkelijke
  bronverificatie.
- Auth-aanvragen zijn buiten de eenmalige consumerlevensduur geblokkeerd. De
  faseteller blijft de bestaande volgorde en originele transportmethode gebruiken.
- Iedere scoped meting krijgt de actieve consumerfase expliciet mee. De originele
  witness moet de opgeslagen receipt en hash verifiëren; de aansluiting maakt
  zelf geen PASS-receipt of ontbrekend serverbewijs.
- Eigen HTTP-resources worden ook na gedeeltelijke start of vroege fout gesloten.
  Een fout bij die sluiting voorkomt niet dat de oorspronkelijke native
  producerstop wordt geprobeerd. De oorspronkelijke fout blijft leidend.
- De aansluiting bewaart de eerste foutfase van een normale consumerstap vóór
  de afsluiting. Fouten vóór zo'n stap blijven eerlijk `pre_step_or_unclassified`;
  een latere sluitfout wordt afzonderlijk geregistreerd en vervangt die niet.
- Vóór succesvolle fixturecleanup moet ook de complete Auth-tellertranscriptie
  overeenkomen. Een ontbrekende laatste Auth-namelding blokkeert cleanup.
- HTTP-stop geeft nooit zelfstandig toestemming voor database-/Auth-deletes.
  Parent-cleanup blijft gekoppeld aan de onafhankelijke consumerbewijzen.

## Lokale controle

De nieuwe test gebruikt echte loopback HTTP-sockets, de bestaande handler- en
Client-code, de bestaande consumer, de echte protocol-Session en de originele
scoped SQL-tekst. Auth, PostgreSQL, productdomain, bootstrap en onafhankelijke
admission/witnesses blijven expliciete testdoubles. PostgreSQL-commando's worden
hier tegen fake verbindingen uitgevoerd; dit is geen echte database- of RLS-test.

De normale samengestelde route observeert **29 Auth-aanvragen**, **11 afzonderlijke
samples** met elk BEGIN READ ONLY, controle, scoped query en ROLLBACK, en 22
unieke intent-/samplereceipts. De fake registratie krijgt één nieuwe versie;
dezelfde request maakt geen tweede. De parent-bootstrap wordt niet gesloten door
deze module.

De gerichte tests controleren daarnaast bronwijziging, verkeerde Auth-handle,
ontbrekende admission, verkeerde route, corrupte samplereceipt, recorderuitval,
gedeeltelijke HTTP-start, ontbrekende nameting, behouden primaire fout,
onvolledige dependencies en uitval vóór elk van de zeventien normale fasen.
Alleen eigen HTTP-resources worden gesloten; ontbrekend cleanupbewijs blijft
geblokkeerd. De [finale receipt](REGISTRATION12_HOST_COMPOSITION_RECEIPT_20261210.json)
bevestigt **90 tests PASS** op stabiele bron: 18 compositietests, 15 registertests
en de bestaande 57 hosttests. De 17-fasenmatrix, 336 componentprefixen en 39
originele SQL-dispatchfouten zijn subcases binnen die tests, geen extra totals.
De gerichte voorlopige runs worden niet bij die 90 opgeteld.

De bestaande UI is niet gewijzigd; de 455 UI-tests en eerdere browserchecks
blijven bewijs voor hun eigen ongewijzigde bron en zijn nu niet opnieuw uitgevoerd.
Een onafhankelijke bronreview vond geen nieuwe concrete P1/P2 in de aansluiting;
dat is bronreview, geen extra PG/Auth-PASS.

Een eerste lokale syntaxfout bij toevoegen van de extra broncontrole is vóór
uitvoering gecorrigeerd. Dit was geen PostgreSQL-/Auth-poging en wordt niet
achteraf als een geslaagde teststart meegeteld. Een verkeerd geplaatste nieuwe
testassertie is eveneens gecorrigeerd; dit veranderde geen bestaande uitvoer.

## Documentatie en onveranderde beveiligingsgrenzen

De officiële [Supabase-changelog](https://supabase.com/changelog.md) is opnieuw
gecontroleerd; geen nieuwe alpha-, SDK- of toegangsroute is geactiveerd. De
[signoutdocumentatie](https://supabase.com/docs/guides/auth/signout) onderscheidt
lokale en globale logout; deze aansluiting verandert de bestaande lokale
logoutscope niet. Een geslaagde logout is geen bewijs dat alle JWT's onmiddellijk
ongeldig zijn.

PostgreSQL 17 beschrijft dat [`verify-full`](https://www.postgresql.org/docs/17/libpq-ssl.html)
zowel de certificaatketen als de hostnaam controleert. De bestaande Store-grens
blijft van kracht. Er is geen nieuwe verbinding, CA/keygeneratie of wijziging
aan beveiligingsinstellingen gedaan.

## Nog niet gesloten

De volledige oorspronkelijke witness-/kosten-/WAL-keten, echte loopback
Auth/PG-identiteit, native TLS-validatie en duurzame appopslag zijn niet door
deze lokale test bewezen. Ook database- en accountcleanup zijn niet uitgevoerd.
Het [parallelle uitvoeringsregister](REGISTRATION12_EXECUTION_REGISTER_20261210.md)
bevat 93 commandoblokken en onderscheidt 22 nog onbekende providerscopes.
De bekende onderdelen omvatten 49 Auth HTTP-aanvragen en afzonderlijk 255
expliciete SQL-dispatches normaal, met 287 conservatieve SQL-componentcapaciteit.
Dit is geen volledig budget; volledige stop-/cleanupreserve blijft onbekend.
Een zelfconsistent herhashte, verhoogde limiet of herlabeling van gewoon werk als
cleanup wordt tegen het onafhankelijk herbouwde register geweigerd.
Onbekend is geen nul en deze wiring
geeft geen toestemming voor een nieuwe private of hosted proef.

De verbruikte private run48591742805 blijft OBSERVATIONS_ONLY. Geen main-merge,
Pages-runtimewijziging, hosted Supabase, JIT, echte ledengegevens, Package21,
ownertelefoontest, owneracceptatie of freeze.

## Volgende concrete stap en checkpoint

De nieuwe code staat alleen op de productbranch. Zij is nog geen installer of
actieve controller. Eerst moet een echte endpoint-/contextprovider worden
aangesloten die de oorspronkelijke eigen bootstrap, loopback Auth en PG met
CA-/hostnamecontrole aantoonbaar bindt; daarna de originele witness- en
dependencycleanupadapters. Iedere adapter krijgt haar eigen bronkosten en
meetpunten in het register. Pas een volledig gebonden kandidaat met sluitende
reserves kan voor een nieuwe eenmalige uitvoering worden voorgelegd. De oude
proef of een lokaal groen resultaat geeft die uitvoering niet automatisch vrij.

De lokale behoudscontrole staat afzonderlijk in
`supabase/.temp/product-continuation-20261203/composition-final-preservation-20261210.json`.
Zij controleert de 152 runtime-assets per werkboom, vijf oorspronkelijke
wijzigingen/status, 40 historische receipts en eerder uitgevoerde kandidaten.
Geen bestaande bewijzen zijn herschreven. De exacte commit is de Git-commit van
dit checkpoint; de receipt bindt de daadwerkelijk geteste bytes onafhankelijk
van het latere commitmoment.

External AI calls/cost: **0 / EUR 0.00**. Real-member AI enabled: **NO**.
Production touched: **NO**.
