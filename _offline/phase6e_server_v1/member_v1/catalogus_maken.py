"""Build member_v1/catalogus.tsv from the reviewed Open Food Facts release in supabase/catalog
(24,458 Dutch products, ODbL-1.0, 'Open Food Facts contributors'). Run: py -3.13 member_v1/catalogus_maken.py"""
import csv, pathlib
csv.field_size_limit(10**8)
here = pathlib.Path(__file__).resolve().parent
src = here.parents[2] / 'supabase' / 'catalog' / '20260825_phase4_off_catalog'
clean = lambda s: ' '.join(str(s or '').replace('\t', ' ').split())
num = lambda s: ('%.1f' % float(s)).rstrip('0').rstrip('.') if s not in (None, '') else '0'
alt = {}
for n in csv.DictReader(open(src / '20260825_phase4_off_product_names.csv', encoding='utf-8')):
    if n['lifecycle_status'] == 'active' and n['name_type'] in ('primary', 'localized', 'generic') and n['language_code'] in ('nl', 'und', 'en'):
        alt.setdefault(n['product_id'], set()).add(clean(n['name']).lower())
out = []
for p in csv.DictReader(open(src / '20260825_phase4_off_products.csv', encoding='utf-8')):
    if p['lifecycle_status'] != 'active' or p['quality_status'] != 'complete':
        continue
    name = clean(p['product_name_nl'] or p['product_name'])
    if not name or not p['normalized_gtin14'].isdigit():
        continue
    extra = sorted(a for a in alt.get(p['id'], ()) if a and a != name.lower())[:3]
    out.append('\t'.join([p['normalized_gtin14'], name[:90], clean(p['brand'])[:40], clean(p['quantity_text'])[:20],
        'ml' if p['nutrition_basis'] == 'per_100_ml' else 'g', num(p['energy_kcal_100']), num(p['protein_grams_100']),
        num(p['carbohydrate_grams_100']), num(p['fat_grams_100']), ' | '.join(extra)[:160]]))
out.sort()
(here / 'catalogus.tsv').write_text('# gtin14\tnaam\tmerk\tinhoud\teenheid\tkcal\teiwit\tkoolh\tvet\tandere namen  (per 100 g/ml; Open Food Facts contributors, ODbL-1.0)\n' + '\n'.join(out) + '\n', encoding='utf-8', newline='\n')
print(len(out))
