# Parallel checkpoint: native proef voorbereid, appinvoer beschermd

Twee werkers, gescheiden bestandsbezit. Alleen de hoofdthread integreert en
publiceert gesaneerde bronnen op `product-parallel-next`. Geen mainmerge of
gewijzigde Pages-runtime. Geen claim dat de app volledig klaar is.

## Proefspoor

De nieuwe kandidaat staat op `325bc79d5da6a7f189196e6f6fe148c031b2760f`.
Zie [exact uitvoeringsbesluit](NATIVE_SESSION_OPERATOR_REVIEW_20261211.md).
61 voorbereidingstests en46 operatortests PASS; Actions-validatie PASS.
Nieuwe dispatches0. Alleen lokaal/synthetisch bewijs; één nieuw specifiek
uitvoeringsakkoord ontbreekt. Eerdere pogingen blijven verbruikt.

Doel van die proef: de oorspronkelijke native connector en het oorspronkelijke
transactieprotocol verbinden met de echte synthetische GoTrue-sessie; daarna
backendafwezigheid aantonen vóór logische cleanup. Dat is nog geen uitvoering
van RegistrationStore.read of de volledige app-/6E-11-keten.

## Productspoor

Productcommit: `446de8933591f36895ce63b10e1c5b5f8588f5e4`.

Een lid kan tijdens een verbindingscontrole blijven typen zonder dat een later
serverantwoord de nieuwe invoer overschrijft. De app meldt dat de invoer is
behouden en de weergave niet vernieuwd. Gewijzigde account-/workspace-/tabcontext
blijft beschermd. Verlopen toegang/intrekking houdt voorrang; geen oude
bevoegde weergave bewaren na daadwerkelijke toegangsweigering.

[Productrapport met exacte bestanden en hashes](PRODUCT_CONNECTION_INPUT_PRESERVATION_20261211.md).
218 gerichte tests PASS; bestaande samengestelde preview12 combinaties /
324 assertions PASS. NL/EN/DE, licht/donker,390/1440px en toetsenbord.
Geen domeinwrites in deze browsermatrix. HTTP/Auth en opslag zijn synthetisch
en in procesgeheugen. Mobiele controles zijn geëmuleerd; geen fysieke
ownertest, echte serverpersistentie of productacceptatie geclaimd.

Demonstratie in de bestaande kandidaat: open Herstel, controleer de verbinding
en wijzig tijdens het wachten een herstelveld. Verwacht behoud van die invoer,
focus en de expliciete behoudsmelding. Bij een volgende controle kiest het lid
via de bestaande review zelf of invoer mag worden verworpen. De vertraagde
reactie is deterministisch in het browserharnas getest; geen nieuwe fixtureapp.

## Behoud en resterende route

De152 gepubliceerde assets, vijf oorspronkelijke werkboomwijzigingen,
historische receipts en reeds uitgevoerde proefbronnen blijven behouden.
Afsluitende lokale behoudsmeting:
`supabase/.temp/product-continuation-20261203/native-session-final-preservation-20261211.json`.
Deze controle bevestigt beide werkbomen, de vijf oorspronkelijke wijzigingen,
40 historische receipts en de vier eerder uitgevoerde kandidaatmanifesten.
De appwijziging betreft alleen de geïsoleerde kandidaat; main, Pages, frozen
productcontracten en migrationhistorie blijven onaangeraakt.

Geen nieuwe volledige hostadaptersuite: de369 eerder bewezen adaptertests
blijven aan hun oorspronkelijke ongewijzigde bronnen gebonden. De nieuwe
proefvoorbereiding en de gerichte UI-regressies staan afzonderlijk hierboven.
Overlappende aantallen worden niet als extra onafhankelijke dekking opgeteld.

Na toestemming: uitsluitend de ene beschreven proef, behoud originele private
uitvoer, teruglezen/hashes en shutdownbewijs. Bij onvoldoende bewijs blijft de
afhankelijke uitvoering geblokkeerd. Ook na componentPASS blijven echte
target-/observerprovideradmission, registratie-/workflowuitvoering, complete
databehoud-/cleanupketen en SQL/WAL-grenzen nodig. READY=false.

Geen hosted Supabase, JIT, echte leden, Package21, freeze of ownertelefoontest.
APPFMZ, website, JARVIS en productie onaangeraakt.
External AI calls/cost:0 / EUR0,00. Real-member AI enabled:NO. Production touched:NO.
