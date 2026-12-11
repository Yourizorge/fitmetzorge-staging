# Aanmelden terwijl de eerste toegangscontrole nog loopt

De volledige tweede core-browserreeks legde een echte race bloot: de eerste
`DOMContentLoaded`-refresh kreeg pas een 401 terug nadat het loginformulier al
beschikbaar was. De oorspronkelijke sessievergrendeling wiste daardoor de
zojuist ingevoerde velden. De screenshot staat in de behouden lokale run
`core-final-bound-b/failure-2.png`. De testdeadline is niet verhoogd.

## Correctie

`startup_access.js` wordt alleen in de bestaande opt-in productcompositie
geladen, na UI/queue en vóór DOMContentLoaded. Er is geen nieuwe authroute.

- E-mail, wachtwoord en submit wachten op de oorspronkelijke eerste controle.
  Een duidelijke status legt dat uit; de oorspronkelijke GET blijft de enige GET.
- **Onderbreken en aanmelden** blijft bereikbaar met toetsenbord en aanraking.
  Die expliciete handeling invalideert alleen de lokale sessiegeneratie en maakt
  het formulier beschikbaar. Geen login-, logout-, database- of applicatiewrite.
- Een late 200, 401 of transportfout kan daarna geen getypte invoer of inmiddels
  aangemelde andere actor vervangen. Bestaande epoch-/queuecontroles blijven
  leidend; er wordt geen browserrol als serverautoriteit ingevoerd.
- Na slagen, falen, onderbreken of een nieuwere authhandeling verdwijnen de
  tijdelijke status en knop uit de DOM. De oorspronkelijke loginbutton blijft
  als enige formbutton over; er is geen herinschakellus of automatische retry.
- De oorspronkelijke fout blijft behouden als rapportage of paint zelf faalt.
  De module neemt geen busy/authflags van een nieuwere authhandeling over.

Onderbreken annuleert het reeds gestarte transport **niet** en bewijst niets
over serverafsluiting. Het voorkomt uitsluitend verouderde lokale adoptie.
Een eventuele echte transportdeadline/afsluiting moet later binnen de
afzonderlijke server- en budgetvoorwaarden worden bewezen.

## Verificatie

De 16 lokale startup-tests gebruiken de oorspronkelijke UI-/queuecode met
deferred fetch-doubles. De 20 bestaande authformulierregressies blijven apart
herkenbaar in de gezamenlijke testselectie. NL/EN/DE-teksten, geen dubbele
initialisatie, ingetrokken ownership, late antwoorden, typed-inputbehoud en
behouden primaire fouten worden daar getest.

De nieuwe browsermatrix stuurt de bestaande synthetische loopbackserver en
houdt precies de eerste toegangsrespons vast. Vier gevallen: wachten op 401,
expliciet onderbreken vóór late 401, onderbreken vóór late bestaande-account-200,
en transportfout. Controle op mobiel/desktop en licht/donker; initiële UI-taal
is Nederlands. De drie talen na aanmelding worden in de volledige corematrix
gecontroleerd; geen claim van taalkeuze vóór de opstartcontrole.

Definitieve aantallen, bronhashes en oorspronkelijke lokale outputs staan in
`CORE_APP_PARALLEL_RECEIPT_20261211.json`. De fouten en tussenruns blijven intact.
Alle HTTP/Auth en opslag in deze browserpreview zijn gesimuleerd/procesgeheugen.
Geen echte PG/Auth- of hosted proef, duurzame backendclaim of fysieke telefoontest.
