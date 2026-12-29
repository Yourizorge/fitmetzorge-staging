"""Refresh member_v1/catalogus.tsv from the full Open Food Facts export (ODbL-1.0, 'Open Food Facts contributors').
Youri 2026-12-29: all Dutch products. Input: a TSV with only the Dutch rows (see KOL), cut from
https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz.
Run: py -3.13 -I member_v1/catalogus_bijwerken.py <off-nl.tsv>
Complete rows that can be right go to catalogus.tsv; for the others catalogus_namen.tsv keeps the name, so a member who
scans one only copies the values from the package. Rows of the old list that the export no longer has complete stay."""
import csv, pathlib, re, sys, collections
here = pathlib.Path(__file__).resolve().parent
KOP = '# gtin14\tnaam\tmerk\tinhoud\teenheid\tkcal\teiwit\tkoolh\tvet\tandere namen\tscans  (per 100 g/ml; Open Food Facts contributors, ODbL-1.0)\n'
KOPN = '# gtin14\tnaam\tmerk  (values not known or not right; Open Food Facts contributors, ODbL-1.0)\n'
SWEET = re.compile(r'eryth|xylit|stevia|zoetst|sweeten|kauwgom|\bgum\b|suikervrij|zonder suiker|sugar ?free|zuckerfrei|konjac|shirataki|alternatief voor', re.I)
clean = lambda s: ' '.join(re.sub(r'[\x00-\x1f\x7f]', ' ', str(s or '')).replace('&quot;', '"').replace('&amp;', '&').replace('&#39;', "'").split())
fmt = lambda x: ('%.1f' % x).rstrip('0').rstrip('.') or '0'
def num(s):
    try: x = float(s)
    except (TypeError, ValueError): return None
    return x if 0 <= x < 1e5 else None
def gtin(code):
    """14 digits with a right check digit, or None. Codes inside a shop (weighed goods, 2x) differ per package."""
    c = re.sub(r'\D', '', code)
    c = c.lstrip('0')
    if not 4 <= len(c) <= 14: return None
    c = c.zfill(14)
    if sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(c)) % 10: return None
    if c[0] == '0' and c[1] == '2': return None
    return c
def energie(kcal, kj, p, c, f, fib=0, poly=0, alc=0):
    """kcal per 100, from what was typed in: the kcal, else the kJ. When the two differ, or kJ was typed as kcal, the one
    that fits the macros."""
    som = 4 * p + 4 * c + 9 * f + 2 * fib + 7 * alc - 1.6 * poly
    past = lambda k: abs(k - som) <= max(15, .15 * som)
    van = kj / 4.184 if kj is not None else None
    if kcal is None: return van
    if van is not None and abs(kcal - van) <= max(8, .1 * van): return kcal  # both say the same (wine, vinegar: not in the macros)
    if past(kcal): return kcal
    if som >= 60 and kcal > 1.6 * som and past(kcal / 4.184): return kcal / 4.184
    # Sweets without sugar really are lower than their carbs say: keep what was typed.
    if van is not None and past(van) and not (4 * c > .6 * som and .55 * som <= kcal < som): return van
    return kcal
def klopt(naam, k, p, c, f):
    """Same limits as klopt() in catalogus.cjs."""
    if p + c + f > 105 or k > 905: return False
    som = 4 * p + 4 * c + 9 * f
    if som > 30 and k < .6 * som - 15 and not SWEET.search(naam): return False
    if f >= 4 and k < .7 * som: return False
    return k <= 1.3 * som + 80 or (som < 60 and k <= 300)
def eenheid(q):
    return 'ml' if re.search(r'\d\s*(ml|cl|dl|l|liter|litre)\b', q, re.I) and not re.search(r'\d\s*(g|gr|gram|kg)\b', q, re.I) else 'g'
def main(pad):
    oud = {}
    for l in open(here / 'catalogus.tsv', encoding='utf-8'):
        if l[0] != '#':
            r = l.rstrip('\n').split('\t'); oud[r[0]] = r
    tel = collections.Counter(); uit = {}; namen = {}
    for r in csv.DictReader(open(pad, encoding='utf-8', newline=''), delimiter='\t', quoting=csv.QUOTE_NONE):
        tel['regels'] += 1
        g = gtin(r['code'])
        if not g: tel['code klopt niet'] += 1; continue
        naam = clean(r['product_name']) or clean(r['generic_name'])
        o = oud.get(g)
        if o and o[1]: naam = o[1]  # the old list has the Dutch name; the export only the main language
        if len(naam) < 2 or not re.search(r'[A-Za-zÀ-ÿ]', naam): tel['geen naam'] += 1; continue
        merk = clean(r['brands'].split(',')[0])[:40]
        p, c, f = (num(r[k]) for k in ('proteins_100g', 'carbohydrates_100g', 'fat_100g'))
        kcal, kj = num(r['energy-kcal_100g']), num(r['energy-kj_100g'])
        if None in (p, c, f) or (kcal is None and kj is None):
            tel['waarden niet compleet'] += 1; namen[g] = [naam[:90], merk]; continue
        k = energie(kcal, kj, p, c, f, num(r['fiber_100g']) or 0, num(r['polyols_100g']) or 0, num(r['alcohol_100g']) or 0)
        if kcal is None or abs(k - kcal) > 1: tel['kcal hersteld'] += 1
        if not klopt(naam, k, p, c, f): tel['kan niet kloppen'] += 1; namen[g] = [naam[:90], merk]; continue
        alt = o[9] if o else ''
        ander = clean(r['product_name']).lower()
        if ander and ander != naam.lower() and ander not in alt: alt = ' | '.join(x for x in (alt, ander) if x)
        inhoud = clean(r['quantity'])[:20]
        uit[g] = [g, naam[:90], merk or (o[2] if o else ''), inhoud or (o[3] if o else ''), eenheid(r['quantity']) if not o else o[4], fmt(k), fmt(p), fmt(c), fmt(f), alt[:160], str(int(num(r['unique_scans_n']) or 0))]
        tel['goed'] += 1
    for g, o in oud.items():
        if g not in uit and klopt(o[1], *map(float, o[5:9])): uit[g] = (o + ['0'])[:11]; tel['uit oude lijst gehouden'] += 1
    for g in uit: namen.pop(g, None)
    schrijf = lambda n, kop, rijen: (here / n).write_text(kop + '\n'.join('\t'.join(x) for x in rijen) + '\n', encoding='utf-8', newline='\n')
    schrijf('catalogus.tsv', KOP, [uit[g] for g in sorted(uit)])
    schrijf('catalogus_namen.tsv', KOPN, [[g, *namen[g]] for g in sorted(namen)])
    print(dict(tel), 'lijst', len(uit), 'alleen naam', len(namen))
if __name__ == '__main__': main(sys.argv[1])
