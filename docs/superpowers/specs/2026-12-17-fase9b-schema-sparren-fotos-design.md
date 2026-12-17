# Fase 9B: schema- en voedingsbouwer, privé sparren met Youri AI, foto's beoordelen

Lokale staging-app (`_offline/phase6e_server_v1`), zelfde opbouw als fase 9A (coach_v1 + owner_v1).
Youri: "Hoe ziet het eruit waar ik een trainingsschema maak, voedingsschema maak, het plan kan bewerken van een lid … kan ik samen met Youri AI sparren … zonder dat een klant dit ziet … een klant moet foto's kunnen sturen die ik kan beoordelen … maak het. … wil iets meer website design zien terug komen."
Hij koos "maak het": geen vragenronde; de keuzes hieronder zijn mijn calls.

## Doelen
1. In het PT-dossier een tab **Schema**: trainingsschema (dagen → oefeningen met sets, herhalingen, rust, gewicht/notitie) en voedingsschema (doel kcal/eiwit, maaltijden → onderdelen met hoeveelheid, kcal, eiwit) maken en bewerken. Opslaan als **concept** (alleen Youri ziet het) of **Publiceren** (klant ziet het in de app). Vorige gepubliceerde versies blijven bewaard.
2. Tab **Youri AI**: privé gesprek per klant. Youri stelt een vraag; Youri AI antwoordt met tips op basis van het dossier en kan een conceptschema maken dat in de bouwer komt. De klant ziet hier nooit iets van.
3. Klant: kaart **Van je coach** in de app (alleen bij actieve Personal Coaching): het gepubliceerde schema lezen en **foto's sturen** (met korte notitie). Youri ziet ze in tab **Foto's**, beoordeelt ze (status "Bekeken" + reactie); de klant ziet die reactie.
4. Eigenaar-menu in websitestijl: Zilla Slab-koppen, Figtree-tekst, fjordband met schuine "piste" bovenaan elke pagina, ronde knoppen, logo.

## Niet-doelen
- Geen echt taalmodel (afspraak: geen echte AI-aanroepen of sleutels lokaal). Youri AI werkt hier met vaste regels, en zegt dat ook.
- Het gepubliceerde schema vervangt lokaal niet het bestaande registratieschema van de klant (dat strikte demo-model heeft 2 oefeningen per dag en vaste voedingsonderdelen). Koppeling komt bij de overstap (9D).
- Geen agenda (9C), geen migratie (9D).

## Regels
- Privacy-keuze A blijft: alles per klant alleen bij actieve PT **en** toestemming. Zonder toestemming: schema maken mag (het is Youri's eigen werk), maar sparren gebruikt dan geen klantgegevens, en foto's sturen/bekijken kan niet.
- Stoppen PT of toestemming: klant kan geen foto's meer sturen; Youri kan bestaande foto's niet meer openen.
- Conceptschema en gesprek staan alleen in Youri's eigen coach-document; geen enkele leden-operatie geeft ze terug (test).
- Foto's: jpeg/png/webp, in de browser verkleind tot ≤ 120 KB, opgeslagen in de lokale database (eigen tabel). Getoond als blob, geen openbare link.

## Aanpak (gekozen, mijn call)
- **A. Vrij coachschema in coach_v1 (gekozen).** Eigen eenvoudig formaat, snel te bouwen, helemaal vrij voor Youri. Kost: lokaal nog niet gekoppeld aan de registratie.
- B. Binnen het bestaande strikte plan-model blijven (alleen wisselen binnen 10 oefeningen/8 voedingsmiddelen). Afgewezen: voelt niet als "een schema maken".
- C. Het planmodel van de app ombouwen naar een vrij formaat. Afgewezen voor nu: groot en raakt de hele registratie; hoort bij 9D.

## Overgelaten aan de bouwer
Exacte limieten (max dagen 7, oefeningen per dag 12, maaltijden 8, onderdelen per maaltijd 12, berichten 100 per klant, foto's 60 per klant), teksten, opmaak.
