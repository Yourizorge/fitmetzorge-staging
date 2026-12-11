# Kernapp-afbouwpakket — doorlopende staginguitvoering

Owneropdracht: meerdere samenhangende masterplanonderdelen parallel afbouwen,
testen en herstellen. Basis d4cb890, bestaande product-parallel-next-werkboom.
De opdracht verruimt geen opgebruikte proef, hosted-, publicatie- of privacygrens.

| Werkstroom | Concrete uitkomst | Controle | Grens |
|---|---|---|---|
| Lid/trainerbesluiten | Exacte teruglezing van bevestigen, goedkeuren, afwijzen en blokkeren; geen succes op alleen HTTP 200 | Verkeerde bron, identiteit, versie, wijziging en ontbrekend antwoord; aparte toepassing behouden | Synthetische huidige productkandidaat |
| Samenhang kernapp | Volledige bestaande Route A/B-reizen met planbewerking, herstel, voorstel, toepassing en historie; fouten gericht herstellen | NL/EN/DE, licht/donker, mobiel/desktop; geen invoerverlies of dubbele verwerking | HTTP/Auth en opslag kunnen gesimuleerd zijn; expliciet vermelden |
| Eerste aanmelding | Initiële toegangscontrole mag het formulier niet wissen tijdens typen; veilig lokaal onderbreken blijft mogelijk | Vertraagde 401/200, transportfout en nieuwere accountsessie; geen automatische Auth-actie | Bestaande gesimuleerde login en oorspronkelijke epochcontrole |
| Oorspronkelijke serverbinding | Exacte backendidentiteit vóór doel-SQL en koppeling aan oorspronkelijke events voorbereiden | Lokale provider-/driverdoubles, negatieve binding- en lifecyclecontroles, kosten | Geen nieuwe echte PG/Auth/private/hosted proef |
| Afronding | Gescheiden bewijs, bijgewerkt integratieregister, logische productcommits en push | Bronhashes, oorspronkelijke wijzigingen/frozen/runtimebehoud | Geen mainmerge of Pages-wijziging |

Hoofdthread bouwt en integreert de appreis; de hergebruikte agent heeft alleen
nieuwe backend-bindingbestanden. Geen overlappende wijzigingen of extra subagents.
Na een concrete fout volgt oorzaak, gerichte correctie en passende hercontrole.
Na lokale voltooiing volgt het volgende onafhankelijk uitvoerbare onderdeel;
bij een echte externe grens blijft de concrete ontbrekende handeling vermeld.

Niet opnieuw bouwen: trainerzoeker, bestaande formulieren, timer, RIR/RPE,
conceptherstel, recent opgeleverde historie of beloningsregels.
Geen nieuwe medische normen, prijzen, privacy-/verwijderingsregels of
trainerbevoegdheden. Package 21 blijft uit.

Het volledige masterplan is pas klaar als ook echte serverintegratie,
vereiste inhoudelijke besluiten en owneracceptatie aantoonbaar afgerond zijn.
Een lokale technische PASS verandert die status niet.
