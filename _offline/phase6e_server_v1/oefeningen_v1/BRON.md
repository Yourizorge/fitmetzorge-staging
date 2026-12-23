# Bron oefenbibliotheek

`catalog.json` (898 oefeningen: Engelse naam, spiergroepen, materiaal) komt uit de staging-tabel
`public.exercises`, die is opgebouwd uit **kinetic-place/exercises-json** (MIT-licentie,
"Copyright (c) 2026 Kinetic.place"; bedankt daar wrkout/exercises.json). Gecontroleerd op 2026-12-18.

MIT-vermelding (vereist bij gebruik):

> Copyright (c) 2026 Kinetic.place. Permission is hereby granted, free of charge, to any person
> obtaining a copy of this software and associated documentation files, to deal in the Software
> without restriction, subject to including this copyright and permission notice.

Uitleg-teksten en animaties zijn zelf gemaakt voor FitMetZorge en niet uit die bron overgenomen.

Naam aangepast (testronde 5, dubbele namen): `squat-with-bands` heet "Barbell Squat with Bands" (was "Squat with Bands",
te veel gelijk aan `squats-with-bands` "Squats - With Bands"). De oude naam blijft werken via aliases.js.
Oefeningen die twee keer in de bron staan worden er één keer getoond: zie `dubbel.js`.

Stretches en mobiliteit (2026-12-23): 23 eigen oefeningen toegevoegd (o.a. pigeon-stretch, cobra-stretch, downward-dog-stretch,
leg-swings), met eigen animatie, uitleg en namen; niet uit de bron. Bibliotheek nu 924. Zoeken op "rekken"/"stretch"/"mobiliteit"
vindt alle stretches (oefeningen_v1/zoek.js rek()). Review-plaatjes: docs/stretch-shots/.
