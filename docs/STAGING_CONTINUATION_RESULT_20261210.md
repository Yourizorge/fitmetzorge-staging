# Staging: veilige cleanup en oefeningshistorie — 10 december 2026

**Lokaal voorbereid en gecontroleerd; geen nieuwe private uitvoering. READY=false.**

Twee werksporen in de bestaande productwerkboom; alleen Main commit en push.
Startbron `05721521b05d79e8de075d582c603d0c96da8833`, branch
`product-parallel-next`. Canonical/main blijft
`bae5b525202dc83ac0f1f7e7cb7ee6e55bcbd050`.

## Cleanup en integratie

Commit `ec097ce8eb3c7566cda1adf818c2c6a92e8494a4` bouwt een afzonderlijke guard
die ook vóór contextexport werkt. Zonder originele, brongebonden dependency-
nameting stopt zij Auth-cleanup. De bestaande bootstrap en oude uitgevoerde
vierrollenbron zijn ongewijzigd. De eerdere run48056416150 blijft verbruikt,
OBSERVATIONS_ONLY en disabled; deze beurt start geen nieuwe run.

De uitvoerbare volgende kandidaat maakt in een wegwerpstack precies één eigen
FK-afhankelijke rij, stopt gepland vóór contextexport en moet daarna insert/delete,
meetparen, onafhankelijke nulmeting en alle vier Auth-cleanups aantonen. Dit is
nog geen registratie12-provisioning of appintegratie. De echte LocalAuth-binding,
originele beschermde-state-/terminal-/IO-providers en volledige SQL/WAL-dekking
blijven open. De eerdere39/47 of andere historische budgetstatus wordt niet op
basis van deze lokale tests opnieuw geclassificeerd.

Lokale controles, afzonderlijk: guard14, kandidaat51, bestaande bootstrap25,
consumer29 en definitieve source-bound operator45 geslaagd. Actionlint1.7.12
valideerde de Actions-contexten. Onafhankelijke review vond twee operatorfouten
(artifactnaam en sluitrapportteller), beide hersteld met gerichte regressies.
Eerdere rode lokale outputs blijven bewaard. Een Windows-testpad was te lang en
één voorbereiding miste de vereiste testroot; geen productcode is daarvoor aangepast.

[Exacte bronbinding, begroting en enige noodzakelijke uitvoeringsbeslissing](GUARDED_CLEANUP_OPERATOR_REVIEW_20261210.md).
De kandidaat vraagt één nieuwe poging, niet heropening van de gebruikte poging.
Maximaal160 expliciete SQL-slots en114 operatoraanvragen; interne kosten blijven
deels onbekend. De hosted grens2.349 verandert niet. Zonder exact nieuw akkoord
weigert de operator vóór credentialgebruik.

## Nieuwe gebruikershandeling

Commit `c35e6e7` voegt binnen de bestaande app **Opgeslagen sets bekijken** toe
per oefening. Een lid kan originele geplande en geregistreerde sets vergelijken,
wisselen tussen oefening en registratieversie, en teruggaan zonder huidige invoer
te overschrijven. Nul, ontbrekend, omstreden en oorspronkelijke kg/lb blijven apart.
Een ongeldige bron wordt niet door filtering verborgen. Accounts en sessiebronnen
blijven gescheiden. Geen nieuwe progressie-, trainings- of medische regel.

103 gerichte unitchecks; afzonderlijk529 nieuwe browserchecks en218 bestaande
browserregressiechecks. NL/EN/DE, licht/donker,390/1440px, toetsenbord en focus,
invoerbehoud, bronfouten, intrekking en nul actieaanvragen zijn gecontroleerd.
Main bekeek de mobiele screenshot. Dit zijn geëmuleerde schermen, geen fysieke test.

De aanvullende brede Node-run had2.390/2.391 PASS; één test gebruikte de Windows
Python-alias. Met de juiste bestaande runtime slagen alle41 tests van dat
getroffen bestand zonder codewijziging. De oorspronkelijke brede mislukking
blijft geregistreerd; deze totalen overlappen en worden niet opgeteld.

De [lokale preview](http://127.0.0.1:18781/) gebruikt dezelfde appbestanden met de
bestaande read-only historiefixture. Login met de zichtbare fictieve gegevens →
Training → Opgeslagen sets bekijken → wissel oefening/versie → Sluiten.
De drie gewijzigde geserveerde UI-assets zijn exact aan bronhashes gebonden;
vijf private/testpaden geven404. Deze controle zegt niets over nieuwe Pages-assets.
HTTP/Auth zijn gesimuleerd; geen duurzame PostgreSQL-opslag of server-RLS geclaimd.

## Behoud en resterende grens

De gecontroleerde152 runtime-assets in product en proof, vijf oorspronkelijke
canonical-wijzigingen en40 historische receipts zijn behouden. Ook het20-bestanden-
manifest van de uitgevoerde vierrollenbron is exact gelijk. Geen reset, algemene
opschoning, main-merge, Pages-release, hosted Supabase/JIT/migration of fixturecleanup.
De nieuwe guard wijzigt geen historische cleanupuitkomst.

Alleen gecontroleerde code en gesaneerde rapporten gaan naar de productbranch.
Originele private runmetadata blijft privé. De bewijsguardvoorbereiding geeft geen
owneracceptatie/freeze;6E-21 blijft uit. De kernapp is nog niet voor de echte
ownertelefoontest vrijgegeven. Eerst de afzonderlijk toegestane cleanup-proef,
daarna de bewezen live adapter/providers en minimale duurzame registratieketen.

External AI calls/cost: 0 / EUR0.00.
Real-member AI enabled: NO.
Production touched: NO.
