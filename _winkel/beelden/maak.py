"""Winkelafbeeldingen voor Play Store en App Store uit echte app-schermen (synthetische testaccounts).
Gebruik: py -3.13 _winkel/beelden/maak.py   -> Documents/FitMetZorge/_winkel-uploads/beelden/
Rendert HTML met de app-lettertypes (Zilla Slab + Figtree) via Edge headless."""
import pathlib, subprocess, urllib.parse, shutil
HIER = pathlib.Path(__file__).resolve().parent
APP = HIER.parents[1] / '_offline' / 'phase6e_server_v1'
SCHERMEN = pathlib.Path(r'C:\Users\Fitme\Documents\FitMetZorge\_social\reels\public\app')
UIT = pathlib.Path(r'C:\Users\Fitme\Documents\FitMetZorge\_winkel-uploads\beelden')
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
DIA = [
    ('1-vandaag', 'p26-vandaag', 'Je eigen coach, elke dag', 'Je training en je dag in één overzicht'),
    ('2-schema', 'p23-training-dag', 'Een schema dat bij jou past', 'Met een animatie bij elke oefening'),
    ('3-youri-ai', 'p22-advies', 'Youri AI denkt met je mee', 'Jij beslist wat je overneemt'),
    ('4-voeding', 'p23-voeding-maaltijden', 'Voeding zonder gedoe', 'Een voedingsschema dat bij je doel past'),
    ('5-start', 'p13-doel', 'In een paar minuten je plan', 'Beantwoord een paar korte vragen'),
]
MATEN = {'play': (1080, 1920), 'apple': (1320, 2868)}
def url(p): return pathlib.Path(p).as_uri()
CSS = """@font-face{font-family:Zilla;src:url('%s') format('woff2');font-weight:700}
@font-face{font-family:Figtree;src:url('%s') format('woff2');font-weight:300 900}
*{margin:0;box-sizing:border-box}html,body{width:%dpx;height:%dpx;overflow:hidden}
body{background:#30566A;color:#F7F8F6;font-family:Figtree,sans-serif;position:relative}
.piste{position:absolute;left:0;right:0;bottom:0;height:34%%;background:#23414F;clip-path:polygon(0 38%%,100%% 0,100%% 100%%,0 100%%)}
.nevel{position:absolute;left:0;right:0;bottom:0;height:37%%;background:#C9DAE1;clip-path:polygon(0 35%%,100%% 0,100%% 5%%,0 40%%)}
"""
def dia(w, h, scherm, kop, sub):
    s = w / 1080
    css = CSS % (url(APP/'owner_v1/fonts/zilla-slab-700-latin.woff2'), url(APP/'owner_v1/fonts/figtree-latin.woff2'), w, h)
    tel_b = int(w * 0.74); tel_h = int(tel_b * 2532 / 1170)
    return f"""<!DOCTYPE html><html><head><meta charset=utf-8><style>{css}
h1{{font-family:Zilla,serif;font-weight:700;font-size:{int(84*s)}px;line-height:1.08;text-align:center;text-wrap:balance;padding:{int(120*s)}px {int(70*s)}px 0;letter-spacing:-.5px}}
p{{text-align:center;font-size:{int(40*s)}px;opacity:.88;margin-top:{int(26*s)}px;font-weight:500}}
.tel{{position:absolute;left:50%;transform:translateX(-50%);top:{int(h*0.255)}px;width:{tel_b}px;height:{tel_h}px;border-radius:{int(70*s)}px;
border:{int(16*s)}px solid #102028;overflow:hidden;box-shadow:0 {int(30*s)}px {int(80*s)}px rgba(10,25,32,.45);background:#F7F8F6}}
.tel img{{width:100%;display:block}}</style></head><body><div class=nevel></div><div class=piste></div>
<h1>{kop}</h1><p>{sub}</p><div class=tel><img src="{url(SCHERMEN/(scherm+'.png'))}"></div></body></html>"""
def banner():
    css = CSS % (url(APP/'owner_v1/fonts/zilla-slab-700-latin.woff2'), url(APP/'owner_v1/fonts/figtree-latin.woff2'), 1024, 500)
    return f"""<!DOCTYPE html><html><head><meta charset=utf-8><style>{css}
.piste{{height:24%}}.nevel{{height:27%}}
.tekst{{position:absolute;left:64px;top:62px;width:600px}}
h1{{font-family:Zilla,serif;font-size:56px;line-height:1.04;text-wrap:balance}}p{{font-size:24px;width:540px;margin-top:18px;opacity:.9;font-weight:500}}
.ico{{width:84px;height:84px;border-radius:20px;margin-bottom:22px;display:block;box-shadow:0 8px 24px rgba(0,0,0,.25)}}
.tel{{position:absolute;right:70px;top:46px;width:250px;height:541px;border-radius:34px;border:8px solid #102028;overflow:hidden;box-shadow:0 18px 50px rgba(10,25,32,.5)}}
.tel img{{width:100%;display:block}}</style></head><body><div class=nevel></div><div class=piste></div>
<div class=tekst><img class=ico src="{url(APP/'pwa_v1/icons/icon-512.png')}"><h1>Je eigen online coach</h1><p>Schema, voeding en Youri AI. Gemaakt door personal trainer Youri Zorge.</p></div>
<div class=tel><img src="{url(SCHERMEN/'p26-vandaag.png')}"></div></body></html>"""
def foto(html, naam, w, h):
    tmp = UIT / f'_{naam}.html'; tmp.write_text(html, encoding='utf8')
    out = UIT / f'{naam}.png'
    subprocess.run([EDGE, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--no-first-run', f'--user-data-dir={UIT.parent / "_edge-profiel"}',
                    f'--window-size={w},{h}', '--allow-file-access-from-files', f'--screenshot={out}', tmp.as_uri()],
                   check=True, capture_output=True, timeout=90)
    tmp.unlink()
    from PIL import Image
    im = Image.open(out).convert('RGB')
    assert im.size == (w, h), (naam, im.size)
    im.save(out)  # zonder transparantie (eis van Apple)
    print(naam, im.size)
UIT.mkdir(parents=True, exist_ok=True)
for winkel, (w, h) in MATEN.items():
    for naam, scherm, kop, sub in DIA:
        foto(dia(w, h, scherm, kop, sub), f'{winkel}-{naam}', w, h)
foto(banner(), 'play-banner-1024x500', 1024, 500)
