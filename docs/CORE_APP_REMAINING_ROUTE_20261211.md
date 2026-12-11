# Concrete route vanuit de huidige kernapp

Dit is een uitvoeringsvolgorde bij het huidige grotere afbouwpakket, geen nieuwe
productaudit of heropening van geaccepteerde besluiten. De oorspronkelijke
masterplanhistorie blijft in `MASTERPLAN_REMAINING_EXECUTABLE_20261203.md`.
Latere geaccepteerde contracten gaan voor op oudere open-keuzelijsten.

## Huidige gebruikershandelingen en volgende integratiestap

| Onderdeel | Wat in de bestaande kandidaat beschikbaar is | Wat nog nodig is |
|---|---|---|
| Aanmelding en accountscheiding | Loginformulier, rollen, workspacekeuze, sessie-/foutafhandeling; nieuw herstel van vertraagde opstartcontrole | De actuele kandidaat met echte vierrollen-Auth en sessie-intrekking opnieuw brongebonden toelaten |
| Training | Oorspronkelijke sessiesnapshot, afzonderlijke waarden, expliciet afronden, terug naar Vandaag, oefeningshistorie | De afgebakende registratie12-consumer met echte endpoint/context-, meet- en cleanupproviders uitvoeren; Package21 blijft uit |
| Zelfstandig plan | Bestaande intake, voorkeuren, catalogusgebonden bewerking, bevestigen en afzonderlijk toepassen | Duurzame bronversies, RLS en conflicten op dezelfde toegelaten serverkandidaat |
| Trainerroute | Minimale bevoegde projectie, lidbevestiging, trainergoedkeuring, blokkeren, afzonderlijke toepassing en herstelflow | Echte trainerrelatie-/sessieautoriteit, duurzame audit en beide accounts in één bewezen serverketen |
| Voeding | Bestaande cataloguszoek-/keuze-/portie-/momentbediening en versiegebonden voorstelreview | Duurzame integratie van de geaccepteerde bronnen; geen ongeaccepteerde volledige dagregistratie of caloriebeleid inschakelen |
| Herstel en Vandaag | Versiegebonden registraties, feiten, historie, correcties en bestaande signalen | Duurzame bron-/voorstelinvalidatie en geaccepteerde check-in-/outboxregels servermatig bewijzen |
| Foutbediening | Geen succes op alleen HTTP 200; exacte readback, dezelfde aanvraag, read-only resultaat ophalen, expliciet heraanmelden | Dezelfde garanties testen bij echte transactionele commits, sessieverloop en transportverlies |
| Badges, reeks en kast | Geaccepteerde synthetische beloningsregels en UI bestaan; geen nieuwe regels nodig | Authentieke registratie-/schema-aanmaakbronnen en duurzame ontdubbeling aansluiten |
| Free/Pro/AI en proefperiode | Bestaande status-/toestemmings-/voorkeurprojecties, ontbrekende bron expliciet | Betrouwbare serverstatus en geautoriseerde entitlementbron; betalingen niet zonder afzonderlijke besluit-/integratiegrens |
| Export/verwijdering | Begrensde synthetische inventaris-/aanvraagvoorbereiding | Gevalideerde bewaartermijnen/uitzonderingen, echte rechten en gecontroleerde serveruitvoering; geen destructieve actie uit deze preview |
| Wearables, hardlopen, media en sociaal | Alleen de eerder vastgelegde afzonderlijke interfaces/voorbereiding waar aanwezig | Eigen integratie-, account-, kwaliteits-, privacy- en inhoudelijke voorwaarden; geen claim van echte koppeling of analyse |

Niet iedere regel is met dit pakket opnieuw getest of opnieuw gebouwd. De
definitieve receipt beschrijft exact welke nieuwe code en regressies nu zijn
uitgevoerd. Een werkende geheugensimulatie is geen duurzame serverintegratie.

## Eerstvolgende serverketen, zonder achterdeur

1. De oorspronkelijke Store-read/write-transacties zijn lokaal aangesloten;
   zie `REGISTRATION12_STORE_TRANSACTIONS_20261211.md`. De volgende codekoppeling
   was oorspronkelijke connectieprovenance aan de handle-verifiers. Ook die
   target/observer-codekoppeling is nu gebouwd en lokaal getest; zie
   `REGISTRATION12_TARGET_ENDPOINT_20261211.md`. Authentieke actuele
   endpoint-/driver-/admission/readback en afgedwongen deadlines blijven verplicht.
2. De bestaande registratie12-consumer gebruikt nu die oorspronkelijke
   transactiecode in de loopbacktests. Echte uitvoering, oorspronkelijke
   call-ID's, meetparen en deletebewijs blijven afzonderlijk nodig.
   Geen achteraf gereconstrueerde receipts.
3. Observerafsluiting, subject-delete-observer, Auth-writes, beschermde controles,
   WAL en volledige fout-/cleanupreserve sluiten. De 455/495-SQL-deelprojectie
   is geen volledige bovengrens; ongeplande targets en providerkosten zijn
   onbekend, niet nul. De latere grens 2.349 blijft ongewijzigd.
4. Alleen een volledig concreet bron-/kostenvoorstel kan een **nieuwe** begrensde
   private uitvoering krijgen. Eerdere eenmalige pogingen blijven verbruikt.
   Dit afbouwpakket start geen PG/Auth-, CI- of hosted poging.
5. Na daadwerkelijke toegelaten integratie eerst de minimale registratie12-slice
   en de afgesproken ownergrens. Pakketten12–20 niet als bulk live maken.

De UI blijft ondertussen gereed voor gerichte fout-/behoudcontroles. Geen
owneracceptatie of freeze, servertoelating of percentage 'app klaar' wordt
uit lokale testaantallen afgeleid. `READY=false` zolang een harde poort openstaat.
