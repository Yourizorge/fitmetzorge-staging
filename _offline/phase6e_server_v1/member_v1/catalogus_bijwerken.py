"""Refresh member_v1/catalogus.tsv from the full Open Food Facts export (ODbL-1.0, 'Open Food Facts contributors').
Youri 2026-12-29: all Dutch products. Input: a TSV with only the Dutch rows (see KOL), cut from
https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz.
Run: py -3.13 -I member_v1/catalogus_bijwerken.py <off-nl.tsv> [old catalogus.tsv]
Complete rows that can be right go to catalogus.tsv; for the others catalogus_namen.tsv keeps the name, so a member who
scans one only copies the values from the package. Rows of the old list that the export no longer has complete stay."""
import csv, html, math, pathlib, re, statistics, sys, collections
here = pathlib.Path(__file__).resolve().parent
KOP = '# gtin14\tnaam\tmerk\tinhoud\teenheid\tkcal\teiwit\tkoolh\tvet\tandere namen\tscans  (per 100 g/ml; Open Food Facts contributors, ODbL-1.0)\n'
KOPN = '# gtin14\tnaam\tmerk  (values not known or not right; Open Food Facts contributors, ODbL-1.0)\n'
SWEET = re.compile(r'eryth|xylit|stevia|zoetst|sweeten|kauwgom|\bgum\b|suikervrij|zonder suiker|sugar ?free|zuckerfrei|konjac|shirataki|alternatief voor', re.I)
NOFOOD = re.compile(r'wasmiddel|wasverzachter|vaatwas|spoelmiddel|shampoo|douchegel|gel douche|tandpasta|deodorant|zeep|bodylotion|toiletpapier|keukenrol|lipstick|mascara|scheer|conditioner|parfum|luiers|soa.?test|hondenvoer|kattenvoer', re.I)
# Only these may really have 0 kcal, 0 protein, 0 carbs and 0 fat; in other rows nobody filled in the values.
NUL = re.compile(r'water|\bspa\b|thee|\btea\b|infusion|koffie|coffee|caf[eé]|espresso|lungo|ristretto|zout|\bsalt|\bsel\b|zoetst|sweeten|stevia|sucralose|eryth|zero|light|sugar ?free|suikervrij|zonder suiker|no sugar|\bmax\b|azijn|vinegar|magnesium|creatine|vitamin|electroly|bruistablet|baksoda|natron', re.I)
NOOITNUL = re.compile(r'noten|nootjes|pistach|chips|regular|^cola$|maltodex|collage|bcaa|amino|chili', re.I)
mag_nul = lambda naam, cat='': not NOOITNUL.search(naam) and bool(NUL.search(naam) or NULCAT.search(cat))
NULCAT = re.compile(r'en:(waters|spring-waters|mineral-waters|teas|herbal-teas|coffees|coffee-capsules|salts|table-salts|sweeteners|sugar-substitutes|diet-beverages|artificially-sweetened-beverages|dietary-supplements|unsweetened-beverages)\b')
def clean(s):
    s = str(s or '')
    for _ in range(20):  # some rows are escaped more than once
        t = html.unescape(s)
        if t == s: break
        s = t
    return ' '.join(re.sub(r'<[^>]*>|[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]', ' ', s.replace('\\', '')).split())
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
    if p + c + f > 105 or k > 905 or NOFOOD.search(naam): return False
    som = 4 * p + 4 * c + 9 * f
    if som > 30 and k < .6 * som - 15 and not SWEET.search(naam): return False
    if f >= 4 and k < .7 * som: return False
    return k <= 1.3 * som + 80 or (som < 60 and k <= 300)
ALC = re.compile(r'alcohol|beer|wine|spirit|liqueur|bier|wijn|likeur|aperol|whisk|vodka|rum\b', re.I)
def vet_uit_rest(kcal, kj, p, c, fib, tekst):
    """Fat left empty because it is 0: the energy leaves nothing over. Only when kcal and kJ agree and there is no
    alcohol. Checked on 5,224 known products: right within 1 g in 97.6%. For protein and carbs it is not (76-87%), and
    an amount above 0 is not either (vinegar: the acid gives the energy)."""
    if None in (kcal, kj, p, c) or kcal < 5 or abs(kj / 4.184 - kcal) > max(2, .02 * kcal) or ALC.search(tekst): return None
    x, marge = kcal - 4 * p - 4 * c - 2 * fib, max(3, .03 * kcal)
    return 0.0 if abs(x) <= marge else None
# Brands that make no food: not in the list of names either.
MERKNF = re.compile(r'(cerave|nivea|vaseline|vaselina|sanex|colgate|elmex|dove|axe|rexona|essence|catrice|pampers|diadermine|palmolive|corine de farme|cantu|mielle|borotalco|av[eè]ne|la roche.?posay|l.or[eé]al|garnier|maybelline|oral.?b|sensodyne|parodontax|always|zwitsal|andr[eé]lon|head ?& ?shoulders|gillette|cien|catisfactions|whiskas|felix|sheba|gourmet|pedigree|dreft|ariel|robijn|sun|bic)$', re.I)
woorden = lambda n: re.findall(r'[a-zà-ÿ]{4,}', n.lower())
def kern(naam):
    """The last word of a short name says what it is (volkoren brood); None for 'chocolade vla' (too short) or 'melk 6%'."""
    d = naam.lower().split()
    return d[-1] if 1 <= len(d) <= 3 and re.fullmatch(r'[a-zà-ÿ]{4,}', d[-1]) else None
def soort(rijen):
    """Per last word of a short name (pindakaas, mayonaise, brood): the usual kcal, when such products are alike."""
    g = collections.defaultdict(list)
    for r in rijen:
        w = kern(r[1])
        if w: g[w].append(float(r[5]))
    uit = {}
    for w, x in g.items():
        if len(x) >= 12:
            a, m, b = statistics.quantiles(x, n=4)
            if a > 0 and b / a <= 1.6: uit[w] = m
    return uit
def kies(oud, nieuw, van, gewoon):
    """Old and new row of one product: 'nieuw', 'oud' or 'weg' (cannot tell). Often one of them is per portion."""
    o, n = [[float(x) for x in r[5:9]] for r in (oud, nieuw)]
    fout = lambda v: abs(v[0] - 4 * v[1] - 4 * v[2] - 9 * v[3]) / max(v[0], 40)
    if abs(n[0] - o[0]) <= max(10, .1 * o[0]): return 'oud' if fout(n) > fout(o) + .15 else 'nieuw'
    if van is not None and abs(van - o[0]) <= max(5, .04 * o[0]): return 'oud'
    if min(o[0], n[0]) < 1: return 'nieuw' if n[0] > o[0] else 'weg' if o[0] > 20 else 'nieuw'
    r = n[0] / o[0]
    if .7 <= r <= 1.43: return 'nieuw'
    schaal = [y / x for x, y in zip(o[1:], n[1:]) if x >= 2 and y > 0]
    if not schaal or any(abs(math.log(s / r)) > .3 for s in schaal): return 'nieuw'  # really other values
    w = woorden(oud[1]); m = next((gewoon[x] for x in reversed(w) if x in gewoon), None)
    if m is None: return 'weg'
    a, b = abs(math.log(o[0] / m)), abs(math.log(n[0] / m))
    return 'weg' if min(a, b) > .5 or abs(a - b) < .2 else 'oud' if a < b else 'nieuw'
def eenheid(q):
    return 'ml' if re.search(r'\d\s*(ml|cl|dl|l|liter|litre)\b', q, re.I) and not re.search(r'\d\s*(g|gr|gram|kg)\b', q, re.I) else 'g'
def main(pad, oudpad=None):
    oud = {}; kj_van = {}; nul = lambda r: all(float(x) == 0 for x in r[5:9])
    for l in open(oudpad or here / 'catalogus.tsv', encoding='utf-8'):
        if l[0] != '#':
            r = [clean(x) for x in l.rstrip('\n').split('\t')]; oud[r[0]] = (r + [''] * 10)[:10]
    tel = collections.Counter(); uit = {}; namen = {}; vast = {}
    for l in open(here / 'catalogus_nagelezen.txt', encoding='utf-8'):
        if l[0] != '#': r = l.rstrip('\n').split('\t'); vast[r[0]] = [float(x) for x in r[2:6]]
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
        if g in vast and f is None and vast[g][3] == 0: f = 0.0
        if f is None:
            f = vet_uit_rest(kcal, kj, p, c, num(r['fiber_100g']) or 0, naam + ' ' + r['categories_tags'])
            if f is not None: tel['vet uitgerekend'] += 1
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
        kj_van[g] = None if kj is None else kj / 4.184
        if nul(uit[g]) and not mag_nul(naam, r['categories_tags']):
            tel['niets ingevuld'] += 1; namen[g] = [naam[:90], merk]; del uit[g]
            if o and nul(o): del oud[g]
            continue
        tel['goed'] += 1
    zeker = {g for g in vast if g in uit and all(abs(float(a) - b) <= .15 for a, b in zip(uit[g][5:9], vast[g]))}
    tel['nagelezen'] = len(zeker)
    for g in zeker: oud.pop(g, None)
    gewoon = soort(uit.values())
    for g, o in oud.items():
        if g not in uit or not klopt(o[1], *map(float, o[5:9])): continue
        k = kies(o, uit[g], kj_van[g], gewoon); tel['oud tegen nieuw: ' + k] += 1
        if k == 'oud': uit[g] = o[:10] + [uit[g][10]]
        if k == 'weg': namen[g] = [o[1], o[2]]
    weg = {g for g in uit if g in namen and g not in zeker}
    for g, r in uit.items():  # clearly less than all other bread, peanut butter, ...: per portion
        if g not in zeker and not nul(r) and gewoon.get(kern(r[1]), 0) >= 200 and float(r[5]) < .3 * gewoon[kern(r[1])]: weg.add(g); namen[g] = [r[1], r[2]]; tel['veel te laag voor zijn soort'] += 1
    for g in weg: uit.pop(g, None); oud.pop(g, None)
    for g, o in oud.items():
        if g not in uit and not (nul(o) and not mag_nul(o[1])) and klopt(o[1], *map(float, o[5:9])): uit[g] = (o + ['0'])[:11]; tel['uit oude lijst gehouden'] += 1
    for g in uit: namen.pop(g, None)
    namen = {g: x for g, x in namen.items() if not NOFOOD.search(x[0]) and not MERKNF.match(x[1])}
    schrijf = lambda n, kop, rijen: (here / n).write_text(kop + '\n'.join('\t'.join(x) for x in rijen) + '\n', encoding='utf-8', newline='\n')
    schrijf('catalogus.tsv', KOP, [uit[g] for g in sorted(uit)])
    schrijf('catalogus_namen.tsv', KOPN, [[g, *namen[g]] for g in sorted(namen)])
    print(dict(tel), 'lijst', len(uit), 'alleen naam', len(namen))
if __name__ == '__main__': main(*sys.argv[1:3])
