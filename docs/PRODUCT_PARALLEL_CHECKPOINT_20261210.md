# Parallel product- en registratievoorbereiding — 10 december 2026

Status: **LOCAL SYNTHETIC PASS / INTEGRATION-PENDING. READY=false.**

Er is in twee sporen gewerkt: Main aan de registratiehost en een hergebruikte
agent aan de bestaande appbediening. Extra agentcapaciteit was niet beschikbaar;
er zijn geen nieuwe chats of andere repositories gebruikt om dat te omzeilen.
De stagingapp is nog niet klaar voor een volledige ownertelefoontest.

## Wat een lid nu extra kan

| Handeling in de bestaande lokale appkandidaat | Resultaat |
|---|---|
| Een bevestigd terugzetvoorstel waarvan teruglezen mislukte opnieuw controleren | Alleen een GET; het exacte oorspronkelijke voorstel wordt gecontroleerd. Geen tweede terugzetactie of automatische goedkeuring. |
| Een bevestigde toepassing waarvan teruglezen mislukte opnieuw controleren | Alleen een GET; oorspronkelijke bron-, goedkeurings- en versiegegevens moeten overeenkomen. Daarna bewust de opgeslagen versie in historie openen. |
| Invoer wijzigen terwijl de herstel-GET onderweg is | Nieuwe invoer en de huidige weergave blijven staan. De late response mag die niet overschrijven. |

Route A behoudt lidacceptatie, trainergoedkeuring en afzonderlijk toepassen.
Route B behoudt lidbevestiging en afzonderlijke activering. Een onbekende POST-
uitkomst blijft de bestaande expliciete idempotente herhaalroute gebruiken;
dat is een andere toestand dan een bevestigde POST met mislukte teruglezing.
De herstelbinding bestaat alleen binnen de huidige pagina en is geen duurzame
wachtrij. HTTP/Auth en opslag in de browserpreview zijn gesimuleerd/process-memory.

Zie [terugzetherstel](PRODUCT_RESTORE_REVIEW_20261210.md) en
[toepasherstel](PRODUCT_APPLY_RECOVERY_20261210.md) voor de precieze bestanden,
foutpaden, oorspronkelijke receipts en bronhashes.

## Wat technisch nieuw is gebouwd

De bestaande registratie12-B-consumer krijgt vijf opt-in voorbereidingsmodules:
begrensd openen/sluiten van de eigen HTTP-server, een Auth-aanvragenteller,
inspectie van exacte eigen loopback-endpoints, een onafhankelijke read-only
sampler en controle van de oorspronkelijke SQL-paden. De sampler bindt aan
de exacte bestaande query, bronversies, run- en sample-ID en afzonderlijke
opslag/teruglezing. Onvolledige afsluiting of bewijsopslag blijft INCOMPLETE.

De sockettest gebruikt de bestaande consumer/handlers, met expliciete Auth-,
database- en toelatingsdoubles. Geen echte PostgreSQL- of Auth-uitvoering vond
in deze ronde plaats. De modules zijn niet in de app of een runner gemount.
Details: [registratievoorbereiding](REGISTRATION12_HOST_PREPARATION_20261210.md).

## Gecontroleerd bewijs — niet optellen tot een apppercentage

| Afzonderlijke selectie | Uitkomst | Bewijsscope |
|---|---:|---|
| Gezamenlijke gerichte UI-/contracttests | 455 PASS | Definitieve lokale UI-bron; onder andere herstel, historie, navigatie, voeding en rewards |
| Nieuwe terugzetherstel-browserroute | 672 PASS | 12 combinaties NL/EN/DE × licht/donker × 390/1440 px |
| Bestaande terugzet-browserregressie | 504 PASS | Zes bestaande combinaties, beide routes en oorspronkelijke replay |
| Nieuwe toepasherstel-browserroute | 540 PASS | Dezelfde 12 taal/thema/formaatcombinaties |
| Bestaande toepas-browserregressie | 408 PASS | Zes bestaande combinaties, conflicten en versiebehoud |
| Nieuwe hostvoorbereiding | 57 PASS | HTTP-lifecycle, Auth-teller, bestaande consumer met doubles, binding en scoped samples |
| Bestaande consumer / cleanupguard / bootstrap / protocol | 29 / 14 / 25 / 25 PASS | Afzonderlijke lokale regressies; geen nieuwe private proef |

Overlap is aanwezig; de aantallen worden niet bij elkaar opgeteld. De finale
browserreceipts hebben gelijke bronhashes vóór en na uitvoering; Main heeft die
opnieuw tegen de werkboom gecontroleerd. De twee r2-browserruns bevatten geen
externe requests of page exceptions. Dit zijn geëmuleerde browserformaten,
geen fysieke ownertelefoontest of deskundige beoordeling.

De restore late-inputregressie reproduceerde eerst drie fouten; die rode run
en alle r1-receipts blijven bewaard. R2 sluit juist dat gat. De afzonderlijke
bronreview van de host vond vier punten die zijn hersteld en gericht getest.
Een mislukte teststart via de Windows Store-pythonalias van de reviewer telt
niet als PASS; Main gebruikte de reeds beschikbare gepinde Python-runtime.

De [gezamenlijke receipt](PRODUCT_PARALLEL_CHECKPOINT_RECEIPT_20261210.json)
bindt de uitvoer, bronhashes en oorspronkelijke lokale bewijsbestanden.

## Echte uitvoering en resterende grenzen

De eerdere [private cleanup-proef](GUARDED_CLEANUP_EXECUTION_20261210.md),
[run48591742805](https://github.com/Yourizorge/fitmetzorge-staging-evidence/actions/runs/48591742805),
blijft **OBSERVATIONS_ONLY**. Die toegestane poging is verbruikt en de workflow
uitgeschakeld. Zij bewijst haar eigen vierrollen-/dependencycleanup; niet de
actuele volledige appcompositie, alle Auth-tabellen of volledige WAL-dekking.
Er is in deze voortzetting geen nieuwe private dispatch uitgevoerd.

Voor de echte registratieaansluiting ontbreken nog concreet:

1. De geselecteerde Auth-route en native PG-route aan dezelfde eigen bootstrap
   binden, inclusief loopback-, certificaat-, hostname- en projectidentiteit.
   Alleen Docker-inspectie bewijst geen werkende of veilige verbinding.
2. De originele onafhankelijke Auth-, terminal-, state- en IO/WAL-witnesses en
   volledige workspace-/subjectcleanup aansluiten. De nieuwe sampler of een
   geslaagde driver-close vervangt die niet.
3. Het complete uitvoeringsregister met alle inrichting, observatie, Auth,
   cleanup en afsluitreserves afronden. Het huidige **deel**totaal is 29 Auth-
   aanvragen en afzonderlijk 155 expliciete SQL-dispatches. Interne SQL/WAL,
   startup en cleanupreserve zijn nog onbekend. Dit is geen toegelaten maximum.
4. Pas met een exact gebonden volledige kandidaat en gerichte lokale/CI-
   toelating kan de benodigde nieuwe eenmalige uitvoeringsbeslissing worden
   voorgelegd. De oude poging en het oude 21-aanvragenbudget worden niet heropend.

Een volledig werkende actuele PG/Auth-appintegratie, duurzame opslag na opnieuw
inloggen, de volledige 6E-11-keten en hosted release zijn daarom nog niet bewezen.
De toekomstige releasevolgorde blijft eerst 6E-11 en de vereiste review, daarna
minimale registratie12 en afzonderlijke slices; Package21 blijft uit.

## Commits, behoud en publicatie

- `c599d88a7f8970b750957ced254197ef254e0259`: eerste terugzetherstel.
- `50a03b7fcc5ea6b6acc283c3a77695e597416e27`: registratiehost, 57 lokale tests
  en expliciete integratie-/kostenbeperkingen.
- `45ed098483b8eddb879818ed43bc27e231b81016`: toepasherstel en de
  late-inputcorrectie, met gezamenlijke eindbrontests en beide rapporten.
- Het afzonderlijke afsluitende documentatiecheckpoint legt dit rapport,
  de gezamenlijke receipt en het actuele register vast.

Alleen `product-parallel-next` wordt gepusht. `main` blijft
`bae5b525202dc83ac0f1f7e7cb7ee6e55bcbd050`; geen merge of Pages-runtimepublicatie.
De behoudsmeting controleert de 152 runtime-assets in beide stagingwerkbomen,
de vijf oorspronkelijke wijzigingen/status, 40 historische receipts en de
eerder uitgevoerde kandidaatmanifesten. Geen schoonmaak/reset of force-push.
De finale behoudsreceipt is afzonderlijk opgeslagen als
`supabase/.temp/product-continuation-20261203/parallel-final-preservation-20261210.json`:
152/152 assets per werkboom, vijf oorspronkelijke wijzigingen/status,
40 historische receipts en alle vier eerder uitgevoerde kandidaatmanifesten
ongewijzigd. Dit is lokale behoudscontrole, geen nieuwe HTTP-afschermingsproef.

Geen hosted Supabase/JIT/migration/Auth/fixturecleanup, echte ledengegevens,
nieuwe kosten, APPFMZ, website, JARVIS, owneracceptatie of freeze.

External AI calls/cost: **0 / EUR 0.00**. Real-member AI enabled: **NO**.
Production touched: **NO**.
