"""Prepared nutrition contract, not execution evidence or a budget grant.

No IO, domain execution or generated source data. Selectors consume the captured
B state; checks consume a separately read after-state. Frozen nutrition model:
nutrition-rules-demo/model.js amount/sum/context/calculate; domain.cjs edit,
confirm/apply/restore. Main's source manifest binds their actual bytes.
"""
import copy
import json


class NutritionError(ValueError):
    pass


def require(value, code):
    if not value:
        raise NutritionError(code)


def relevant(step):
    # Negative intake tests have different invariants; never select by prefix.
    return step.id in {
        'B_nutrition_item','B_nutrition_item_replay','B_nutrition_item_altered',
        'B_nutrition_item_stale','B_nutrition_wrong_version','B_nutrition_confirm',
        'B_nutrition','B_invalidated','B_nutrition_confirm2','B_nutrition_apply',
        'B_nutrition_apply_replay','B_nutrition_restore','B_nutrition_restore_unconfirmed',
        'B_nutrition_restore_confirm','B_nutrition_restore_apply',
        *('B_nutrition_fault_'+f for f in ('after_head','after_revision','after_receipt','after_outbox'))}


def capture(state):
    require(state.get('route') == 'B' and state.get('consent') is True,
            'nutrition_baseline_scope')
    require(state.get('review') is None, 'nutrition_baseline_pending')
    nutrition(state['active']['nutrition'], state)
    return copy.deepcopy(state)


def data(name, state, baseline):
    require(baseline is not None, 'nutrition_baseline_missing')
    plan = baseline['active']['nutrition']
    row = plan['meals'][0]['items'][0]
    catalog = baseline['pair']['nutrition']['fixture']['catalog']
    if name == 'nutrition_restore':
        return {'version': baseline['active']['version']}
    if name == 'nutrition':
        return {'domain': 'nutrition_portion', 'value': {'meal': 0, 'item': 0, 'grams': 225}}
    require(name in ('nutrition_item', 'nutrition_altered', 'nutrition_wrong_version'), 'nutrition_selector')
    food, item = 'potato', 0
    source_row = plan['meals'][0]['items'][item]
    options = [x for x in source_row['alternatives'] if x['id'] == food]
    require(len(options) == 1, 'nutrition_fixture_option_missing')
    foods = [x for x in catalog['foods'] if x['id'] == food and x['version'] == options[0]['version']]
    require(len(foods) == 1, 'nutrition_fixture_food_missing')
    grams = source_row['grams'] if name != 'nutrition_altered' else 225
    require(name != 'nutrition_altered' or grams != row['grams'], 'nutrition_fixture_delta_missing')
    return {'domain': 'nutrition_item', 'value': {'meal': 0, 'item': item,
        'food': food, 'foodVersion': options[0]['version'] + (1 if name == 'nutrition_wrong_version' else 0),
        'grams': grams}}


def nutrition(plan, state):
    """Independent exact source/amount/sum check, never the domain's expected output."""
    fixture = state['pair']['nutrition']['fixture']; catalog = fixture['catalog']; intake = fixture['intake']
    require(plan['source'] == json.dumps(catalog, separators=(',', ':'), ensure_ascii=False) and
            plan['intake'] == json.dumps(intake, separators=(',', ':'), ensure_ascii=False), 'nutrition_source_binding')
    require(plan['catalogId'] == catalog['id'] and plan['catalogVersion'] == catalog['version'],
            'nutrition_catalog')
    rules = [r for r in catalog['rules'] if (r['id'], r['version']) == (plan['ruleId'], plan['ruleVersion'])]
    require(len(rules) == 1 and len(catalog['rules']) == 1, 'nutrition_rule')
    rule = rules[0]; target_ref = intake['target']
    require(target_ref['status'] == 'known', 'nutrition_target_missing')
    targets = [t for t in catalog['targets'] if (t['id'], t['version']) ==
               (target_ref['value']['id'], target_ref['value']['version'])]
    require(len(targets) == 1 and plan['target'] == targets[0], 'nutrition_target')
    require(targets[0]['at'] <= state['clock'] < targets[0]['expires'], 'nutrition_target_expired')
    banned = set(intake['excluded']['value'] or []) | set(rule['excludedProducts'])
    allergens = set(intake['allergies']['value']) | set(rule['excludedAllergens'])
    keys = ('energy', 'protein', 'carb', 'fat'); totals = dict.fromkeys(keys, 0)
    for meal in plan['meals']:
        recipes = [r for r in catalog['recipes'] if r['id'] == meal['recipe'] and r['version'] == meal['recipeVersion']]
        require(len(recipes) == 1, 'nutrition_recipe')
        subtotal = dict.fromkeys(keys, 0)
        require(len(meal['items']) == len(rule['categories']), 'nutrition_items')
        for index, row in enumerate(meal['items']):
            foods = [f for f in catalog['foods'] if (f['id'], f['version']) == (row['food'], row['foodVersion'])]
            require(len(foods) == 1, 'nutrition_food_version'); food = foods[0]
            category = rule['categories'][index]; bounds = rule['portions'][category]
            require(food['category'] == category and food['id'] in rule['substitutions'][category], 'nutrition_category')
            require(food['id'] not in banned and not banned.intersection(food['ingredients']) and
                    not allergens.intersection(food['allergens'] + food['mayContain']), 'nutrition_excluded')
            grams = row['grams']
            require(type(grams) is int and bounds['min'] <= grams <= bounds['max'] and
                    (grams - bounds['min']) % bounds['step'] == 0 and row['bounds'] == bounds, 'nutrition_portion')
            require(row['per100'] == food['nutrients'], 'nutrition_per100')
            for key in keys:
                product = food['nutrients'][key] * grams
                require(type(product) is int and abs(product) <= 9007199254740991 and product % 100 == 0,
                        'nutrition_arithmetic')
                require(row['nutrients'][key] == product // 100, 'nutrition_amount')
                subtotal[key] += product // 100
        require(meal['totals'] == subtotal, 'nutrition_subtotal')
        for key in keys: totals[key] += subtotal[key]
    require(plan['total'] == totals and all(abs(x) <= 9007199254740991 for x in totals.values()), 'nutrition_total')
    require(all(plan['target']['bounds'][k]['min'] <= totals[k] <= plan['target']['bounds'][k]['max']
                for k in keys), 'nutrition_target_bounds')
    require(plan['difference'] == {k: totals[k] - plan['target']['totals'][k] for k in keys}, 'nutrition_difference')


def check(step, before, after, baseline, request):
    """Called on actual after-snapshot; outer write pair/terminal remains mandatory."""
    require(baseline is not None, 'nutrition_baseline_missing')
    if step.outcome in ('denied', 'stale', 'injected', 'replay'):
        require(before == after, 'nutrition_nonmutation')
        return
    require(after['revision'] == before['revision'] + 1, 'nutrition_revision')
    require(after['pair'] == before['pair'], 'nutrition_source_changed')
    if step.action in ('edit', 'confirm', 'restore'):
        for key in ('active', 'history', 'records', 'recordHistory'):
            require(after[key] == before[key], 'nutrition_proposal_preservation')
        review = after['review']; target = review['target']
        require(review['base'] == before['active']['version'] and review['source'] == after['sourceHash'],
                'nutrition_review_binding')
        require(target['training'] == baseline['active']['training'], 'nutrition_training_changed')
        nutrition(target['nutrition'], after)
        if step.action == 'confirm':
            require(review == {**before['review'], 'member': True}, 'nutrition_confirmation')
        else:
            require(review['member'] is False and review['trainer'] is False, 'nutrition_approval_invalidated')
            require(review['kind'] == ('restore' if step.action == 'restore' else request['data']['domain']), 'nutrition_review_kind')
            if step.action == 'restore':
                require(review['restores'] == baseline['active']['version'] and
                        target['nutrition'] == baseline['active']['nutrition'], 'nutrition_restore_baseline')
            else:
                d = request['data']['value']; prior = before['review']['target'] if before['review'] else before['active']
                expected = copy.deepcopy(prior['nutrition']['meals'])
                require(len(target['nutrition']['meals']) == len(expected), 'nutrition_meal_count')
                require({k:v for k,v in target.items() if k!='nutrition'} ==
                        {k:v for k,v in prior.items() if k!='nutrition'}, 'nutrition_other_plan_changed')
                for mi, meal in enumerate(target['nutrition']['meals']):
                    require({k:v for k,v in meal.items() if k not in ('items','totals')} ==
                            {k:v for k,v in expected[mi].items() if k not in ('items','totals')}, 'nutrition_meal_binding')
                    for ii, row in enumerate(meal['items']):
                        old = expected[mi]['items'][ii]
                        if (mi, ii) == (d['meal'], d['item']):
                            require(row['food'] == d.get('food', old['food']) and row['grams'] == d['grams'] and
                                    row['foodVersion'] == d.get('foodVersion', old['foodVersion']), 'nutrition_requested_item')
                        else:require(row == old, 'nutrition_other_item_changed')
        return
    require(step.action == 'apply', 'nutrition_action')
    prior = before['review']; require(prior is not None and prior['member'] is True, 'nutrition_apply_confirmation')
    expected = {**copy.deepcopy(prior['target']), 'version': before['active']['version'] + 1}
    require(after['active'] == expected and after['active']['training'] == baseline['active']['training'], 'nutrition_apply_content')
    nutrition(after['active']['nutrition'], after)
    require(after['review'] is None and len(after['history']) == len(before['history']) + 1 and
            after['history'][:-1] == before['history'], 'nutrition_history_prefix')
    last = after['history'][-1]
    require(last['restores'] == prior['restores'] and last['version'] == expected['version'] and
            last['nutrition'] == expected['nutrition'] and last['training'] == expected['training'] and
            last['approvals'] == {'member': True, 'trainer': None}, 'nutrition_history_binding')
    if step.id == 'B_nutrition_restore_apply':
        require(after['active']['version'] == baseline['active']['version'] + 2 and
                after['active']['nutrition'] == baseline['active']['nutrition'] and
                last['restores'] == baseline['active']['version'], 'nutrition_restore_result')


def register(steps):
    return {'status': 'PREPARED_NOT_EXECUTED', 'READY': False,
        'entries': [{'step': s.id, 'selector': s.data, 'action': s.action, 'outcome': s.outcome,
                     'repeat': s.repeat, 'fault': s.fault, 'total_bound': None}
                    for s in steps if relevant(s)],
        'baseline': 'B_nutrition_item before snapshot; B state, active version, sources and history',
        'checks': 'independent after-snapshot plus existing audit write pair and protocol terminal',
        'unknowns': ['Auth/internal SQL', 'HTTP reads', 'connection lifecycle', 'observers',
                     'WAL/IO', 'cleanup/safety', 'elapsed time'],
        'not_covered': ['actual negative intake/allergy/target-source execution',
                        'actual nutrition browser writes', 'actual PG/Auth execution'],
        'total_bound': None, 'unknown_is_zero': False,
        'browser_nutrition_writes_proven': False, 'execution_allowed': False}
