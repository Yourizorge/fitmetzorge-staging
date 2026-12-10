# Cleanup-proef uitgevoerd — 10 december 2026

**OBSERVATIONS_ONLY — de beperkte cleanup is bevestigd. READY=false.**

De owner gaf expliciet toestemming voor één private uitvoering van
`ec097ce8eb3c7566cda1adf818c2c6a92e8494a4`. De kandidaat is ongewijzigd
geïnstalleerd als private commit `db383bae8d2d7ea4f314ec355d1d4000184b83f4`.
[Run 48591742805](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/48591742805)
is één keer handmatig gestart en succesvol voltooid. De poging is verbruikt.
De workflow is na afloop aantoonbaar uitgeschakeld; geen herhaling uitgevoerd.

## Wat daadwerkelijk is bewezen

De echte, gepinde wegwerpstack maakte vier synthetische accounts en controleerde
hun sessies. Een nieuwe private tabel kreeg precies één dependencyrij met een
foreign key naar het eigen B-account. Daarna stopte de consumer opzettelijk vóór
contextexport. De nieuwe guard liep desondanks vóór de Auth-cleanup.

- Insert: voor 0, precies 1 toegevoegde rij, na 1.
- Delete: voor 1, precies 1 verwijderde rij, na 0.
- INSERT en DELETE hebben afzonderlijk geregistreerde transactie-identificaties
  en dezelfde SHA-256-rijsleutel, gekoppeld aan het synthetische B-account.
- Vijf nieuwe read-only controles bevestigen nul dependencyrijen: na delete en
  opnieuw vóór de cleanup van ieder account. Vijf guardchecks zijn bevestigd.
- Alle vier rollen hebben bevestigde subject-/sessiebinding, logout met afwezige
  sessies en accountdelete met nameting. De onafhankelijke eindcontrole vindt
  nul van de geregistreerde users en sessies.
- De drie eigen containers en het interne netwerk zijn verwijderd; alle 19
  fysieke cleanupevents zijn bevestigd.

De geplande consumerfout bleef zichtbaar als `consumer / external_error` in het
bootstrapresultaat, dat zelf `INCOMPLETE` blijft. Alleen het afzonderlijke,
vooraf vastgelegde foutproefprofiel is `OBSERVATIONS_ONLY`. De bewijslezer heeft
de exacte geplande fout, report-prefixhashes, bronbinding en cleanupvoorwaarden
gecontroleerd; geen historische incomplete poging is tot PASS gepromoveerd.

Dit bewijst de cleanupvolgorde voor deze ene dependencytabel. Er draaide geen
app-producer of registratie12-workspace. Een container verwijderen bewijst op
zichzelf geen correcte applicatiecleanup; hierboven staan de afzonderlijke
logische delete- en nametingsbewijzen. Andere Auth-tabellen en intrekking van
reeds uitgegeven JWT's zijn niet volledig bewezen.

## Verbruik en meetgrenzen

| Onderdeel | Werkelijk / grens |
|---|---:|
| Gemeten uitvoering inclusief fysieke cleanup | 32,864 seconden |
| Auth-aanvragen | 21 / 21 |
| Expliciete psql-dispatches | 34 / 34 |
| Gereserveerde expliciete SQL-tekstslots | 160 / 160 |
| Dockerwerkcommando's | 103 / 128 |
| Fysieke cleanupcommando's | 19 / 24 |
| Operatoraanvragen | 94 / 114 |
| Expliciete runner-GETs volgens gebonden uitvoering | 32 / 32 |

Operatorverdeling: preflight 19, installatie 32, dispatchcontrole 16, dispatch 1,
polling 2, sluiten 14, teruglezen 10. Onzekere dispatches worden niet teruggeboekt;
er is geen tweede uitvoering gestart. De afzonderlijke hosted grens 2.349 blijft
ongewijzigd en is niet gebruikt.

De vier numerieke IO-momentopnamen rapporteerden nul geschreven tempblokken.
Het waargenomen WAL-verschil is 1.349.499 bytes. Dat is een gedeeltelijk venster,
geen volledige causale SQL/WAL-toerekening. Startup- en shutdowncapture blijven
expliciet onvolledig. Eén vroege `pg_ready`-observatie (event 14) blijft UNKNOWN,
gevolgd door bevestigde readiness binnen de bestaande begrensde readinesscontrole.
Deze observatie is niet weggepoetst en er was geen uitvoeringsretry.

## Broncontrole, kleine operatorcorrectie en privébewaring

Vóór enig extern verzoek bleek dat de eerdere lokale budgetvervanging ook een
historisch workflow-ID had geraakt: `438528109` was onbedoeld `438528114` geworden.
Het oorspronkelijke ID is hersteld in de lokale operator en tests, zonder
kandidaatbytes, rechten, aantallen of toegestane acties te wijzigen. Oude lokale
bytes en testbewijs blijven bewaard. Een regressie koppelt dit ID nu aan de
oorspronkelijke operator. Alle 46 lokale operatortests slagen; de onafhankelijke
review vond geen verdere identiteitsafwijking.

De private preflight bevestigde eigenaar/repository, private zichtbaarheid,
90-dagenretentie, negen disabled voorgangers en de ongebruikte nieuwe poging.
Installatie controleerde exact 24 toegestane paden; overige private bronobjecten
bleven gelijk. De ene dispatch volgde pas na die controles.

De originele intent- en metadata-artifacts zijn native teruggelezen en met
archief- en bestandshashes gecontroleerd. Beide waren anoniem ontoegankelijk
(404). Ze blijven uitsluitend als originele private artifacts bewaard tot
**10 maart 2027, 17:21:39 Nederlandse tijd** (16:21:39 UTC). Het openbare
`GUARDED_CLEANUP_EXECUTION_RECEIPT_20261210.json` bevat alleen gesaneerde
uitkomsten, bindingen en hashes; geen tokens, wachtwoorden of ruwe Auth-inhoud.

De officiële [Auth-delete documentatie](https://supabase.com/docs/reference/python/auth-admin-deleteuser)
en [changelog](https://supabase.com/changelog.md) zijn opnieuw geraadpleegd.
Geen wijziging van de gepinde stack, secret of bevoegdheden was nodig.

## Behoud en volgende integratiestap

Voor en na zijn de 152 bestaande runtime-assets, vijf oorspronkelijke canonical-
wijzigingen en 40 historische receipts gecontroleerd en behouden. Product- en
proofwerkbomen blijven gescheiden. Geen hosted Supabase, JIT, migration, echte
accounttest, Pages-release, main-merge, productie of externe AI.

De volgende concrete stap is de bestaande registratie12-B-consumer aansluiten
op dezelfde echte Auth-/databasecontext, eerst lokaal voorbereiden en testen:

1. De toegestane loopback Auth-route moet aantoonbaar dezelfde live bootstrap
   bereiken. De huidige interne containerroute is niet die endpointbinding.
2. De bestaande `Store` vereist een loopback PostgreSQL-verbinding met correcte
   CA en `verify-full`; de interne containernaam/certificaatbinding uit deze
   proef mag niet als een passende loopbackverbinding worden gepresenteerd.
3. Daarna de bestaande store, appserver en client hergebruiken met echte
   fixture-/meetproviders, gecontroleerd stoppen/drainen en exacte workspace-
   én subjectcleanup. De huidige consumer blijft ongemount.
4. Maak het volledige brongebonden uitvoeringsbudget inclusief foutpaden.
   Broninspectie vindt al 29 extra Auth-aanroepen in het normale consumerpad,
   exclusief bootstrap, routecontrole en witnesses; dat is geen volledige
   bovengrens of nieuwe toestemming.

De guardproef neemt dus één concrete onzekerheid weg, maar levert geen app-RLS,
duurzame registratie, volledig SQL/WAL-bewijs, owneracceptatie of telefoongereedheid.
Een volgende private uitvoering vereist een nieuwe concrete kandidaat en passend
eenmalig akkoord; voorbereiding binnen de bestaande lokale scope kan doorgaan.
6E-21 blijft uit. Geen nieuwe algemene productbeslissing gevraagd.

External AI calls/cost: 0 / EUR 0.00.
Real-member AI enabled: NO.
Production touched: NO.
