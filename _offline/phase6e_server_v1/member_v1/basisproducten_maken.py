"""Plain foods without a brand, from the German Nutrient Database (BLS 4.0, Max Rubner-Institut, CC BY 4.0), Dutch names by hand
in basisproducten_namen.txt. Youri 2026-12-29. Writes basisproducten.tsv.
Run: py -3.13 -I member_v1/basisproducten_maken.py <bls.tsv: code, German, English, kcal, protein, carbs, fat>"""
import pathlib, re, sys
here = pathlib.Path(__file__).resolve().parent
PREP = dict(r=('roh', 'rauw'), n=('roh', ''), k=('gekocht', 'gekookt'), s=('gedünstet', 'gestoofd'), b=('gebraten ohne Fett (Pfanne)', 'gebakken zonder vet'),
            o=('gebraten ohne Fett (Ofen)', 'uit de oven'), a=('gebacken', 'uit de oven'), g=('gegrillt', 'gegrild'), d=('getrocknet', 'gedroogd'), v=('geräuchert', 'gerookt'), u=('abgetropft', 'uitgelekt'))
def main(pad):
    bls = {}
    for l in open(pad, encoding='utf-8'):
        r = ['0' if x == 'TR' or x.startswith('<LO') else x for x in l.rstrip('\n').split('\t')]; bls[re.sub(r'\s+', ' ', r[1].replace(',', ' ')).lower()] = r
    app = {x.lower() for x in re.findall(r"f\('([^']*)'", (here / 'foods.js').read_text(encoding='utf-8'))}
    uit, mis, al = [], [], []
    for l in (here / 'basisproducten_namen.txt').read_text(encoding='utf-8').splitlines():
        if not l or l[0] == '#': continue
        de, nl = l.rsplit('=', 1); nl, _, prep = nl.partition(':')
        for x in prep or ['']:
            dw, nw = PREP[x] if x else ('', '')
            r = bls.get(re.sub(r'\s+', ' ', (de + ' ' + dw).replace(',', ' ')).strip().lower())
            naam = nl + (', ' + nw if nw else '')
            if not r or not all(re.fullmatch(r'[\d.eE-]+', v) for v in r[3:7]): mis.append(l + ' ' + x); continue
            if naam.lower() in app: al.append(naam); continue
            uit.append([r[0], naam] + [('%.1f' % float(v)).rstrip('0').rstrip('.') for v in r[3:7]])
    namen = [u[1].lower() for u in uit]
    print(len(uit), 'dubbel', {n for n in namen if namen.count(n) > 1}, '\nal in de app', al, '\nniet gevonden', mis)
    (here / 'basisproducten.tsv').write_text('# BLS\tnaam\tkcal\teiwit\tkoolh\tvet  (per 100 g; Max Rubner-Institut (2025), Bundeslebensmittelschlüssel 4.0, CC BY 4.0; names translated, selection made by FitMetZorge)\n'
        + '\n'.join('\t'.join(u) for u in uit) + '\n', encoding='utf-8', newline='\n')
if __name__ == '__main__': sys.stdout.reconfigure(encoding='utf8'); main(sys.argv[1])
