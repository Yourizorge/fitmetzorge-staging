# Kernapp — gezamenlijk groot bouwpakket, 11 december

**LOCAL PRODUCT / ADAPTER PASS — INTEGRATION-PENDING, READY=false.**
Twee werkers, afzonderlijk bestandsbezit, hoofdthread integreert en pusht alleen
de productbranch. Geen nieuwe private proef, mainmerge of Pagespublicatie.
Dit is een concreet checkpoint; geen verklaring dat het masterplan compleet is.

## Nieuwe gebruikershandelingen en integratie

| Onderdeel | Nieuw gecontroleerd resultaat | Waar bewezen |
|---|---|---|
| Aanmelding | Een late opstartcontrole wist de ingevoerde login niet; expliciete onderbreking en nieuwe accountsessie blijven beschermd | Synthetische browser/HTTP/Auth |
| Voorstellen | Lidbevestiging, trainergoedkeuring, afwijzing en blokkering tonen pas succes na exacte teruglezing; apart toepassen blijft verplicht | Beide routes in dezelfde synthetische app |
| Foutafhandeling | Verkeerde readback, verloren antwoord en verlopen toegang geven geen schijnsucces; dezelfde aanvraag en read-only resultaatcontrole blijven onderscheiden | Model, foutbrowser en oorspronkelijke handlers |
| Registratie12 | Oorspronkelijke read/write, replay en rollback zijn aan dezelfde transactie-/call-ID gekoppeld; invoervolgorde blijft intact | Oorspronkelijke Store/protocol plus driver/Auth-doubles |
| Verbindingskoppeling | Oorspronkelijke target- en observerconnecties zijn aangesloten; verlopen of verwisselde scope blokkeert vervolg-SQL, veilige afsluiting blijft mogelijk | Geïmporteerde oorspronkelijke code, lokale doubles en loopback HTTP |

De app is hiermee verder geïntegreerd; geen nieuwe losse productdemo of eigen
medische/voedings-/trainingsregel. De 215 eerder gecontroleerde app-/model-
JS/CJS/CSS-bestanden zijn na het UI-checkpoint ongewijzigd gebleven.
Refresh/herlogin in de geheugenfixture is geen duurzame PostgreSQL-validatie.

## Bewijs, zonder dubbel optellen

- UI/model: 784 tests; afzonderlijke Python/Node-canonicalisatiecheck met 9 gevallen.
- Volledige Route A/B-browserreizen: 12 gevallen / 576 assertions.
- Negatieve besluit-/toegangspaden: 42 / 216.
- Vertraagde opstart: 16 / 216.
- Bestaande productbediening: 12 / 504; bestaande workoutbediening: 12 / 276.
- Definitieve huidige hostadapterselectie: **369/369**, bron vóór/na gelijk.

De browsercombinaties omvatten NL/EN/DE, licht/donker en mobiel/desktop.
Telefoons zijn geëmuleerd; geen extra fysieke ownertest geclaimd.
De historische 236/269/303/343-adapterrondes overlappen de 369-selectie.
Ze worden niet opgeteld. De laatste selectie behoudt 66 oorspronkelijke
Node-afhankelijkheden en bevat afzonderlijk de oorspronkelijke frozen12-worker.

Originele lokale outputs en hashes staan in de receipts:
`CORE_APP_PARALLEL_RECEIPT_20261211.json`,
`REGISTRATION12_STORE_TRANSACTIONS_RECEIPT_20261211.json`,
`REGISTRATION12_OBSERVER_ENDPOINT_RECEIPT_20261211.json` en
`REGISTRATION12_TARGET_ENDPOINT_RECEIPT_20261211.json`.
De eerste observer-rapportgeneratorfout blijft INCOMPLETE_RUNNER_REPORT;
de geslaagde gecorrigeerde ronde vervangt dat historische bewijs niet.

## Checkpoints en behoud

Gecontroleerde branchecheckpoints vóór de laatste targetaansluiting:
`ad7c3c0` (oorspronkelijke prebinding), `63d7906` (appbediening),
`b173a90` (Store-reads), `198b968` (Store-writes),
`b8483e4` (observerfactory). De laatste targetbron is via de receipt aan
exacte bytes gebonden; de omvattende Git-commit sluit dit checkpoint af.

Behoudscontroles vergelijken de 152 gepubliceerde assets in product/proof,
vijf oorspronkelijke wijzigingen inclusief status, 40 historische receipts en
vier eerder uitgevoerde kandidaatmanifesten. Geen schoonmaak/reset van die
bestanden. Main en bestaande Pagesruntime blijven ongewijzigd.

## Echte resterende grens en volgende stap

De volgende stap is daadwerkelijke verificatie op een toegelaten lokale
PG17/Auth-stack, met authentieke endpoint-/driver-/deadline-admission en
oorspronkelijke private bewijsopslag. De kleinste eerste target is een
oorspronkelijke RegistrationStore-read met prebinding en afsluitende sample:
16 normale expliciete SQL, 17 capaciteit. **Dat is alleen de targetdeelprijs.**
Startup, toelating, Auth, providerwerk, onafhankelijke afsluiting en cleanup
moeten daarnaast vooraf concreet worden begroot en brongebonden.

Voor de volledige app blijven onafhankelijke observerafsluiting, Auth-writes,
subject-deletebewijs, beschermde controles, volledige WAL/kosten en de volledige
fout-/cleanupreserve open. De bekende Store-deelprojectie 455/495/50 is geen
volledige bovengrens. De grens 2.349 en verbruikte eenmalige pogingen blijven
bestaan; deze bouwopdracht start geen nieuwe poging.

Verdere masterplanonderdelen houden hun bestaande grenzen: echte serverstatus
voor Free/Pro/AI; duurzame plannen/voeding/herstel/outbox/beloningen; gegevensbeheer
met goedgekeurde retentie; afzonderlijke latere betaal-, wearable-, media- en
sociale integraties. Eerdere geaccepteerde productkeuzes worden niet heropend.
Package21 blijft ongeaccepteerd en uit. Technische tests zijn geen deskundige
validatie, owneracceptatie of vrijgave voor echte leden.

External AI calls/cost: 0 / EUR 0,00. Real-member AI enabled: NO.
Production touched: NO. APPFMZ, website en JARVIS onaangeraakt.
