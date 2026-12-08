# Gegevensbeheer — lokale metadata-voorbereiding

Status: **OFFLINE CONTRACT TESTED / NOT CONNECTED TO ACCOUNT EXPORT OR DELETE**.
Geen bestaande account-, chat-, analyse- of retentieregel veranderd.

De nieuwe `parallel_data_v1/request_plan.cjs` laat een toekomstige caller expliciet
kiezen welke eigen bronnen in een exportaanvraag horen. Het resultaat is uitsluitend
een overzicht met bron-ID, versie, rijenaantal en bronhash; geen gegevensinhoud,
download, accountwijziging of verwijdering. Ontbrekend is apart van nul rijen.

`planExport(inventory, authority, categories, now)` accepteert alleen de expliciete
synthetische metadataformaten uit de tests. Actor en eigenaar moeten overeenkomen;
inventaris en sessie mogen niet verlopen zijn. Onbekende velden, privéchat/media,
gemengde eigenaren, ongeldige aantallen en dubbele bronnen worden geweigerd.
De categorieën zijn training, voeding, herstel, plannen en voorkeuren. Dit is geen
claim dat andere gegevens buiten een toekomstige volledige eigen-data-export vallen;
bestaande eigen chat-/analyse-export blijft een afzonderlijke, bestaande route.

`revalidate(plan, currentInventory, currentAuthority, now)` reconstrueert het hele
overzicht en weigert gewijzigde bronnen, versies, rechten of verval. Een aangeleverde
hash of een zelf ingesteld succesveld geldt niet als bewijs. Zelfs na geldige
hercontrole blijven `execution_allowed=false` en `download_available=false`.

Deze objectcontroles zijn **geen authentieke serverautorisatie**. Een browser kan
synthetische invoer fabriceren. Voor echte aansluiting zijn een servergeselecteerde
broninventaris, actor/sessiecontrole, eigen RLS, authentieke bronversies en een
aparte veilige export-/downloadroute noodzakelijk. Geen nieuwe database-, Auth-,
Storage- of HTTP-route is toegevoegd.

## Verwijdering blijft afzonderlijk

Het overzicht noemt expliciet de nog ontbrekende onderdelen: bewaarbeleid per doel,
uitzonderingen, herauthenticatie, sessie-intrekking, exacte database-/opslagscope en
herhaalbare verwijdering met nameting. Geen verwijderknop of uitvoerfunctie bestaat
in dit contract. De 30 dagen uit O5 en 90 dagen uit bestaande AI-contracten worden
niet als algemene accountretentie toegepast. Bronverval veroorzaakt geen deletion.

## Tests en herstel

13 lokale Node-tests PASS: eigen bronnen, lege/ontbrekende categorie, verkeerde
actor/rij-eigenaar, exacte vervaldatum, ingetrokken autoriteit, ongeldige klok,
onbekende/private velden, nul/null, selectie, ontbrekend bewaarbeleid, gewijzigde
bron/autoriteit, verval na preview, vervalste preview en NL/EN/DE-uitleg.

Uitvoering: `node --test _offline/phase6e_server_v1/parallel_data_v1/request_plan.test.cjs`.
Geen actuele PG/Auth-, RLS- of browseruitvoering. Er is geen duurzame toestand
veranderd; de adapter is niet gemount in de app. Terugnemen bestaat uit het niet
aansluiten van deze nieuwe module; bestaande runtime/frozen bronnen blijven intact.

Bronnen: MASTER_BUILD_PLAN account/privacy en Phase7; ARCHITECTURE central own-data
routes en afzonderlijk deletioncontract. Geen juridisch advies of deskundige
validatie afgeleid. Productie, echte ledengegevens en externe AI blijven buiten scope.
