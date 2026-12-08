# Vierrollenproef — operator gereed voor afzonderlijk uitvoeringsbesluit

8 december 2026. **LOCAL REVIEW PASS / EXECUTION NOT AUTHORIZED / READY=false.**

De uitvoerbare kandidaat is commit `839b964e8359bbeefad53d7a990b69aa2688b9ae`
op `product-parallel-next`. Het [bronvoorstel](FOUR_ROLE_READBACK_CANDIDATE_20261208.md)
blijft exact behouden. Zijn melding dat de operator nog niet gebouwd was is de
historische toestand bij die commit; dit aanvullende rapport legt de nieuwe
lokale controle vast. Er is geen nieuwe private installatie of dispatch gedaan.

De vorige intent-only proef `48041641167` is verbruikt en heeft uitsluitend
metadata-readback bewezen. De oudere vierrollenproef `47179389002` blijft
verbruikt en incompleet. Geen van beide wordt opnieuw geopend.

## Bronbinding en lokale controle

De kandidaat heeft 47 gerichte tests, 9 behouden readerregressies en Actions-
contextvalidatie met actionlint 1.7.12. De nieuwe Main-operator heeft afzonderlijk
**44/44 PASS** met gesimuleerde transporten. De onafhankelijke bronreview vond
na de testimportcorrectie geen resterende concrete blokkade. Dit is geen echte
GitHub-, account-, PostgreSQL- of applicatie-integratiecontrole.

`FOUR_ROLE_READBACK_OPERATOR_RECEIPT_20261208.json` bindt alle zes lokale
helper-/testbestanden en de oorspronkelijke testreceipt. Main heeft de hashes
zelf vergeleken. De genegeerde operatorbestanden blijven lokaal; openbare
rapportage bevat alleen technische hashes en gesloten resultaten.

## Eén voorgestelde nieuwe uitvoering

- Vier synthetische accounts; maximaal 21 Auth-aanvragen.
- 120 expliciete SQL-tekstslots, 128 Dockerwerkcommando's en 24 cleanupcommando's.
- Maximaal 300 seconden werk en 120 seconden fysieke cleanup; geen retry.
- Drie containercreaties, maximaal twee tegelijk, één intern netwerk.
- 30 expliciete runner-GETs; afzonderlijk maximaal 109 operatoraanvragen.
- Operator: preflight 18, installatie 30, dispatchcontrole 15, dispatch 1,
  polling 20, sluiten 15 en onafhankelijk teruglezen 10.
- Sluiten en teruglezen behouden samen 25 gereserveerde plaatsen. Onzekere
  aanvragen worden niet teruggeboekt. Eén disable-PUT, maximaal drie
  verificatie-GETs; geen herhaalde dispatch of automatische verlenging.
- Installatie verandert exact de 22 gebonden paden in de bestaande private
  bewijsrepository. Andere private bestanden blijven gelijk.
- Bewijs blijft 90 dagen privé; maximaal twee beperkte artifacts. Geen nieuwe
  credentials, bredere rechten, betaald verbruik of hosted Supabase.

De private broncommit, repositoryzichtbaarheid, 90-dagenretentie, eerdere
uitgeschakelde workflows en ongebruikte nieuwe poging worden pas tijdens de
afzonderlijk toegestane preflight opnieuw werkelijk gecontroleerd. Zonder nieuw
expliciet akkoord weigert de operator vóór credentialgebruik.

Interne Auth-SQL, volledige WAL-dekking en native interne HTTP-aantallen blijven
gedeeltelijk onbekend. Een succesvolle uitkomst is hoogstens
`OBSERVATIONS_ONLY`; ontbrekend bewijs blijft `INCOMPLETE`. Dit bewijst geen
app-RLS, huidige database-integratie, volledige 6E-11-PASS of telefoongereedheid.
De latere hosted grens 2.349 blijft ongewijzigd.

Geen main-merge, Pages-release, productie, echte leden, externe AI of kosten.
