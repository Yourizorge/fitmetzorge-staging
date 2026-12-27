"""Maakt versie 1.2 van de voorwaarden en privacyverklaring (betalen via App Store en Google Play) uit de online versie 1.1.1.
Gebruik: py -3.13 _winkel/voorwaarden-1.2/maak.py [datum]
  zonder datum: nakijkversie, wijzigingen geel, datum nog open -> Documents/FitMetZorge/_winkel-uploads/voorwaarden-1.2/nakijken/
  met datum ("5 januari 2027"): schone versie om online te zetten -> .../klaar/
STATUS: teksten goedgekeurd door Youri op 27-12-2026 (kopie in goedgekeurd-2026-12-27/). Online zetten: apart ja vragen; doe dat vlak voor het indienen bij Apple/Google.
Koopscherm voor de winkels: zin over 14 dagen herroepen gebouwd op 27-12-2026 (storeCooling in billing_v1/ui.js). Advies: jurist laat artikel 4 en 5 van de aanvullende voorwaarden nakijken.
Niets hiervan gaat vanzelf online. Elke zin die vervangen wordt moet precies 1 keer in de bron staan, anders stopt het script."""
import pathlib, re, subprocess, sys, tempfile
SITE = pathlib.Path(r'C:\Users\Fitme\Documents\FitMetZorge\website')
BRON = SITE / '_bron' / 'documenten'
DATUM = sys.argv[1] if len(sys.argv) > 1 else None
UIT = pathlib.Path(r'C:\Users\Fitme\Documents\FitMetZorge\_winkel-uploads\voorwaarden-1.2') / ('klaar' if DATUM else 'nakijken')
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
IPHONE = 'op een iPhone via <em>Instellingen → je naam → Abonnementen</em>, op Android via <em>Google Play → Betalingen en abonnementen</em>'

AANVULLEND = [
 ('Een vraag aan Youri AI of een kleine aanpassing kost 1 AI-actie.', 'Een vraag aan Youri AI of een kleine aanpassing kost 1 AI-actie. {Een maaltijd laten uitlezen kost ook 1 AI-actie.}'),
 ('versie 1.1.1</title>', 'versie 1.2</title>'),
 ('Versie 1.1.1 · 26 december 2026 · vervangt versie 1.1 van 23 december 2026 ·', '{Versie 1.2 · @DATUM@ · vervangt versie 1.1.1 van 26 december 2026} ·'),
 ('een abonnement, proefperiode of extra AI-tegoed neemt, of Youri AI gebruikt.', 'een abonnement {of proefperiode} neemt, of Youri AI gebruikt.'),
 ('<li>Opzeggen kan altijd in de app, met één knop. Herroepen binnen 14 dagen ook.</li>',
  '<li>{Je betaalt via de App Store (iPhone) of Google Play (Android). Daar zeg je ook op. De app brengt je er met één knop naartoe.}</li>\n<li>{Je hebt 14 dagen bedenktijd. Kom je er met Apple of Google niet uit, dan helpen wij je.}</li>'),
 ('Er wordt nooit iets automatisch bijgekocht. Is je AI-tegoed op, dan wordt er niets afgeschreven.', 'Er wordt nooit {AI-tegoed} automatisch bijgekocht. Is je AI-tegoed op, dan wordt er niets {extra} afgeschreven.'),
 ('<tr><td>Extra AI-tegoed</td><td>200 extra AI-acties, eenmalig, 365 dagen geldig.</td><td>€ 4,99 per pakket</td></tr>', ''),
 ('Prijzen in de app gaan voor als die door een kortingscode lager zijn.</p>',
  '{Dit zijn de prijzen in Nederland. Vóór je koopt zie je in de App Store of Google Play de prijs die je betaalt, inclusief btw. Die prijs geldt.}</p>\n<p>{Soms geeft Youri een cadeaucode met gratis dagen. Die vul je in op appfmz.nl. Gratis dagen gaan nooit vanzelf over in een betaald abonnement.}</p>'),
 ('Je betaalt via de beveiligde betaalpagina van Stripe. De overeenkomst ontstaat zodra de betaling gelukt is. Je krijgt daarna een bevestiging per e-mail met deze gegevens.</p>',
  '{Je betaalt via de App Store van Apple of via Google Play, met het betaalmiddel dat je daar hebt ingesteld. De overeenkomst ontstaat zodra Apple of Google de aankoop heeft bevestigd. Je krijgt de bon van Apple of Google, en je abonnement staat daarna in de app bij <em>Profiel → Abonnement</em>.}</p>\n<p>{Voor de betaling gelden ook de voorwaarden van Apple of Google. Voor de app uit de App Store geldt daarnaast de standaardlicentie van Apple. Voor de inhoud van de app, Youri AI en onze dienst blijven wij je aanspreekpunt.}</p>'),
 ('het eerste jaar loopt tot het einde van dat jaar. Twee weken voordat het wordt verlengd, krijg je een herinnering. Na het eerste jaar kun je altijd opzeggen met een opzegtermijn van ten hoogste één maand; wat je al vooruit betaald had voor de tijd daarna, krijg je terug.',
  'het eerste jaar loopt tot het einde van dat jaar. {In de App Store of Google Play zie je wanneer het wordt verlengd.} Na het eerste jaar kun je altijd opzeggen met een opzegtermijn van ten hoogste één maand; wat je al vooruit betaald had voor de tijd daarna, krijg je terug. {Apple en Google regelen dat laatste niet vanzelf. Zeg daarom je abonnement op in de winkel én mail ons op info@fitmetzorge.com. Dan zorgen wij dat je dat geld terugkrijgt.}'),
 ('<li>Opzeggen doe je in de app bij <em>Profiel → Abonnement</em>. Het kan ook per e-mail naar info@fitmetzorge.com. Je krijgt altijd een bevestiging met de einddatum. Bedenk je je, dan kun je tot die datum “Toch niet opzeggen” kiezen.</li>\n<li>Bij het opzeggen mag je een reden kiezen. Dat is vrijwillig en heeft geen invloed op het opzeggen.</li>',
  '<li>{<strong>Opzeggen</strong> doe je in je telefoon: ' + IPHONE + '. De knop om je abonnement te beheren, bij <em>Profiel → Abonnement</em> in de app, brengt je er direct naartoe. Je houdt toegang tot het einde van de periode die je betaald hebt.}</li>\n<li>{Wij kunnen een abonnement bij Apple of Google niet zelf voor je stopzetten. Mail je ons dat je wilt opzeggen, dan telt de dag van je mail en helpen wij je om het in de winkel af te ronden. Betaal je daardoor te veel, dan krijg je dat van ons terug.}</li>\n<li>{De app of je account verwijderen stopt je abonnement niet. Zeg het dus altijd eerst op.}</li>'),
 ('Omdat je meteen wilt beginnen, vragen wij je bij het afsluiten om dat apart aan te vinken. Herroep je, dan stopt het abonnement direct en betalen wij het deel terug voor de dagen die je niet hebt gebruikt; een begonnen dag telt als gebruikt. Herroepen doe je met de knop <em>Herroepen</em> in de app, per e-mail of met het modelformulier uit de algemene voorwaarden. Wij betalen binnen 14 dagen terug via hetzelfde betaalmiddel.</p>',
  '{Dat gaat zo:}</p>\n<ul>\n<li>{<strong>iPhone:</strong> vraag je geld terug via reportaproblem.apple.com.}</li>\n<li>{<strong>Android:</strong> vraag je geld terug via Google Play, bij je bestelgeschiedenis.}</li>\n<li>{<strong>Of via ons:</strong> mail info@fitmetzorge.com of gebruik het modelformulier uit de algemene voorwaarden. Je hebt dan op tijd herroepen als je bericht binnen 14 dagen is verstuurd.}</li>\n</ul>\n<p>{Apple of Google betaalt je terug via het betaalmiddel dat je gebruikte. Wijzen zij je verzoek af terwijl je op tijd was, mail ons dan. Wij zorgen dat je binnen 14 dagen na je herroeping terugkrijgt waar je volgens de wet recht op hebt. Na een terugbetaling stopt je abonnement in de app.}</p>'),
 ('<p><strong>Extra AI-tegoed</strong> is digitale inhoud die direct beschikbaar is. Bij het kopen vink je aan dat het pakket meteen ingaat en dat je je herroepingsrecht verliest zodra je AI-acties uit het pakket gebruikt. Heb je nog niets van het pakket gebruikt, dan kun je het binnen 14 dagen herroepen.</p>', ''),
 ('<li>Extra AI-tegoed wordt pas gebruikt als je maandtegoed op is, en blijft 365 dagen geldig.</li>', '<li>{Extra AI-tegoed is op dit moment niet te koop. Heb je nog extra tegoed staan, dan houd je het. Het wordt pas gebruikt als je maandtegoed op is; in de app zie je tot wanneer het geldig is.}</li>'),
 ('stopt Youri AI tot de nieuwe maand, tenzij je zelf een extra pakket koopt. Er wordt', 'stopt Youri AI tot de nieuwe maand. Er wordt'),
 ('gaan alleen naar Youri AI als je daar ook apart toestemming voor gaf. Hoe wij', 'gaan alleen naar Youri AI als je daar ook apart toestemming voor gaf. {Beschrijf je een maaltijd of maak je een foto van je bord, dan leest Youri AI die ook.} Hoe wij'),
 ('Lukt een betaling voor een verlenging niet, dan laten wij het je weten en probeert Stripe het de dagen daarna opnieuw. Je houdt in die tijd toegang. Lukt het binnen 7 dagen niet, dan ga je terug naar de gratis versie. Je gegevens blijven bewaard. Er komen geen extra kosten bij; voor een achterstand geldt artikel 9 van de algemene voorwaarden.',
  'Lukt een betaling voor een verlenging niet, dan {kan Apple of Google het daarna opnieuw proberen. Geeft Apple of Google je extra tijd, dan houd je zo lang toegang. Lukt het niet}, dan ga je terug naar de gratis versie. Je gegevens blijven bewaard. Er komen {bij ons} geen extra kosten bij.'),
 ('en je mag dan kosteloos opzeggen tot de dag waarop de nieuwe prijs ingaat. Een jaar', 'en je mag dan kosteloos opzeggen tot de dag waarop de nieuwe prijs ingaat. {Apple of Google kan je ook vragen om de nieuwe prijs goed te keuren. Doe je dat niet, dan kan je abonnement aan het einde van de betaalde periode stoppen.} Een jaar'),
]
ALGEMEEN = [
 ('Een vraag of kleine aanpassing kost 1, een startplan 2', 'Een vraag of kleine aanpassing kost 1, {een maaltijd laten uitlezen 1,} een startplan 2'),
 ('versie 1.1.1</title>', 'versie 1.2</title>'),
 ('Versie 1.1.1 · 26 december 2026 · vervangt versie 1.1 van 23 december 2026 voor', '{Versie 1.2 · @DATUM@ · vervangt versie 1.1.1 van 26 december 2026} voor'),
 ('<li>Opzeggen en herroepen kan altijd, ook met één knop in de app. Je zit nergens ongemerkt aan vast.</li>',
  '<li>{Opzeggen kan altijd, en je hebt 14 dagen bedenktijd. Een app-abonnement regel je in de App Store of Google Play.} Je zit nergens ongemerkt aan vast.</li>'),
 ('Je betaalt via de beveiligde betaalpagina van Stripe. De overeenkomst ontstaat zodra de betaling is gelukt; je krijgt een bevestiging per e-mail.',
  '{Je betaalt via de App Store van Apple of via Google Play; voor de betaling gelden ook hun voorwaarden. De overeenkomst ontstaat zodra Apple of Google de aankoop heeft bevestigd. Je krijgt de bon van Apple of Google.}'),
 ('<strong>App-abonnementen en AI-tegoed.</strong> Vóór je betaalt, toont de app wat je koopt', '<strong>App-abonnementen.</strong> Vóór je betaalt, toont de app wat je koopt'),
 ('Mislukt de automatische betaling van een app-abonnement, dan laten wij het je weten en probeert Stripe het opnieuw. Je houdt zo lang toegang. Lukt het binnen 7 dagen niet, dan ga je',
  'Mislukt de automatische betaling van een app-abonnement, dan {kan Apple of Google het daarna opnieuw proberen. Geeft Apple of Google je extra tijd, dan houd je zo lang toegang. Lukt het niet}, dan ga je'),
 ('Een nieuwe prijs geldt pas bij de volgende verlenging; de herinnering vooraf noemt die prijs.', 'Een nieuwe prijs geldt pas bij de volgende verlenging; {wij melden die vooraf, zoals in lid 3 staat}.'),
 ('het eerste jaar loopt tot het einde van dat jaar. Twee weken voor de verlenging krijg je een herinnering. Daarna kun je altijd opzeggen met een opzegtermijn van ten hoogste één maand; wat je vooruit betaald had voor de tijd daarna, krijg je terug.',
  'het eerste jaar loopt tot het einde van dat jaar. Daarna kun je altijd opzeggen met een opzegtermijn van ten hoogste één maand; wat je vooruit betaald had voor de tijd daarna, krijg je terug. {Hoe dat gaat bij Apple en Google staat in artikel 4 van de aanvullende voorwaarden.}'),
 ('<li><strong>Hoe:</strong> in de app bij <em>Profiel → Abonnement</em>, per e-mail naar info@fitmetzorge.com, per brief, per WhatsApp of op dezelfde manier als je de overeenkomst sloot. Je krijgt altijd een bevestiging met de einddatum. Ontbreekt die, dan blijft een aantoonbaar verstuurde opzegging toch geldig.</li>\n<li>Bij opzeggen in de app mag je een reden kiezen. Dat is vrijwillig.</li>',
  '<li><strong>{PT-pakketten opzeggen:</strong>} per e-mail naar info@fitmetzorge.com, per brief, per WhatsApp of op dezelfde manier als je de overeenkomst sloot. Je krijgt altijd een bevestiging met de einddatum. Ontbreekt die, dan blijft een aantoonbaar verstuurde opzegging toch geldig.</li>\n<li>{<strong>App-abonnementen opzeggen:</strong> ' + IPHONE + '. Lukt dat niet, mail ons dan; de dag van je mail telt en wij helpen je verder.}</li>'),
 ('Herroep je daarna, dan betaal je alleen het deel dat al geleverd is: bij een app-abonnement de gebruikte dagen (een begonnen dag telt als gebruikt), bij coaching het uitgevoerde deel.',
  'Herroep je daarna, dan betaal je alleen het deel dat al geleverd is. {Voor een app-abonnement via Apple of Google geldt artikel 5 van de aanvullende voorwaarden.}'),
 ('<p><strong>Extra AI-tegoed</strong> is digitale inhoud die direct beschikbaar is. Bij het kopen geef je aan dat het meteen ingaat en dat je je herroepingsrecht verliest zodra je AI-acties uit het pakket gebruikt. Heb je nog niets uit het pakket gebruikt, dan kun je het binnen 14 dagen herroepen.</p>', ''),
 ('Herroepen doe je met de knop <em>Herroepen</em> in de app, per e-mail of per brief.', 'Herroepen doe je per e-mail of per brief{, en een app-abonnement ook via Apple of Google}.'),
 ('via hetzelfde betaalmiddel, kosteloos.</p>', 'via hetzelfde betaalmiddel, kosteloos. {Een betaling via de App Store of Google Play loopt via Apple of Google terug.}</p>'),
 ('<tr><td>Extra AI-tegoed</td><td>200 extra AI-acties, eenmalig, 365 dagen geldig</td><td>€ 4,99 per pakket</td></tr>', ''),
 ('Extra tegoed wordt pas gebruikt als je maandtegoed op is.</li>', '{Extra AI-tegoed is op dit moment niet te koop. Heb je nog extra tegoed staan, dan houd je het; het} wordt pas gebruikt als je maandtegoed op is.</li>'),
 ('dan stopt Youri AI tot de nieuwe maand, tenzij je zelf een extra pakket koopt. Er wordt', 'dan stopt Youri AI tot de nieuwe maand. Er wordt'),
 ('<li>Kortingscodes gelden alleen zoals bij de code vermeld.</li>', '<li>{Een cadeaucode van Youri geeft gratis dagen, zoals bij de code vermeld. Je vult hem in op appfmz.nl.}</li>'),
 ('(zoals internet, je apparaat, Stripe of Anthropic)', '(zoals internet, je apparaat, {Apple, Google} of Anthropic)'),
]
PRIVACY = [
 ('Versie 1.1.1 · 27 december 2026 · vervangt versie 1.1 van 23 december 2026', '{Versie 1.2 · @DATUM@ · vervangt versie 1.1.1 van 27 december 2026}'),
 ('<strong>Wat is nieuw in versie 1.1 en 1.1.1?</strong>\n<ul>', '<strong>Wat is nieuw in versie {1.2} en 1.1?</strong>\n<ul>\n<li>{Nieuw in 1.2: je betaalt een app-abonnement via Apple of Google (hoofdstuk 3, 7 en 8). Er staat nu ook in wat er gebeurt als je Youri AI een maaltijd laat lezen, als je PT-klant bent, of als je een antwoord meldt (hoofdstuk 7).}</li>'),
 ('trainingslogs, maaltijden, calorieën en macro’s.', 'trainingslogs, maaltijden, calorieën en macro’s. {Scan je een barcode, dan zoeken wij het product op in onze eigen productlijst; het camerabeeld bewaren wij niet.}'),
 ('Voortgangsfoto’s die je zelf toevoegt, met datum. Ze worden versleuteld bewaard.', 'Voortgangsfoto’s die je zelf toevoegt, met datum. Ze worden versleuteld bewaard. {Een foto van je bord gebruiken wij alleen om je maaltijd uit te lezen; die foto bewaren wij niet.}'),
 ('of je die voorstellen hebt aangenomen. Ook het aantal gebruikte AI-acties.', 'of je die voorstellen hebt aangenomen. {Ook je beschrijving of foto van een maaltijd, antwoorden die je zelf meldt en} het aantal gebruikte AI-acties.'),
 ('Je pakket, start- en einddatum, opzegging, gekozen opzegreden (als je die opgeeft), aankopen van AI-tegoed, bedragen en betaalstatus. Je kaart- of bankgegevens voer je in bij Stripe; die zien en bewaren wij niet.',
  'Je pakket, start- en einddatum, {of het wordt verlengd, de status en het aankoopnummer van Apple of Google. Bij Personal Coaching ook bedragen en betaalstatus. Betaal je een app-abonnement, dan staan je kaart- of bankgegevens bij Apple of Google; die krijgen wij niet te zien.}'),
 ('Stripe laat ons weten of een betaling gelukt is.', '{Apple of Google laat ons weten of je abonnement loopt, wordt verlengd, stopt of is terugbetaald.}'),
 ('<td>Betalingen afhandelen, tegoed bijhouden en opzeggen of herroepen mogelijk maken.', '<td>{Je aankoop controleren, je toegang geven}, tegoed bijhouden en {helpen bij} opzeggen of herroepen.'),
 ('Alleen bij een concrete aanwijzing van misbruik of een wettelijke plicht kunnen wij', '{Meld je zelf een antwoord van Youri AI, dan ziet Youri dat antwoord en wat je erbij schrijft.} Alleen bij een concrete aanwijzing van misbruik of een wettelijke plicht kunnen wij'),
 ('Met je aparte foto-vinkje ook je voortgangsfoto’s voor de fotocheck. Je naam', 'Met je aparte foto-vinkje ook je voortgangsfoto’s voor de fotocheck. {Laat je een maaltijd uitlezen, dan gaat je beschrijving of de foto van je bord mee. Ben je PT-klant en gaf je daar toestemming voor, dan gaan ook je berichten aan Youri en je check-ins mee, zodat Youri AI een antwoord kan voorbereiden dat Youri zelf nakijkt.} Je naam'),
 ('<tr class="nieuw"><td>Stripe</td><td>Betalingen voor abonnementen en AI-tegoed. Stripe verwerkt je naam, e-mailadres, betaalgegevens en het bedrag. Stripe (Stripe Payments Europe, Limited) verwerkt betalingen in onze opdracht, maar is voor een deel zelf verantwoordelijk, bijvoorbeeld voor fraudebestrijding en wettelijke plichten. Voor dat deel geldt de privacyverklaring van Stripe.</td></tr>',
  '<tr class="nieuw"><td>{Apple (App Store)}</td><td>{Als je de app op een iPhone gebruikt en daar een abonnement neemt. Apple regelt de betaling en is zelf verantwoordelijk voor wat het met je betaal- en accountgegevens doet; daarvoor geldt de privacyverklaring van Apple. Wij geven bij een aankoop alleen een code mee die bij je account hoort. Je naam, e-mailadres en gezondheidsgegevens gaan niet mee.}</td></tr>\n<tr class="nieuw"><td>{Google (Google Play)}</td><td>{Als je de app op Android gebruikt en daar een abonnement neemt. Google regelt de betaling en is daar zelf verantwoordelijk voor; daarvoor geldt de privacyverklaring van Google. Ook hier gaan je naam, e-mailadres en gezondheidsgegevens niet mee.}</td></tr>\n<tr class="nieuw"><td>{Stripe}</td><td>{Alleen voor proefbetalingen op appfmz.nl in de testperiode, tot de app in de winkels staat. Stripe krijgt dan een code die bij je account hoort en wat je zelf op de betaalpagina invult. Daarna verkopen wij niets meer via Stripe.}</td></tr>'),
 ('<td>Pushdienst van je browser of apparaat</td><td>Het afleveren van optionele meldingen.</td>', '<td>Pushdienst van je browser of apparaat</td><td>Het afleveren van optionele meldingen{, via Apple, Google, Mozilla of Microsoft. Zij krijgen een technisch adres van je apparaat}.</td>'),
 ('Alleen als je in de chat met Youri AI inspreekt. Je browser (bijvoorbeeld van Google of Apple) zet je stem om in tekst; daarvoor gelden de voorwaarden van die browser.', 'Alleen als je in de chat met Youri AI inspreekt. Je browser {of het toetsenbord van je telefoon} (bijvoorbeeld van Google of Apple) zet je stem om in tekst; daarvoor gelden {hun voorwaarden}.'),
 ('Anthropic, Stripe, Supabase, Render, Cloudflare en GitHub. Ook pushdiensten', 'Anthropic, {Apple, Google,} Supabase, Render, Cloudflare en GitHub{, en in de testperiode Stripe}. Ook pushdiensten'),
 ('zoals in hun verwerkersvoorwaarden staat.</li>\n</ul>', 'zoals in hun verwerkersvoorwaarden staat.</li>\n<li>{<strong>Apple en Google:</strong> zij zijn zelf verantwoordelijk voor de betalingen in hun winkel. Hoe zij gegevens buiten de EER beschermen, staat in hun eigen privacyverklaring.}</li>\n</ul>'),
 ('Bij Anthropic: standaard binnen 30 dagen verwijderd, behalve bij mogelijk misbruik of een wettelijke plicht.</td></tr>', 'Bij Anthropic: standaard binnen 30 dagen verwijderd, behalve bij mogelijk misbruik of een wettelijke plicht. {Dat geldt ook voor een beschrijving of foto van je maaltijd.}</td></tr>'),
 ('Zeg je je abonnement op, dan kun je een reden kiezen of de vraag overslaan;', '{Vragen wij bij het opzeggen naar een reden, dan mag je die vraag altijd} overslaan;'),
 ('De sleutels voor Anthropic en Stripe staan', 'De sleutels voor {Anthropic, Apple en Google} staan'),
 ('blijft tot het einde van die termijn bewaard.</p>', 'blijft tot het einde van die termijn bewaard. {Een abonnement bij Apple of Google stopt niet als je je account verwijdert: zeg het eerst op, ' + IPHONE + '.}</p>'),
]
def maak(naam, bron, regels):
    s = (BRON / bron).read_text(encoding='utf8').replace('\r\n', '\n')
    for oud, nieuw in regels:
        assert s.count(oud) == 1, (naam, s.count(oud), oud[:90])
        s = s.replace(oud, nieuw)
    kop, body = s.split('<body>', 1)
    # {..} = nieuwe tekst: geel in de nakijkversie, gewoon in de schone versie
    body = re.sub(r'\{([^{}]*)\}', r'\1' if DATUM else r'<mark>\1</mark>', body)
    assert '{' not in body and '}' not in body, naam
    body = body.replace('<strong><mark>PT-pakketten opzeggen:</strong></mark>', '<strong><mark>PT-pakketten opzeggen:</mark></strong>')
    body = body.replace('@DATUM@', DATUM or '[datum]')
    if not DATUM:
        kop = kop.replace('</style>', 'mark{background:#ffe98a;color:inherit;padding:0 1px;-webkit-print-color-adjust:exact;print-color-adjust:exact}\n</style>')
        body = body.replace('<main>', '<main><p class="controle"><strong>Nakijkversie, nog niet online.</strong> Geel is nieuw of veranderd ten opzichte van versie 1.1.1.</p>', 1)
    s = kop + '<body>' + body
    (UIT / f'{naam}.html').write_text(s.replace('\n', '\r\n'), encoding='utf8', newline='')
    # Edge rendert vanuit de bronmap-indeling: logo en lettertypes met een absoluut adres.
    t = s.replace('../../fonts/', (SITE / 'fonts').as_uri() + '/').replace('src="logo-fjord.png"', f'src="{(BRON / "logo-fjord.png").as_uri()}"')
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        p = pathlib.Path(d) / 'doc.html'; p.write_text(t, encoding='utf8')
        pdf = UIT / f'{naam}.pdf'; pdf.unlink(missing_ok=True)
        subprocess.run([EDGE, '--headless=new', '--disable-gpu', f'--user-data-dir={d}/prof', '--no-pdf-header-footer', '--allow-file-access-from-files',
                        '--virtual-time-budget=5000', f'--print-to-pdf={pdf}', p.as_uri()], check=True, capture_output=True, timeout=90)
        assert pdf.stat().st_size > 50000, naam
    return s
UIT.mkdir(parents=True, exist_ok=True)
for naam, bron, regels in [('Aanvullende_voorwaarden_App_en_Youri_AI_v1.2', 'Aanvullende_voorwaarden_App_en_Youri_AI_v1.1.html', AANVULLEND),
                           ('Algemene_voorwaarden_FitMetZorge_v1.2', 'Algemene_voorwaarden_FitMetZorge_v1.1.html', ALGEMEEN),
                           ('Privacyverklaring_FitMetZorge_v1.2', 'Privacyverklaring_FitMetZorge_v1.1.html', PRIVACY)]:
    s = maak(naam, bron, regels)
    print(naam, len(regels), 'wijzigingen; Stripe', s.count('Stripe'), '; knop Herroepen', s.count('<em>Herroepen</em>'))
