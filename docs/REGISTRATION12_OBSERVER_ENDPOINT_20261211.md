# Registratie12 — oorspronkelijke obserververbindingen aangesloten

Dit is een vervolg op de oorspronkelijke Store-transacties in productcommit
`198b968ae90e684f362a002744398a85cff2f095`. Alleen lokale code/tests;
geen nieuwe private PG/Auth-, CI- of hosted uitvoering en geen Pages-release.

Status: **LOCAL ORIGINAL OBSERVER PASS / INTEGRATION-PENDING**.

## Nieuwe aansluiting

`BackendEndpointFactory` gebruikt de oorspronkelijke `Store.connect()` voor
de aparte prebinding-observer en afsluitende terminalobserver. Constructie doet
geen IO. Originele bron-/endpointtoelating, budget en afgedwongen deadlines zijn
verplichte externe providers. De factory maakt geen eigen uitvoeringsbevoegdheid.

De concrete handle wordt aan run, actie, bron, register, endpoint en verwachte
rol/database gekoppeld. TLS, verify-full, CA-padbinding, host/poort, PID en
handle-identiteit worden gecontroleerd. Metadata-artifacts bevatten geen DSN,
wachtwoord, token, volledige parameterdictionary of ongehashte databaserol.
Originele artifactbytes worden opnieuw gelezen; callerfields alleen zijn geen
toelating. Oude/vervreemde handles en hergebruikte factories worden geweigerd.

De factory wordt werkelijk aangeroepen door de bestaande BackendBinding en
BackendTerminal in de nieuwe compositietests. Hun oorspronkelijke SQL en
transacties blijven intact. Er komen geen extra SQL-commando's bij.
Driver, Auth en admission blijven in deze tests expliciete doubles.

## Herstelde fout en veiligheidsafsluiting

Een onafhankelijke integratietest maakte de toelating ongeldig ná BEGIN/SHOW.
De eerste conceptversie voerde toch SAMPLE uit. De gecorrigeerde versie blokkeert
normale vervolg-SQL bij verloop of gewijzigde metadata. Eén oorspronkelijke
veiligheids-ROLLBACK en close blijven mogelijk; geen automatische retry.
De rode test blijft historisch, geen achteraf verklaarde PASS.

Een eigen verificatiefout vóór overdracht sluit alleen de zelf verkregen handle.
Na overdracht behoudt de oorspronkelijke Binding/Terminal zijn closeplicht.
Een fout bij close of bewijsopslag vervangt de oorspronkelijke fout niet.
Deze lokale controle bewijst geen beëindiging van een echte serverbackend.

## Brongebonden verificatie en kosten

De definitieve selectie en originele lokale outputhashes staan in
`REGISTRATION12_OBSERVER_ENDPOINT_RECEIPT_20261211.json`.
R2: **343/343 PASS**, begin-/eindbronhashes gelijk, 119,969 seconden.
De nieuwe selectie bevat 28 factorytests, 7 oorspronkelijke
Binding/Terminal-compositietests en 5 kosten-/bronregistertests, naast de
303 eerder gecontroleerde hosttests. Overlappende gerichte runs tellen niet extra.

De eerste samengestelde ronde had eveneens 343 geslaagde tests, maar de lokale
rapportgenerator stopte daarna op een ontbrekende Pythonnaam. Die originele
outputs blijven als INCOMPLETE_RUNNER_REPORT bewaard. Alleen de generator is
gecorrigeerd; R2 bewaart de bronhashes afzonderlijk vóór en na de tests.

De compositie behoudt 26 bestaande observerconnects/closes voor 13
Store-transacties. Bekende SQL-deelprojectie blijft 455 normaal / 495 capaciteit /
50 Auth. De factory voert zelf nul extra SQL uit. Metadata-providerwerk is
afzonderlijk begrensd: maximaal 104 artifactwrites, 312 readbacks,
1.703.936 schrijfbytes, 5.111.808 leesbytes, 130 broncontroles en
78 admissionverificaties voor deze 26 slots. Dit is geen volledige runbegroting.
Eventuele interne provider-SQL, startup/close, IO-deadlines en volledige
WAL/cleanupreserve blijven onbekend en mogen niet als nul gelden.

## Open grens

Dit levert observerprovenance, niet de ontbrekende provenance voor de
oorspronkelijke targetconnectie. De oorspronkelijke Store-hook is niet vervangen.
Ook authentieke driver-/endpoint-/deadlineproviders, observerterminaliteit,
Auth-/subject-deletebewijs, beschermde controles, volledige kosten/WAL en een
nieuwe toegelaten echte uitvoering blijven open. `READY=false`.

Geen owneracceptatie, freeze, Package21, echte leden-AI, productie, APPFMZ,
website of JARVIS. De 152 gepubliceerde assets, frozen bronnen en oorspronkelijke
werkboomwijzigingen blijven beschermd.
