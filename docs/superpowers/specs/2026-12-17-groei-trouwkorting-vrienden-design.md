# Groei: loyaliteitskorting en vrienden uitnodigen (fase 7, lokaal)

Datum: 17 december 2026 · Werkmap: `staging-werk/samen` (branch `claude/staging-samen`),
code in `_offline/phase6e_server_v1`. Alleen lokaal, synthetische testdata, geen echte
betalingen, geen echte e-mail.

## Waarom

Youri wil leden belonen die **echt trainen en blijven**, en wil dat bestaande leden nieuwe
leden meenemen. Het moet volledig automatisch gaan: handmatig goedkeuren kost Youri te
veel tijd. De beloning moet eerlijk zijn: niet te verdienen door alleen te betalen of door
nep-trainingen in te voeren.

Dit vervangt in het masterplan (`docs/MASTER_BUILD_PLAN.md`, "Qualified Goal Rewards")
de doelbeloning "1 maand Youri AI bij een behaald hoofddoel". Bring a Friend blijft, met
de regels uit het masterplan (server-side, max 2 per maand, geen misbruik).

## Besluiten van Youri (17 december 2026)

1. **Loyaliteitskorting in plaats van doelbeloning**, automatisch, zonder goedkeuring:
   - na **2** trainingsmaanden: **25% korting** op de volgende maand;
   - na **6** trainingsmaanden: **50% korting** op één maand;
   - na **12** trainingsmaanden: **1 maand gratis**.
2. **Een maand telt alleen als iemand echt traint: in minstens 3 van de 4 weken.**
3. Handmatig goedkeuren door Youri: nee (te veel tijd).

## Mijn voorstellen (calls van Claude, door Youri te controleren)

- **Wat telt als "getraind" in een week:** minstens één afgeronde training in die week,
  op de server vastgelegd (zie Trainingslogboek). Eén training per kalenderdag telt.
  Een training telt pas met minstens 3 afgeronde sets.
- **Wat is een trainingsmaand:** opeenvolgende blokken van 28 dagen (4 weken), te rekenen
  vanaf de eerste betaalde dag van het abonnement (Pro of Youri AI). Een blok telt als in
  minstens 3 van de 4 weken getraind is. Blokken hoeven niet aaneengesloten "goed" te zijn:
  het aantal goede blokken telt op (2, 6, 12). Proef en gratis tellen niet mee.
- **Waarop de korting komt:** eenmalig op de eerstvolgende factuur van het eigen
  abonnement (Pro € 9,99 of Youri AI € 19,99), als kortingscode die één keer geldt.
  Dit sluit aan op de bestaande kortingscodes in het abonnementsdeel (`billing_v1`).
  Korting stapelt niet met een andere korting op dezelfde factuur: een tweede beloning
  schuift door naar de factuur daarna.
- **Gratis gebruikers en proef:** krijgen geen loyaliteitskorting (niets om korting op te geven);
  hun route naar Youri AI is vrienden uitnodigen en de proefperiode.
- **Opzeggen en terugkomen:** al verdiende trainingsmaanden blijven staan; elke trap wordt
  maar één keer gegeven per lid.
- **Wat het lid ziet:** in Instellingen > Abonnement een kaartje "Loyaliteitskorting" met de
  voortgang: "3 van 6 trainingsmaanden · nog 3 tot 50% korting" en hoe deze maand ervoor
  staat ("2 van 4 weken getraind"). Een melding in de app als een korting verdiend is.
- **Wat Youri ziet:** in Beheer > Abonnementen een lijst "Beloningen" (wie, welke,
  wanneer, op welke factuur). Youri kan een beloning intrekken als hij misbruik ziet.

### Vrienden uitnodigen (voorstel, zoals eerder aan Youri voorgelegd)

- In Instellingen staat **"Nodig een vriend uit"** met een persoonlijke code (6 tekens,
  zonder verwarrende tekens als 0/O, 1/I) en een deelknop met een link waarin de code zit.
- Een nieuw lid vult de code in bij de intake: "Heb je een code van een vriend?"
  (vooraf ingevuld als het via de link binnenkwam).
- De uitnodiging is **geldig** als binnen 30 dagen na het invullen:
  het account nieuw is (nooit eerder abonnement, proef of code gebruikt), de intake af is,
  en de eerste training in het trainingslogboek staat.
- Dan krijgen **beiden 14 dagen Youri AI**:
  - wie gratis of in proef zit: 14 dagen toegang, ná de lopende proef of bonus
    (dagen gaan nooit verloren);
  - wie al betaalt voor Youri AI: in plaats daarvan 50% korting op de volgende maand
    (een lopend abonnement heeft geen einde om dagen achter te zetten);
  - wie Pro betaalt: 14 dagen Youri AI erbovenop, Pro loopt gewoon door.
- Maximaal **2 beloonde uitnodigingen per kalendermaand** per lid. Een derde vriend krijgt
  zijn eigen 14 dagen wel, de uitnodiger niet.
- Geblokkeerd: jezelf uitnodigen, een code invullen op een bestaand account, een tweede
  code op hetzelfde account, de code wijzigen achteraf, alles wat alleen de telefoon zegt.

## Trainingslogboek (nieuw, nodig voor beide)

De app bewaart nu geen betrouwbare trainingsgeschiedenis: trainingen hebben een testklok
of een datum die de telefoon opgeeft. Daarom komt er een **eigen logboek waarin alleen de
server het tijdstip zet**.

- Vastgelegd na een geslaagde afronding van een training via de bestaande acties
  (`finish_workout`, `finish12`, en de Youri AI-dagregistratie `youri_day_register`), in de
  lokale front (`durable_local_front.cjs`, naast de bestaande `rewards.after`-haak).
- Per regel: lid, servertijd, bron, aantal afgeronde sets. Alleen toevoegen, nooit wijzigen.
- Eén regel per lid per kalenderdag telt mee (Nederlandse tijd); minder dan 3 sets telt niet.
- Bewaard in de lokale PostgreSQL, net als Geld en Abonnementen.

## Aanpakken

- **A. Eigen onderdeel "Groei" (gekozen, voorstel van Claude; Youri reageerde met de
  loyaliteitskorting-invulling).** Eigen module `growth_v1` met opslag in de lokale database
  (zelfde opbouw als `geld_v1`/`billing_v1`: Node-service, Python-opslag via de private
  pijp met tag `{"growth":1}`), met trainingslogboek, codes, uitnodigingen en beloningen.
  Een beloning wordt een kortingscode of toegang via het abonnementsdeel.
  Overzichtelijk en apart te testen.
- B. Alles in het abonnementsdeel stoppen: minder bestanden, maar dat deel wordt groot.
- C. Alleen de Youri AI-dagregistratie gebruiken: minst werk, maar de datum komt van de
  telefoon; niet eerlijk genoeg.

## Grenzen

- Niets aan productie (APPFMZ / Supabase) en geen echte Stripe: alleen de bestaande
  nep-Stripe in `billing_v1`.
- Alles server-side berekend; de app toont alleen.
- Geen nieuwe externe diensten, geen echte e-mail, geen echte AI.
- Teksten in het Nederlands, in de toon van Youri; fjord-huisstijl voor de nieuwe kaartjes.

## Na de bouwer-check (calls van Claude)

- **Ritme van de blokken:** blokken van 28 dagen lopen door vanaf de allereerste betaalde
  dag, ook na opzeggen en terugkomen. Alleen blokken die helemaal binnen betaalde tijd
  vallen tellen. Wisselen tussen Pro en Youri AI of maand en jaar verandert niets aan de telling.
  Opslag: de betaalde periodes per lid (niet alleen de eerste betaaldag).
- **Een verdiende korting wacht** tot de eerstvolgende factuur zonder andere korting;
  hij vervalt niet en blijft staan na opzeggen. Bij een lopende korting voor meerdere maanden
  of "voor altijd" wacht hij tot die afgelopen is.
- **Intrekken** kan alleen bij een nog niet gebruikte beloning; die trap is daarna niet
  opnieuw te verdienen; de trainingsmaanden blijven staan. Intrekken wordt als extra regel
  vastgelegd (niets wordt gewist).
- **Sets:** het aantal afgeronde sets komt van de telefoon; alleen het tijdstip zet de
  server. Eén training per dag en minimaal 3 sets maken nep-invoer onaantrekkelijk genoeg.
  Geen vergelijking met het trainingsplan.

## Antwoorden van Youri (17 december 2026)

1. **Jaarabonnement:** in plaats van korting krijgen ze gratis dagen achter hun jaar:
   na 2 trainingsmaanden 7 dagen, na 6 maanden 14 dagen, na 12 maanden 1 maand (28 dagen).
2. **Na het eerste jaar:** de reeks 25% / 50% / gratis geldt één keer (trainingsmaand 2, 6
   en 12). Daarna geeft **elke 6 trainingsmaanden 25% korting** op één maand
   (trainingsmaand 18, 24, 30, ...). Voor jaarleden: 7 gratis dagen.

## Aan de bouwer

Bestandsindeling, exacte namen, de vorm van de opslag en de manier waarop het
abonnementsdeel een "bonusperiode" en een "eenmalige korting" krijgt.
