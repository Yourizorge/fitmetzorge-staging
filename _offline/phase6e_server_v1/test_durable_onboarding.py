"""Youri AI onboarding (claude/youri-intake) against the REAL loopback PostgreSQL 17.

Uses its OWN disposable database fmz_staging_lokaal_test_intake (dropped/recreated
by this test only), so it never touches fmz_staging_lokaal or the shared
fmz_staging_lokaal_test database of the existing suite. Synthetic accounts only.
Run from this directory:  py -3.13 -m unittest test_durable_onboarding -v

Set FMZ_DURABLE_EXISTING_SUITE=1 to also run the existing test_durable_local
classes against this same unique database (module constant patched in-process;
the shared default in test_durable_local.py stays unchanged).
"""
import json,os,unittest
import durable_local as L
import test_durable_local as base
from store import SCHEMA

TEST_DB='fmz_staging_lokaal_test_intake'
base.TEST_DB=TEST_DB  # in-process only: App/admin() of the existing helpers use this DB
M3=L.ONBOARDING_ACCOUNTS['member3'];M4=L.ONBOARDING_ACCOUNTS['member4']
ANSWERS={'goal':'fitness','experience':'beginner','frequency':2,'days':['mon','tue','thu','fri'],'minutes':30,
         'equipment':['mat','dumbbell','band'],'favorites':[],'excluded':[],'avoid':['deep_knee'],'health':'none',
         'body':{'age':34,'height':180,'weight':78}}


class DurableOnboarding(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.env=L.read_env()
        cls.boot=L.bootstrap(cls.env,TEST_DB,recreate=True)
        cls.app=base.App();cls.app.start()
    @classmethod
    def tearDownClass(cls):
        cls.app.stop()

    def ext(self,c,view,operation,data=None):
        return c.post('/api/extensions',{'workspace':view['workspace'],'version':view['version'],'operation':operation,'input':data or {}})

    def test_1_seed_is_separate_and_idempotent(self):
        self.assertIn('member3:primary',self.boot['seeded']);self.assertIn('member4:primary',self.boot['seeded'])
        self.assertNotIn('member3:workout',self.boot['seeded'])
        again=L.bootstrap(self.env,TEST_DB)
        self.assertEqual((again['seeded'],again['applied_migrations']),([],[]))
        c=base.Client(self.app.port);self.assertEqual(c.login('member3')[0],200)
        status,body=c.today();self.assertEqual(status,200)
        self.assertEqual([v['workspace'] for v in body['views']],[M3['primary']])
        v=body['views'][0]
        self.assertEqual((v['actor'],v['role'],v['state']['route'],v['capabilities']['registration12']),(M3['user'],'member','B',False))

    def test_2_fresh_onboarding_persists_across_restart(self):
        c=base.Client(self.app.port);c.login('member3');v=c.view(M3['primary'])
        status,read=self.ext(c,v,'youri_onboarding_read');self.assertEqual(status,200,read)
        self.assertEqual((read['eligible'],read['phase'],read['access']['ai']),(True,'intake',True))
        status,adj=self.ext(c,v,'youri_onboarding_adjust',{'answers':ANSWERS,'chip':'focus_legs','language':'nl'})
        self.assertEqual(status,200,adj);proposal=adj['proposal'];self.assertEqual(proposal['status'],'proposal')
        self.assertEqual(c.view(M3['primary'])['version'],v['version'],'proposals never write')
        def act(action,data=None):
            cur=c.view(M3['primary']);status,r=c.act(M3['primary'],cur['version'],action,data)
            self.assertEqual(status,200,(action,r));return c.view(M3['primary'])
        # Existing Route B path: intake -> build (proposal) ; restart ; confirm ; restart ; apply
        act('intake',proposal['request']['data']);saved=act('build')
        self.assertEqual(saved['state']['review']['kind'],'joint_plan');self.assertEqual(saved['state']['active']['version'],1)
        self.assertEqual(saved['state']['review']['target']['training'],proposal['plan'])
        self.assertEqual(saved['state']['pair']['training']['fixture']['intake'],proposal['request']['data']['training'])
        self.app.stop();self.app.start()
        c=base.Client(self.app.port);c.login('member3');again=c.view(M3['primary'])
        self.assertEqual(again['state'],saved['state'])
        status,read=self.ext(c,again,'youri_onboarding_read');self.assertEqual(read['phase'],'proposal_saved')
        self.assertEqual(read['review']['plan_hash'],proposal['plan_hash'])
        confirmed=act('confirm');self.assertTrue(confirmed['state']['review']['member']);self.assertEqual(confirmed['state']['active']['version'],1)
        self.app.stop();self.app.start()
        c=base.Client(self.app.port);c.login('member3')
        applied=act('apply');self.assertEqual(applied['state']['active']['version'],2)
        self.assertEqual(applied['state']['active']['training'],proposal['plan'])
        self.app.stop();self.app.start()
        c=base.Client(self.app.port);c.login('member3');final=c.view(M3['primary'])
        self.assertEqual(final['state'],applied['state'])
        status,read=self.ext(c,final,'youri_onboarding_read');self.assertEqual(read['phase'],'active')
        with base.admin() as db:
            row=db.execute('select version,state_text from '+SCHEMA+'.workspaces where id=%s',[M3['primary']]).fetchone()
            state=json.loads(row['state_text'])
            self.assertEqual(row['version'],final['version'])
            self.assertEqual(state['active']['training'],proposal['plan'])
            self.assertEqual(state['pair']['nutrition']['fixture']['intake']['age'],{'status':'known','value':34})
            self.assertEqual([h.get('kind') for h in state['history']],['original','joint_plan'])
            self.assertEqual(db.execute('select count(*) n from '+SCHEMA+'.requests where workspace_id=%s',[M3['primary']]).fetchone()['n'],final['version'])

    def test_3_free_account_standard_plan_and_no_adjust(self):
        c=base.Client(self.app.port);c.login('member4');v=c.view(M4['primary'])
        status,read=self.ext(c,v,'youri_onboarding_read')
        self.assertEqual((read['access']['ai'],read['access']['tier'],read['access']['offer']['creates_trial']),(False,'free',False))
        status,p=self.ext(c,v,'youri_onboarding_propose',{'answers':ANSWERS,'language':'en'})
        self.assertEqual((status,p['proposal']['status'],p['proposal']['coaching'],p['chips']),(200,'proposal',None,[]))
        status,r=self.ext(c,v,'youri_onboarding_adjust',{'answers':ANSWERS,'chip':'shorter','language':'en'})
        self.assertNotEqual(status,200)
        # Existing accounts are not onboarded.
        c2=base.Client(self.app.port);c2.login('member');m=c2.view(L.ACCOUNTS['member']['primary'])
        status,read=self.ext(c2,m,'youri_onboarding_read');self.assertEqual((read['eligible'],read['phase']),(False,'not_new_account'))


if os.environ.get('FMZ_DURABLE_EXISTING_SUITE')=='1':
    UnitBoundaries=base.UnitBoundaries;DurableChain=base.DurableChain

if __name__=='__main__':unittest.main()
