"""Youri AI notification persistence against the REAL loopback PostgreSQL 17.

Uses its own disposable database fmz_staging_lokaal_test_meldingen (dropped and
recreated here; the existing *_test guard of durable_local.py applies). It never
touches fmz_staging_lokaal or another agent's database. Synthetic accounts only.
Run from _offline/phase6e_server_v1:
    py -3.13 -m unittest youri_ai_v1.test_notify_store -v
"""
import json,os,pathlib,subprocess,sys,time,unittest,uuid
HERE=pathlib.Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent)]
import durable_local as L
import notify_store as N
from test_durable_local import Client,free_port

DB='fmz_staging_lokaal_test_meldingen'
ACTOR='16000000-0000-4000-8000-000000000002'
SETTINGS={'version':1,'enabled':{'training':True,'checkin':True,'mijlpaal':False,'motivatie':False},'push':True}
def note(key='a'*64,status='planned'):
    return {'op':'notification_put','record':{'key':key,'category':'checkin','local_date':'2026-12-16','local_time':'20:00','zone':'Europe/Amsterdam',
        'scheduled_at':1797447600000,'status':status,'reason':'planned','channels':[],
        'message':{'lang':'nl','title':'Youri AI','body':'Even inchecken?','template':'checkin','ref':'checkin:2026-12-16'},
        'history':[{'status':status,'at':1797400000000,'reason':'planned'}]}}


def setUpModule():
    L.bootstrap(L.read_env(),DB,recreate=True)


def dsn():return L.dsn_for(L.read_env(),DB)


class StoreContract(unittest.TestCase):
    def test_migration_applied_once_in_its_own_schema(self):
        N.NotifyStore(dsn())
        self.assertFalse(N.NotifyStore(dsn()).ensure())
        with N.NotifyStore(dsn()).connect(autocommit=True) as db:
            tables={r['table_name'] for r in db.execute("select table_name from information_schema.tables where table_schema='fmz_youri_local'")}
            self.assertEqual(tables,{'migrations','members','notifications','dismissals','push_subscriptions','push_outbox'})
            # The frozen candidate migrations and their bookkeeping are untouched.
            names=[r['name'] for r in db.execute('select name from fmz_local.migrations order by name')]
            self.assertTrue(all(not n.startswith('2026121') for n in names),names)

    def test_round_trip_conflicts_and_restart(self):
        actor='probe-'+uuid.uuid4().hex[:8]
        s=N.NotifyStore(dsn())
        self.assertEqual(s.load(actor)['revision'],0)
        self.assertEqual(s.apply(actor,0,[{'op':'settings','settings':SETTINGS},note(),
            {'op':'dismissal_put','record':{'id':'tip:2026-12-16','kind':'tip','local_date':'2026-12-16','at':1797400000000}},
            {'op':'subscription_put','record':{'id':'b'*64,'kind':'local_simulated','subscription':None,'at':1797400000000}}]),1)
        with self.assertRaises(N.Conflict):s.apply(actor,0,[note('c'*64)])          # stale revision
        with self.assertRaises(N.Conflict):s.apply(actor,1,[note()])                # duplicate key, nothing written
        self.assertEqual(s.load(actor)['revision'],1)
        s.apply(actor,1,[{'op':'notification_status','key':'a'*64,'status':'delivered','reason':'in_app_and_push_queued','at':1797447700000,'channels':['in_app','push']},
            {'op':'outbox_put','record':{'key':'d'*64,'notification_key':'a'*64,'status':'queued','payload':{'title':'Youri AI','body':'x','tag':'youri-checkin','url':'/','lang':'nl'},
             'history':[{'status':'queued','at':1797447700000,'reason':'delivery'}]}}])
        s.apply(actor,2,[{'op':'outbox_status','key':'d'*64,'status':'simulated_local','reason':'local_simulation_no_external_send','at':1797447800000}])
        for bad in ({'op':'drop'},{'op':'settings','settings':{'version':1}},{**note('e'*64),'extra':1},
                    {'op':'notification_status','key':'a'*64,'status':'sent','reason':'x','at':1797447700000}):
            with self.assertRaises(N.Invalid):s.apply(actor,3,[bad])
        state=N.NotifyStore(dsn()).load(actor)   # a fresh instance = after a restart
        self.assertEqual(state['revision'],3);self.assertEqual(state['settings'],SETTINGS)
        n=state['notifications'][0]
        self.assertEqual((n['status'],n['channels'],n['local_date'],n['scheduled_at']),('delivered',['in_app','push'],'2026-12-16',1797447600000))
        self.assertEqual([h['status'] for h in n['history']],['planned','delivered'])
        self.assertEqual(state['dismissals'],[{'id':'tip:2026-12-16','kind':'tip','local_date':'2026-12-16','at':1797400000000}])
        self.assertEqual(state['outbox'][0]['status'],'simulated_local');self.assertEqual(len(state['subscriptions']),1)

    def test_pipe_protocol(self):
        s=N.NotifyStore(dsn())
        self.assertIsNone(s.handle_line('not json'));self.assertIsNone(s.handle_line('{"other":1}'))
        r=json.loads(s.handle_line(json.dumps({'youri':1,'id':7,'op':'load','actor':'probe-pipe'})))
        self.assertEqual((r['id'],r['ok'],r['state']['revision']),(7,True,0))
        r=json.loads(s.handle_line(json.dumps({'youri':1,'id':8,'op':'apply','actor':'probe-pipe','revision':5,'mutations':[{'op':'settings','settings':SETTINGS}]})))
        self.assertEqual((r['ok'],r['code']),(False,'store_conflict'))
        r=json.loads(s.handle_line(json.dumps({'youri':1,'id':9,'op':'load','actor':"x'; drop"})))
        self.assertEqual((r['ok'],r['code']),(False,'actor_invalid'))


class DurableApp:
    def __init__(self):self.port=free_port();self.proc=None
    def start(self):
        env={**os.environ,'FMZ_PG_DATABASE':DB,'FMZ_PYTHON':sys.executable}
        self.proc=subprocess.Popen(['node',str(HERE.parent/'durable_local_front.cjs'),'--port='+str(self.port)],cwd=HERE.parent,env=env,
                                   stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
        info=json.loads(self.proc.stdout.readline() or 'null')
        assert info and info['database']==DB,info
    def stop(self):
        self.proc.kill();self.proc.wait(20);self.proc.stdout.close();self.proc.stderr.close();time.sleep(1)


def extension(client,operation,input=None):
    status,body=client.today();assert status==200,body
    v=next(x for x in body['views'] if not x.get('capabilities',{}).get('registration12'))
    return client.post('/api/extensions',{'workspace':v['workspace'],'version':v['version'],'operation':operation,'input':input or {}})


class DurableRestart(unittest.TestCase):
    def test_settings_dismissals_and_devices_survive_restart(self):
        app=DurableApp();app.start()
        try:
            ai=Client(app.port);self.assertEqual(ai.login('member2')[0],200)
            status,body=ai.today();v=next(x for x in body['views'] if not x.get('capabilities',{}).get('registration12'))
            # Time zone = the existing reminder preference (domain action, durable revision).
            self.assertEqual(ai.act(v['workspace'],v['version'],'reminder_preferences',{'zone':'Europe/Amsterdam','enabled':{'training':False,'nutrition':False,'checkin':False}})[0],200)
            status,r=extension(ai,'youri_notify_read');self.assertEqual((status,r['storage'],r['zone']),(200,'postgresql','Europe/Amsterdam'))
            status,r=extension(ai,'youri_notify_settings',{'enabled':{'training':True,'checkin':True,'mijlpaal':True,'motivatie':True},'push':True,'expectedVersion':0})
            self.assertEqual((status,r['settings']['version']),(200,1))
            before=[(i['category'],i['status'],i['reason']) for i in r['today']['items']]
            self.assertLessEqual(sum(1 for i in r['today']['items'] if i['status'] in ('planned','delivered','seen')),3)
            self.assertEqual(extension(ai,'youri_push_subscribe',{'kind':'local_simulated','subscription':None})[0],200)
            free=Client(app.port);self.assertEqual(free.login('member')[0],200)
            status,r=extension(free,'youri_notify_read');self.assertEqual((r['gate']['reason'],r['tip']['visible']),('entitlement_unknown',True))
            tip=r['tip']['id'];self.assertEqual(extension(free,'youri_tip_dismiss',{'id':tip})[1]['tip']['reason'],'dismissed_today')
        finally:app.stop()
        app=DurableApp();app.start()
        try:
            ai=Client(app.port);self.assertEqual(ai.login('member2')[0],200)
            status,r=extension(ai,'youri_notify_read')
            self.assertEqual(r['settings'],{'version':1,'enabled':{'training':True,'checkin':True,'mijlpaal':True,'motivatie':True},'push':True})
            self.assertEqual(len(r['push']['subscriptions']),1)
            after=[(i['category'],i['status'],i['reason']) for i in r['today']['items']]
            # Same day: the same per-category records are read back, never duplicated.
            self.assertEqual(sorted(k for k,_,_ in after),sorted(k for k,_,_ in before))
            free=Client(app.port);self.assertEqual(free.login('member')[0],200)
            self.assertEqual(extension(free,'youri_notify_read')[1]['tip']['reason'],'dismissed_today')
        finally:app.stop()


if __name__=='__main__':unittest.main()
