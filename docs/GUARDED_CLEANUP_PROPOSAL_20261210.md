# Begrensde cleanup-proef — voorstel 10 december 2026

**LOCAL CANDIDATE / NEW EXECUTION APPROVAL REQUIRED / READY=false.**

Dit voorstel sluit één concrete integratiegrens: de eerder uitgevoerde Auth-
bootstrap roept zijn quiesce-provider pas na contextexport aan. Een consumerfout
vóór export mag niet tot accountverwijdering leiden zolang eigen afhankelijke
testrijen bestaan. De historische bootstrap, de uitgevoerde vierrollenbron en run
48056416150 blijven byte-identiek en behouden hun oorspronkelijke bewijsstatus.

## Gebouwd en lokaal gecontroleerd

`registration12_cleanup_v1/guard.py` is een afzonderlijke, expliciet gekozen
subklasse. Zij controleert vóór elke close, ook vóór start/contextexport, en
opnieuw vóór cleanup van iedere aangemaakte identiteit: bronbinding, actorhashes,
gestopte producers, ontbrekende afhankelijke rijen, volledige meetparen,
writesetcontrole, originele bewijsreferentie en geldigheid. Een ontbrekend of
onjuist bewijs blokkeert verdere Auth-cleanup. De bestaande post-exportcontrole
blijft aanvullend vereist. Een primaire fout blijft de primaire fout.

Dit is een providercontract, geen bewijs dat een echte app-producer gestopt is.
De registratie12-consumer blijft ongemount. De nieuwe private proef gebruikt
uitsluitend één eigen dependencytabel in een wegwerpstack; zij opent geen app-
workspace en maakt geen productintegratierun.

## Exact voorgestelde proef

1. Dezelfde gepinde PostgreSQL17/GoTrue-images en vier synthetische rollen.
2. Na hun bestaande create/login/user-controle: maak één private dependencyrij
   met een foreign key naar uitsluitend het nieuw aangemaakte B-account.
3. Injecteer één vooraf benoemde consumerstop vóór contextexport.
4. De guard verwijdert uitsluitend die rij; bewaar voor/na, INSERT/DELETE RETURNING,
   transactie-identificatie en SHA-256 van dezelfde synthetische rijsleutel.
5. Een nieuwe read-only verbinding bevestigt de afwezigheid na delete en opnieuw
   vóór elk van de vier oorspronkelijke Auth-cleanuppaden.
6. Bewijs logout/sessie-afwezigheid en accountdelete via de bestaande adapter;
   sluit uitsluitend de drie eigen containers en het eigen interne netwerk.
7. Bewaar en lees de originele beperkte metadata privé terug; schakel de workflow uit.

De vijf guardbewijzen worden tegen de originele report-prefix en actuele
bronhashes gecontroleerd. De verwachte consumerstop blijft in het bootstrapresultaat
`INCOMPLETE` zichtbaar. Alleen het afzonderlijke proefprofiel kan
`OBSERVATIONS_ONLY` worden als precies die geplande fout én al het vereiste
cleanupbewijs aanwezig zijn. Andere fouten worden niet achteraf goedgekeurd.
Bij een onbekende insert/delete of ontbrekende nameting volgt geen Auth-delete
of queryretry. De eigen disposable infrastructuur wordt nog wel begrensd gesloten;
fysieke containerafwezigheid wordt niet als bewezen logische accountcleanup vermeld.

## Harde grenzen en volledige expliciete registerkosten

| Onderdeel | Maximum / reservering |
|---|---:|
| Normale fase / fysieke cleanup | 300 / 120 seconden |
| Auth-aanvragen inclusief health | 21, vier synthetische accounts |
| Containers / tegelijk / intern netwerk | 3 / 2 / 1 |
| Expliciete psql-dispatches | 34 |
| SQL-tekstslots inclusief protocol | 160 |
| Dockerwerk / fysieke cleanup | 128 / 24 |
| Bronafgeleid maximaal normaal Dockerpad | 111, inclusief readiness-grens |
| Runner expliciete GETs | 32 |
| Operatoraanvragen totaal | 114; 109 GET en 5 mutaties |
| Installatie | exact 24 paden, waaronder 22 bronbestanden |
| Private bewaring | 90 dagen; maximaal twee beperkte artifacts |
| Retry / extra dispatch / nieuwe credentials / betaald verbruik | 0 |

De 160 slots bestaan uit 15 setup, 100 bestaande Auth-metadata, 40 nieuwe guard-
slots, vier numerieke observaties en één onafhankelijke eindcontrole. De extra
acht psql-dispatches zijn setup, seed, delete en vijf onafhankelijke nulmetingen;
ieder reserveert vijf SQL-commando's. Dit is geen volledige interne Auth-SQL-teller.

Operatorfasen: preflight19, installeren32, dispatchcontrole16, dispatch1,
polling20, sluiten16, teruglezen10. Sluiten en teruglezen reserveren samen26.
Onzekere requests worden niet teruggeboekt. Er is één disable-PUT met maximaal
drie verificatie-GETs; een mislukte dispatch wordt niet opnieuw verstuurd.
Fixture-inrichting begint niet zonder 120 seconden resterende normale tijd.
Bestaande Auth-startgrenzen, korte querytimeouts en de aparte cleanupbank blijven.

Interne startup/Auth/afsluitings-SQL, volledige WAL-toerekening en interne native
GitHub-actieverzoeken blijven gedeeltelijk onbekend. De gevraagde uitzondering
geldt uitsluitend voor deze ene observatieproef. De latere hosted grens 2.349
blijft ongewijzigd. Geen volledige 47-postenbegroting, app-RLS, serverpersistentie,
stale-cookie-replay, medische validatie of 6E-11-PASS wordt hiermee geclaimd.

## Toelating en bronnen

De bronmanifesten en workflow worden na definitieve lokale controles gebonden
aan één productbranchcommit in het aanvullende operatorreviewrapport. Alleen
een nieuw exact owner-GO mag daarna de private preflight openen. Die controleert
opnieuw private zichtbaarheid, 90-dagenretentie, eerdere disabled workflows,
ongebruikte nieuwe poging, exacte geïnstalleerde bytes en private workflowcommit.
De vorige poging blijft verbruikt. Er is nu geen installatie of dispatch gedaan.

Actions-contextvalidatie: actionlint1.7.12. De zelfstandige guardtests en bestaande
bootstrap/consumerregressies gebruiken doubles, geen echt PostgreSQL/Auth.
De kandidaat- en operatortests voeren wel de werkelijke Python-orchestratie en
bewijslezers uit tegen expliciete transportdoubles; dat is geen private run.
De technische receipt benoemt alle aantallen en historische lokale mislukkingen.

Officiële Auth-documentatie blijft relevant: accountverwijdering is geen bewijs
dat een eerder uitgegeven JWT direct ongeldig is. Daarom blijven sessiecontrole
en de beperking `jwt_revocation_proven=false` behouden.
[Delete user](https://supabase.com/docs/reference/python/auth-admin-deleteuser),
[sessions](https://supabase.com/docs/guides/auth/sessions).
De op 10 december geraadpleegde [changelog](https://supabase.com/changelog.md)
geeft geen aanleiding de gepinde wegwerpstack of bevoegdheden te wijzigen.

Geen hosted Supabase/JIT/migration, productie, echte leden, Pages-release,
main-merge, externe AI of kosten. Het productspoor blijft onafhankelijk lokaal.
