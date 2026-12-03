# Voedingsplanbediening — vooraf vastgelegde controle

Uitgangspunt `4ce1bfc028ed0672f84acbab2c82bf85415ae8b4`, bestaande productbranch. Geaccepteerde 6E-17/18-productstructuur; conceptwaarden blijven synthetisch en niet deskundig gevalideerd. Geen nieuwe voedingsregel, calorieformule, live AI, database, Auth of integratierun.

De UI gebruikt reeds de bestaande serveracties `edit` met `nutrition_item`/`nutrition_portion`, gevolgd door afzonderlijke bevestiging en toepassing. De bestaande cohesion-preview wordt uitsluitend voor Route B op deze acties aangesloten; de oorspronkelijke domeinvalidators blijven leidend. Route A en andere fixtureprofielen krijgen geen uitbreiding.

Vóór definitieve browserverificatie zijn de volgende verwachtingen vastgelegd:

1. Rijst 200 g uit productversie 1 is een geplande hoeveelheid, geen gegeten hoeveelheid. Een voorstel toont apart het actieve en voorgestelde plan en ontvangen exacte voedingswaarden.
2. Een toegestane portie-/productwijziging gebruikt uitsluitend de bestaande catalogus en portiegrenzen. Kiezen van een alternatief wijzigt de ingevoerde hoeveelheid niet automatisch. Verkeerde stap of bereik blokkeert verzending of wordt door de bestaande bronvalidator afgewezen.
3. Controleren en annuleren maken geen schrijfaanvraag; invoer en focus blijven behouden. Andere onbewaarde velden worden niet stil weggegooid.
4. Een bevestigde fout behoudt invoer. Een onbekende uitkomst wordt niet als succes getoond en alleen dezelfde aanvraag kan expliciet opnieuw worden behandeld.
5. Een voorstel verandert het actieve plan niet. Lidbevestiging verandert het actieve plan evenmin. Route B heeft geen trainerstap. Pas afzonderlijk toepassen maakt een nieuwe versie.
6. Een eerdere passende versie herstellen maakt opnieuw een voorstel en vereist opnieuw bevestigen/toepassen. Oude historie, bronversies en eerdere registraties blijven exact behouden.
7. Een verboden allergeen, uitgesloten of onbekend product, verkeerde productversie, onvolledige bron, verlopen bron, verkeerde actor/werkruimte, ingetrokken toestemming, klacht of verouderde aanvraag geeft geen gedeeltelijke wijziging. Deze gevallen worden met de bestaande pure/fixturevalidator getest; geen echte accounts.
8. Ontvangen gegevens die niet bij de handeling horen bevestigen geen opslag; een verdwenen bevoegdheid heeft voorrang boven invoerbehoud. Er worden geen ontbrekende waarden aangevuld.
9. Browser: NL/EN/DE, licht/donker, telefoon-/desktopformaat, toetsenbord en geen horizontale overflow. Verversen/herlogin in dezelfde processimulatie is uitsluitend procesgeheugenbewijs.

Apparatuur-, database-, server- en fysieke owneracceptatie worden afzonderlijk gerapporteerd. De verbruikte private healthpoging blijft verbruikt; volledige 6E-11/PG17/Auth-toelating blijft open. Frozen bronnen, vijf oorspronkelijke wijzigingen en 152 publieke assets blijven beschermd.
