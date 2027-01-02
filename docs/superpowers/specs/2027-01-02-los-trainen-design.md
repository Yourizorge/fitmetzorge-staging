# Los trainen per dag + dagdoelen naar Voortgang (Youri 2027-01-02)

Vraag: "Dagdoelen bij voortgang niet bij trainingsschema" en "op de dag klikt en dan oefeningen in kan vullen die je gedaan hebt ... niet perse een schema".

- Dagdoelenkaart: weg van Trainen, op Voortgang onder de weekreeks. De editor blijft op Herstel.
- Dagenbalk op Trainen staat er altijd (ook zonder schema en zonder vaste dagen), met knop Vorige week / Deze week.
- Tik op een dag: de schematraining van die dag plus de kaart "Losse training". Vandaag en 7 dagen terug invullen, nooit vooruit.
- Oefening toevoegen: de bestaande kiezer (coach.js). Per set kg en herhalingen (seconden bij vasthouden, geen kg bij lichaamsgewicht), afvinken = opslaan.
- Opslag: bestaande `member_set` met sleutel `los:<dag>:<n>:<set>` + `exercise`; afronden is `member_workout_done` met `los:<dag>`. Telt voor historie, records, vorige keer en de weekreeks (ook een dag van eerder). De laatste losse set weg = ook niet meer afgerond.
- Nog niet opgeslagen regels staan alleen in het geheugen van de pagina (geen gezondheidsgegevens in localStorage).

Overwogen: een eigen opslag voor losse trainingen (dubbel werk in records, historie en weekoverzicht) en een losse pagina (Youri wil op de dag tikken). Gekozen: bestaande sets op het Trainenscherm.
