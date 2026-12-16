"""Youri AI adapted-day registration (owner decision OB-10) against the REAL
loopback PostgreSQL 17 service, through the durable local app.

Own disposable database fmz_staging_lokaal_test_youri_dag (the existing
database_name guard only admits the fmz_staging_lokaal prefix and only *_test*
databases may be recreated). Synthetic accounts only; LOCAL TEST LOGIN.
Run from this directory:  py -3.13 -m unittest test_youri_day_durable -v
"""
import json,unittest,uuid
import psycopg
from psycopg.rows import dict_row
import durable_local as L
import test_durable_local as T  # reuse Client/App helpers (module import: its tests are not collected here)
from store import SCHEMA

DB='fmz_staging_lokaal_test_youri_dag'
M2=L.ACCOUNTS['member2'];M1=L.ACCOUNTS['member']


def admin():
    return psycopg.connect(L.dsn_for(L.read_env(),DB),autocommit=True,row_factory=dict_row)


class App(T.App):
    def start(self):
        previous=T.TEST_DB;T.TEST_DB=DB
        try:return super().start()
        finally:T.TEST_DB=previous


class YouriDayDurable(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.env=L.read_env();L.bootstrap(cls.env,DB,recreate=True)
        cls.app=App();cls.app.start()
    @classmethod
    def tearDownClass(cls):
        cls.app.stop()

    def ext(self,c,view,operation,data):
        return c.post('/api/extensions',{'workspace':view['workspace'],'version':view['version'],'operation':operation,'input':data})

    def test_registration_survives_restart_and_plan_is_unchanged(self):
        c=T.Client(self.app.port);self.assertEqual(c.login('member2')[0],200)
        primary=c.view(M2['primary']);work=c.view(M2['workout'])
        with admin() as db:plan_sha=db.execute('select state_sha,version from '+SCHEMA+'.workspaces where id=%s',[M2['primary']]).fetchone()
        status,read=self.ext(c,primary,'youri_day_read',{})
        self.assertEqual(status,200);self.assertEqual(read['gate']['status'],'available');self.assertEqual(read['registrations'],[])
        status,body=self.ext(c,primary,'youri_day_propose',{'kind':'short','session':'demo','language':'nl','minutes':20,
                                                         'equipment':['mat','band'],'supersets':True,'substitutions':True})
        self.assertEqual(status,200);p=body['proposal'];self.assertEqual(p['status'],'pending')
        self.assertTrue(p['result']['supersets']);self.assertTrue(any(x['substitute'] for x in p['result']['exercises']))
        status,body=self.ext(c,primary,'youri_day_decide',{'proposal':p['id'],'decision':'confirm','requestId':str(uuid.uuid4()),'choice':None})
        self.assertEqual((status,body['proposal']['status']),(200,'confirmed'))
        sets=[{'exercise':x['id'],'index':i+1,'reps':x['reps'],'load':None,'rir':x['rir'],'rpe':x['rpe'],'completed':i==0}
              for x in p['result']['exercises'] for i in range(x['sets'])]
        request_id=str(uuid.uuid4())
        status,body=self.ext(c,primary,'youri_day_register',{'proposal':p['id'],'requestId':request_id,'sets':sets})
        self.assertEqual(status,200,body)
        self.assertEqual(body['registration']['version'],work['version']+1)
        entry=body['registration']['entry']
        self.assertEqual(entry['marker'],'aangepast_door_youri_ai');self.assertTrue(entry['plan_unchanged'])
        # The database holds head, revision, request receipt and audit of ONE RegistrationStore transaction.
        with admin() as db:
            head=db.execute('select version,state_text from '+SCHEMA+'.workspaces where id=%s',[M2['workout']]).fetchone()
            self.assertEqual(head['version'],work['version']+1)
            state=json.loads(head['state_text']);self.assertEqual([d['id'] for d in state['youri_days']],[p['id']])
            self.assertEqual(sum(len(x['sets']) for x in state['youri_days'][0]['exercises']),len(sets),'only the adapted sets')
            self.assertEqual(state['records'],json.loads(db.execute('select state_text from '+SCHEMA+'.revisions where workspace_id=%s and version=0',[M2['workout']]).fetchone()['state_text'])['records'])
            rev=db.execute('select request_id from '+SCHEMA+'.revisions where workspace_id=%s and version=%s',[M2['workout'],head['version']]).fetchone()
            self.assertEqual(str(rev['request_id']),request_id)
            receipt=db.execute('select version from '+SCHEMA+'.requests where workspace_id=%s and request_id=%s',[M2['workout'],request_id]).fetchone()
            self.assertEqual(receipt['version'],head['version'])
            audit=db.execute('select count(*) n from '+SCHEMA+'.audit where workspace_id=%s and request_id=%s',[M2['workout'],request_id]).fetchone()
            self.assertEqual(audit['n'],3)
            self.assertEqual(db.execute('select state_sha,version from '+SCHEMA+'.workspaces where id=%s',[M2['primary']]).fetchone(),plan_sha,'original plan unchanged')
        # Restart the whole app (front + backend): the registration is read back from PostgreSQL.
        self.app.stop();self.app.start()
        c=T.Client(self.app.port);self.assertEqual(c.login('member2')[0],200)
        work=c.view(M2['workout'])
        self.assertEqual([d['id'] for d in work['state']['youri_days']],[p['id']])
        self.assertEqual(work['state']['youri_days'][0]['date'],entry['date'])
        primary=c.view(M2['primary'])
        status,read=self.ext(c,primary,'youri_day_read',{})
        self.assertEqual(read['registrations'][0]['id'],p['id'])
        # The other member never sees it and stays locked (no synthetic entitlement).
        c1=T.Client(self.app.port);self.assertEqual(c1.login('member')[0],200)
        self.assertNotIn('youri_days',c1.view(M1['workout'])['state'])
        status,body=self.ext(c1,c1.view(M1['primary']),'youri_day_propose',{'kind':'short','session':'demo','language':'nl','minutes':20,
                                                                         'equipment':None,'supersets':True,'substitutions':True})
        self.assertEqual(status,409)

    def test_direct_action_cannot_store_an_invalid_entry(self):
        c=T.Client(self.app.port);self.assertEqual(c.login('member2')[0],200)
        work=c.view(M2['workout'])
        status,body=c.act(M2['workout'],work['version'],'youri_day_register',{'entry':{'id':'x'}})
        self.assertEqual((status,body['code']),(403,'youri_entry'))
        self.assertEqual(c.view(M2['workout'])['version'],work['version'])


if __name__=='__main__':
    unittest.main()
