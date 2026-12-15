# Volgende PG17/Auth-proef: klaar voor één gericht uitvoeringsbesluit

**LOCAL PREPARATION PASS / EXECUTION NOT AUTHORIZED / READY=false.**

Exacte kandidaat: `325bc79d5da6a7f189196e6f6fe148c031b2760f` op de afzonderlijke
productbranch. [Volledig voorstel en fasebudgetten](NATIVE_SESSION_PROPOSAL_20261211.md).

- Manifest SHA256: `73bc653b4c58aeee16e95c53c566c5fe549ebb755fbc4a574990810a3f7b4e37`.
- Workflow SHA256: `341778f48b8a991fbd5b573331605a26e7bdbf33188c14ec49c9f2798b0a99e6`.
- Operatorregister SHA256: `6ea1f9c862e214418b62c7a47335970d1ac071d4d3540997cbc66eef4525a9a4`.

## Voorbereiding

61 kandidaat-/native-/exporttests PASS; 46 operatortests PASS, opnieuw uitgevoerd
met de exacte kandidaatcommit. Alleen expliciete driver-/Docker-/HTTP-doubles.
Actions-contextvalidatie actionlint1.7.12: exit0. Alle30 te installeren paden
zijn lokaal tegen Git én de werkboom vergeleken. Geen owner-go, private
installatie, credentialopvraag, dispatch, PG/Auth of hosted uitvoering.

De onafhankelijke agentreview vond geen blokkerende fout in de beoordeelde
connector/protocol-, sessie-, TLS/HBA-, export-, budget- en cleanupbron.
Werkelijke gateway/TLS-uitvoering blijft onbewezen. Operator en finale seal
zijn door de hoofdthread getest, niet als tweede onafhankelijke agentreview
geclaimd. Receipts: `NATIVE_SESSION_PREPARATION_RECEIPT_20261211.json` en
`NATIVE_SESSION_OPERATOR_RECEIPT_20261211.json`.

Tijdens voorbereiding gevonden en hersteld: de twee nieuwe metadatablokken
vereisten aanpassing van de expliciete exportinventaris; de extra bronpaden en
eerder verbruikte workflow vereisten de overeenkomstige GET-/afsluitreserves.
Een oude stringlengtetest was bij het bijwerken van aantallen geraakt en is
teruggebracht naar de werkelijk gemeten suffixlengte. Eerdere rode lokale
outputs zijn behouden; geen echte poging is daarvoor verbruikt.

De kandidaat behoudt één gekopieerde lege eindregel uit de fixturebron. Git
meldde daarvoor een whitespacewaarschuwing. De geteste en gehashte bytes zijn
bewust niet na de bronbinding gewijzigd; dit is geen runtime-/testfout.

## Exacte noodzakelijke toestemming

Eén nieuwe private uitvoering van bovenstaande kandidaat: vier synthetische
accounts, maximaal21 Auth-aanvragen, één oorspronkelijke native read-only
connectie met B-sessiebinding, 35psql-dispatches/171 expliciete SQL-slots,
128Dockerwerk-/24cleanupcommando's, 300s werk +120s cleanup, vooraf maximaal60s
installatie van3 exact gehashte driverwheels. Native child maximaal15s,
512MiB/10CPU-s/64fd. Maximaal38 runner-bewijs-GETs en123 installatie-/
operatoraanvragen; geen retry, 90dagen privé, EUR0 betaald verbruik.

Deze nieuwe toestemming is nodig omdat eerdere eenmalige proeven verbruikt
zijn. De actuele private zichtbaarheid, retentie, exacte installatie en
ongebruikte nieuwe poging worden bij goedgekeurde uitvoering nogmaals
gecontroleerd binnen de vastgelegde preflight. Een geaccepteerde dispatch
verbruikt deze poging ook bij vroege uitval; de workflow wordt daarna
uitgeschakeld. Geen automatische vervolgproef.

Uitkomst hoogstens OBSERVATIONS_ONLY of INCOMPLETE. Interne SQL/WAL blijven
deels onbekend; oorspronkelijke RegistrationStore.read, volledige workflows,
provideradmission en duurzame appintegratie zijn hiermee niet toegelaten.
Geen main-/Pages-release, hosted Supabase of ownertelefoontest.
