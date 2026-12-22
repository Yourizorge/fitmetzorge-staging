# PT-assistent — ontwerp (2026-12-22)

Youri: "bij pt klanten is t m'n assistent die eigenlijk alles al doet ik moet alles accepteren of dingen aanpassen als ik dat zeg".

## Wat het doet
Voor PT-klanten (billing source `personal_coaching`, actieve coach-relatie) maakt de AI **concepten voor Youri**. Niets gaat naar de klant zonder zijn klik.

Een concept ontstaat bij:
- een week-/maandcheck-in van de klant (`checkin_put` via `checkin_send`, sleutel `week:<ISO-week>`);
- een vraag van de klant in de chat met Youri (`member_chat_send`, sleutel `chat:<bericht-id>`; een nieuw concept voor dezelfde klant sluit het vorige open chatconcept, het nieuwe neemt alle onbeantwoorde vragen mee);
- de wekelijkse update: dinsdag 12:00 tot woensdag 12:00 (zelfde slot als de weekupdate) voor PT-klanten zonder concept voor die week (sleutel `week:<ISO-week>`, uit de cijfers).

Een concept bevat:
- `summary`: 2–3 zinnen voor Youri (Nederlands);
- `message`: concept-bericht aan de klant in Youri's toon (je-vorm, kort, warm, concreet), in de taal van de klant;
- `adjust`: 0–2 concept-aanpassingen van schema/voeding uit `bijsturen.voorstellen(..., {pt:true})` (`aan:'youri'`).

## Youri's knoppen (#eigenaar/week)
Bovenaan: "N concepten wachten". Per klant:
- bericht: **Versturen** (als Youri, via de member_chat_reply-route van member_v1), **Aanpassen** (tekst bewerken, dan versturen), **Weggooien**;
- aanpassing: **Accepteren** (wordt een gewoon open voorstel `ai_proposal` met `data.van='youri'`; het lid ziet "Voorstel van Youri" en tikt zelf "Ja, gebruiken"; het schema krijgt dan bron `trainer`) of **Weggooien**.

## Opslag
In het lid-document van member_v1 (`doc.assistent = {drafts:[...], cost:{month,micro}}`), met nieuwe store-ops met exact()-checks: `pt_draft_put`, `pt_draft_state`, `pt_cost`. Max 30 concepten (oudste afgehandelde eerst weg). Trekt het lid de AI-toestemming in, dan verdwijnen alle concepten.

## Rechten en privacy
- Alleen met toestemming voor AI-verwerking (`d.ai.consent`) én inzage-toestemming van de coach-relatie. Zonder AI-toestemming: geen concept, Youri ziet "Assistent staat uit: geen toestemming".
- Alle assistent-operaties zijn alleen voor de eigenaar (`owner_only`). Geen enkele lid-operatie geeft `doc.assistent` terug. Concepten staan nooit in localStorage (alleen in het geheugen van de pagina).
- Claude krijgt geen naam van de klant.

## Kosten
Op rekening van Youri (kosten geteld op het lid in billing, zoals de weekupdate; nooit van het AI-tegoed van het lid). Hetzelfde maandplafond als de weekupdate (`FMZ_WEEKUPDATE_MAX_EUR`, standaard 25): beide tellen elkaars kosten mee. Uit te zetten met `FMZ_PT_ASSISTENT=off`. Idempotent per sleutel: een tweede keer dezelfde check-in/vraag kost niets.

## Proef
Met de sim-provider (FMZ_PROEF_AI=sim) is er alleen in practice-modus een knop "Oefen: maak concept voor Sanne Proef". Die maakt (eenmalig) een nep PT-klant Sanne Proef met AI-toestemming, schema's, wat logs en een check-in, en daarna een concept. In productie (claude) bestaat Sanne niet.

## Meegenomen reviewpunten (2026-12-22)
1. PT-herkenning: PT = actieve coach-relatie OF een lopende Personal Coaching-grant (ook met AI-abonnement). Fout bij controleren = overslaan, nooit "geen PT" (weekupdate, bijsturen, duwtjes, assistent). De eerste-90-dagenkaart verschijnt niet bij PT-klanten.
2. Check-in: gewicht niet meer vooraf ingevuld ("Gewicht (kg, mag leeg)"); de server schreef al alleen een meting als er echt een waarde is.
3. AI-toestemming intrekken wist ook duwtjes-historie, en bij niet-PT-leden ook check-ins en de open check-in. Bij PT-klanten (of als dat niet vast te stellen is) blijven de check-ins: die horen bij de coaching met Youri.
4. Kosten: aparte maandteller `youriCost` per lid (op `youri_cost`), nooit gewist; weekupdate en assistent tellen samen tegen het plafond.
5. PT-klant zonder datadeling: tekst belooft niet meer dat Youri meekijkt; check-in wordt alleen bewaard, geen concept.
6. Push: een toestel hoort bij één lid (zelfde endpoint weg bij andere leden); bij uitloggen gaat het abonnement weg (server en browser); zonder geldig VAPID-subject (mailto:/https:) blijft push uit.
7. Te late check-in (na de dinsdag-update) wordt tot en met zaterdag nog bewaard, zonder tweede AI-update.
10. Ledenoverzicht: klant met check-in-instelling uit staat niet meer oranje op "check-in niet ingevuld".
