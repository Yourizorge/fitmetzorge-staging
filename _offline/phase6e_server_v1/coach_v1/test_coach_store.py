"""coach_v1 persistence + consent-checked member_view against the REAL loopback PostgreSQL 17.

Own disposable database fmz_staging_lokaal_test_coach (dropped/recreated).
Synthetic data only. Run from _offline/phase6e_server_v1:
    py -3.13 -m unittest coach_v1.test_coach_store -v
"""
import json,pathlib,sys,unittest
HERE=pathlib.Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import durable_local as L
import coach_store as C

DB='fmz_staging_lokaal_test_coach'
T='16000000-0000-4000-8000-000000000009'   # Youri (trainer A)
B='16000000-0000-4000-8000-0000000000b2'   # synthetic trainer B
M='16000000-0000-4000-8000-000000000003'   # member3
N='16000000-0000-4000-8000-000000000004'   # member4


def setUpModule():
    L.bootstrap(L.read_env(),DB,recreate=True)


def store():return C.CoachStore(L.dsn_for(L.read_env(),DB),L.primary_workspaces())


def call(s,**x):return json.loads(s.handle_line(json.dumps({'coach':1,'id':7,**x})))


def doc(revision,**relations):
    return {'revision':revision,'snoozed':{},'relations':{m:{'active':a,'since':1,'consent':c,'consent_at':None,'notes':[],'events':[]} for m,(a,c) in relations.items()}}


class CoachStore(unittest.TestCase):
    def test_a_migration_own_schema_once(self):
        s=store()
        self.assertFalse(s.ensure())
        with s.connect(autocommit=True) as db:
            tables={r['table_name'] for r in db.execute("select table_name from information_schema.tables where table_schema='fmz_coach_local'")}
        self.assertEqual(tables,{'migrations','docs','photos','appointments'})

    def test_b_put_load_list_and_conflict(self):
        s=store()
        self.assertEqual(call(s,op='put',key=B,revision=0,doc=doc(1))['revision'],1)
        self.assertEqual(call(s,op='put',key=B,revision=0,doc=doc(1))['code'],'store_conflict')
        self.assertEqual(call(s,op='load',key=B)['doc']['revision'],1)
        self.assertEqual(call(s,op='load',key='owner')['code'],'request_invalid')
        self.assertIn(B,[d['key'] for d in call(s,op='list')['docs']])

    def test_b2_full_document_still_accepts_small_changes(self):
        # Withdrawing consent must work even when the trainer's document is full.
        s=store();K='16000000-0000-4000-8000-0000000000b3'
        big=doc(1,**{M:(True,True)});big['relations'][M]['notes']=[{'id':'n','at':1,'text':''}]
        big['relations'][M]['notes'][0]['text']='x'*(C.MAX_DOC-3-len(json.dumps(big)))
        self.assertEqual(len(json.dumps(big)),C.MAX_DOC-3)
        self.assertEqual(call(s,op='put',key=K,revision=0,doc=big)['revision'],1)
        grow=json.loads(json.dumps(big));grow['revision']=2;grow['relations'][M]['notes'].append({'id':'m','at':2,'text':'y'*2000})
        self.assertEqual(call(s,op='put',key=K,revision=1,doc=grow)['code'],'store_capacity')
        off=json.loads(json.dumps(big));off['revision']=2;off['relations'][M]['consent']=False;off['relations'][M]['consent_at']=1797000000000
        self.assertGreater(len(json.dumps(off)),C.MAX_DOC)
        self.assertEqual(call(s,op='put',key=K,revision=1,doc=off)['revision'],2)

    def test_c_member_view_rules(self):
        s=store()
        self.assertEqual(call(s,op='member_view',trainer=T,member=M)['code'],'no_relation')
        call(s,op='put',key=T,revision=0,doc=doc(1,**{M:(True,False),N:(False,True)}))
        self.assertEqual(call(s,op='member_view',trainer=T,member=M)['code'],'no_consent')       # no consent
        self.assertEqual(call(s,op='member_view',trainer=T,member=N)['code'],'no_relation')      # inactive relation refused
        call(s,op='put',key=T,revision=1,doc=doc(2,**{M:(True,True),N:(False,True)}))
        r=call(s,op='member_view',trainer=T,member=M)
        self.assertTrue(r['ok'])
        self.assertEqual(set(r['view']),{'health','recovery','workouts','intakes','plan_version','review','sleep','scores','nutrition'})
        self.assertEqual(r['view']['health'],False)
        # trainer b cannot read a: B has its own (empty) document
        self.assertEqual(call(s,op='member_view',trainer=B,member=M)['code'],'no_relation')
        # unknown member (relation but no workspace) -> not_found
        X='16000000-0000-4000-8000-0000000000ff'
        call(s,op='put',key=T,revision=2,doc=doc(3,**{M:(True,True),X:(True,True)}))
        self.assertEqual(call(s,op='member_view',trainer=T,member=X)['code'],'not_found')
        self.assertEqual(call(s,op='member_view',trainer='x',member=M)['code'],'request_invalid')

    def test_d_projection_is_minimal(self):
        state={'healthLatch':True,'recovery':{'reportedRecovery':'low','health':'injury','rows':[1]},'intakeHistory':[{},{}],
               'workoutClosures':[{'at':5,'summary':{'recorded':4,'lines':['secret']}}],'active':{'version':3},'status':'ready',
               'facts':['private'],'records':[1]}
        self.assertEqual(C.project(state),{'health':True,'recovery':{'reported':'low','health':'injury'},
            'workouts':[{'at':5,'sets':4}],'intakes':2,'plan_version':3,'review':'ready',
            'sleep':[],'scores':[],'nutrition':{'target':None,'today':{'eaten':0,'total':0},'days':[]}})

    def test_e_projection_trackers_without_food_names(self):
        D=86400000
        rows=[{'metric':'sleep','day':2*D,'value':420,'unit':'min'},{'metric':'sleep','day':1*D,'value':480,'unit':'min'},
              {'metric':'recovery','day':1*D,'value':7,'unit':'score_1_10'},{'metric':'sleep','day':3*D,'value':'x'}]
        item=lambda e:{'name':['Havermout'],'nutrients':{'energy':e,'protein':10000}}
        state={'recovery':{'rows':rows},
               'active':{'version':1,'nutrition':{'meals':[{'items':[item(400000),item(300000)]}]}},
               'records':[{'kind':'nutrition','label':'Havermout','actual':{'state':'eaten','grams':80}},
                          {'kind':'nutrition','label':'Kwark','actual':{'state':'missing','grams':None}},{'kind':'training','actual':{}}],
               'dayHistory':[{'id':'d1','summary':{'recorded':3,'total':4,'totals':{'energy':1650000,'protein':98000,'carb':1,'fat':2}},'rows':['secret']}]}
        v=C.project(state)
        self.assertEqual(v['sleep'],[{'day':1*D,'minutes':480},{'day':2*D,'minutes':420}])
        self.assertEqual(v['scores'],[{'day':1*D,'score':7}])
        self.assertEqual(v['nutrition'],{'target':{'kcal':700,'protein':20},'today':{'eaten':1,'total':2},
            'days':[{'recorded':3,'total':4,'kcal':1650,'protein':98}]})
        self.assertNotIn('Havermout',str(v));self.assertNotIn('secret',str(v))


class Photos(unittest.TestCase):
    def test_photos_gate_review_and_member_view(self):
        import base64
        s=store();png=base64.b64encode(b'\x89PNG\r\n\x1a\n'+b'0'*20).decode()
        with s.connect(autocommit=True) as db:db.execute('delete from fmz_coach_local.photos')
        call(s,op='put',key=T,revision=0,doc=doc(1,**{M:(True,False)})) if s.load(T) is None else None
        rev=(s.load(T) or {}).get('revision',0)
        s.put(T,rev,doc(rev+1,**{M:(True,False)}))
        put=lambda **x:call(s,op='photo_put',trainer=T,member=M,photo='ph1',at=5,mime='image/png',data=png,note='',**x)
        self.assertEqual(put()['code'],'no_consent')
        s.put(T,rev+1,doc(rev+2,**{M:(True,True)}))
        self.assertTrue(put()['ok'])
        self.assertEqual(call(s,op='photo_put',trainer=T,member=M,photo='ph2',at=5,mime='image/jpeg',data=png,note='')['code'],'photo_invalid')
        self.assertEqual(call(s,op='photo_put',trainer=T,member=M,photo='ph3',at=5,mime='image/png',data='AAA',note='')['code'],'photo_invalid')
        self.assertEqual(call(s,op='photo_list',trainer=T,member=M,who='trainer')['photos'],
                         [{'id':'ph1','at':5,'mime':'image/png','note':'','status':'nieuw','comment':'','reviewed_at':None}])
        self.assertEqual(call(s,op='photo_get',trainer=T,member=M,photo='ph1',who='trainer')['data'],png)
        self.assertTrue(call(s,op='photo_review',trainer=T,member=M,photo='ph1',comment='Netjes',at=9)['ok'])
        s.put(T,rev+2,doc(rev+3,**{M:(True,False)}))
        self.assertEqual(call(s,op='photo_get',trainer=T,member=M,photo='ph1',who='trainer')['code'],'no_consent')
        mine=call(s,op='photo_list',trainer=T,member=M,who='member')['photos']
        self.assertEqual((mine[0]['status'],mine[0]['comment']),('bekeken','Netjes'))
        self.assertEqual(call(s,op='photo_get',trainer=T,member=N,photo='ph1',who='member')['code'],'not_found')


class Appointments(unittest.TestCase):
    def test_put_list_get_update(self):
        s=store();T='16000000-0000-4000-8000-0000000000b4'
        row=lambda i,**x:{'id':i,'member':M,'date':'2026-12-22','time':'10:00','duration':60,'type':'Personal training','location':'',
                          'note':'','private_note':'geheim','reminder':1440,'series':None,'at':5,**x}
        self.assertEqual(call(s,op='appt_put',trainer=T,rows=[row('c1'),row('c2',date='2026-12-29',series='s1')]),{'coach':1,'id':7,'ok':True})
        self.assertEqual(call(s,op='appt_put',trainer=T,rows=[row('c3'),row('c1')])['code'],'store_conflict')
        self.assertEqual(call(s,op='appt_get',trainer=T,appt='c3')['code'],'not_found')
        for bad in ({'time':'9:00'},{'date':'2026-02-30'},{'duration':7},{'reminder':30},{'type':''},{'member':'x'}):
            self.assertEqual(call(s,op='appt_put',trainer=T,rows=[row('c9',**bad)])['code'],'request_invalid',bad)
        l=call(s,op='appt_list',trainer=T,**{'from':'2026-12-01','to':'2026-12-31'},member=None)['rows']
        self.assertEqual([r['id'] for r in l],['c1','c2']);self.assertEqual((l[0]['status'],l[0]['attendance'],l[0]['revision'],l[0]['private_note']),('planned',None,1,'geheim'))
        self.assertEqual(call(s,op='appt_list',trainer=T,**{'from':'2026-01-01','to':'2026-12-31'},member=None)['code'],'request_invalid')
        u=call(s,op='appt_update',trainer=T,appt='c1',revision=1,set={'time':'11:00','attendance':'attended'},at=9)
        self.assertEqual((u['ok'],u['row']['time'],u['row']['attendance'],u['row']['revision']),(True,'11:00','attended',2))
        self.assertEqual(call(s,op='appt_update',trainer=T,appt='c1',revision=1,set={'time':'12:00'},at=9)['code'],'store_conflict')
        for bad in ({'status':'weg'},{'member':M},{'time':'24:00'},{}):
            self.assertEqual(call(s,op='appt_update',trainer=T,appt='c1',revision=2,set=bad,at=9)['code'],'request_invalid',bad)
        self.assertEqual(call(s,op='appt_get',trainer=T,appt='c1')['row']['time'],'11:00')

    def test_planned_limit_counts_today_and_later(self):
        s=store();T='16000000-0000-4000-8000-0000000000b5'
        row=lambda i,d:{'id':i,'member':M,'date':d,'time':'10:00','duration':60,'type':'Personal training','location':'','note':'',
                        'private_note':'','reminder':0,'series':None,'at':5}
        for b in range(25):
            self.assertTrue(call(s,op='appt_put',trainer=T,today='2026-12-17',rows=[row(f'q{b}-{i}',f'2025-0{1+b%9}-1{i%9}') for i in range(12)])['ok'])
        self.assertEqual(call(s,op='appt_put',trainer=T,today=None,rows=[row('old','2026-12-20')])['code'],'store_capacity')
        self.assertTrue(call(s,op='appt_put',trainer=T,today='2026-12-17',rows=[row('new','2026-12-20')])['ok'])
        self.assertEqual(call(s,op='appt_put',trainer=T,today='2026-02-30',rows=[row('bad','2026-12-20')])['code'],'request_invalid')
