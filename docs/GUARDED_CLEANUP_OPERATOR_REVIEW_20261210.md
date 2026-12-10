# Cleanup-proef: uitvoeringsbediening gereed, akkoord ontbreekt

**LOCAL REVIEW PASS / EXECUTION NOT AUTHORIZED / READY=false.**

Exacte kandidaat: `ec097ce8eb3c7566cda1adf818c2c6a92e8494a4` op
`product-parallel-next`. [Volledig voorstel](GUARDED_CLEANUP_PROPOSAL_20261210.md).

- Manifest SHA-256: `548af2f36cac98eba8f4153b032a5d5012f3ef5914c4edcccde6ae57dfbd7aee`.
- Workflow SHA-256: `5a35c0bca0079ed4e192ac06c181918240aabb2b122ee99ca1e03bbd4c5f2294`.
- Operatorregister SHA-256: `0e0d61f5ea7ce1f1785411e5d853f825dbd8f800584dd902d05ec35074e4f158`.

De zes genegeerde lokale operatorbestanden zijn gebonden in
`GUARDED_CLEANUP_OPERATOR_RECEIPT_20261210.json`. Na binding aan de echte
kandidaatcommit slagen 45/45 lokale tests. Zij gebruiken gecontroleerde
transportdoubles; geen credentialopvraag, GitHub-installatie, dispatch of PG/Auth.
De 51 kandidaat-, 14 guard-, 25 bestaande bootstrap- en 29 consumercontroles
blijven afzonderlijke lokale testsets, geen opgetelde onafhankelijke dekking.
Actions-contextvalidatie met de bestaande actionlint1.7.12: exit0.

Onafhankelijke review vond twee operatorfouten: verkeerde naam van een
foutartifact en acht gerapporteerde oude workflows waar negen gecontroleerd
werden. Beide zijn hersteld. De regressie leest de naam uit de echte producer
en vergelijkt deze met de workflow; de close-receipt gebruikt `len(OLD)`.
Geen resterende concrete reviewbevinding. Ruwe lokale testuitvoer blijft lokaal.

## Eén noodzakelijke beslissing

Toestemming wordt gevraagd voor precies één nieuwe private uitvoering van
bovenstaande kandidaat: vier synthetische accounts, maximaal21 Auth-aanvragen,
één eigen dependencyrij met insert/delete en een geplande fout vóór contextexport,
34 expliciete psql-dispatches/160 SQL-slots, 128 Dockerwerk-/24 cleanupcommando's,
300 seconden werk+120 seconden cleanup, 32 runner-GETs en maximaal114
installatie-/controleaanvragen. Geen retry, 90 dagen privé en EUR0 betaald verbruik.

Een geaccepteerde dispatch verbruikt die nieuwe poging, ook bij vroege uitval.
De vorige vierrollenrun48056416150 blijft verbruikt en uitgeschakeld. De nieuwe
workflow wordt na afloop uitgeschakeld. Interne SQL/WAL blijven deels onbekend;
een succes is hoogstens `OBSERVATIONS_ONLY`, geen volledige6E-11-/app-PASS.

De private repositoryzichtbaarheid, retentie en actuele ongebruikte status worden
pas na exact akkoord opnieuw gecontroleerd via de begrensde preflight. Er ligt
geen `owner-go.json`; deze bronrapportage is geen uitvoeringsautorisatie.
Geen hosted Supabase, echte leden, main-merge, Pages-release, productie of kosten.
