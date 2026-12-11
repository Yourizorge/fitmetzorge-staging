"""Original consumer and loopback handlers with bounded inventory; drivers fake.

This verifies callback wiring, not live PG/Auth, actual RLS or admission. The
subject observer and server-terminal originals remain explicit test doubles.
"""
import copy
import hashlib
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

HERE=Path(__file__).resolve().parent
sys.path[:0]=[str(HERE),str(HERE.parent),str(HERE.parent/'registration12_consumer_v1')]
import test_adapter_wiring as W
import test_dependency_cleanup as D
import test_dependency_measurement as I
import dependency_measurement as M
import consumer as C


class Tests(unittest.TestCase):
    def run_composition(self, fail=None):
        nested=W.Tests(); self.addCleanup(nested.doCleanups); self.nested=nested
        original=D.Fake.make; owner=self
        def make(writer, providers=None):
            reader=owner.reader=I.Fake()
            reader.scope={'binding':writer.binding,'workspace':writer.workspace,
                          'actors':writer.actors,'cleanup_request':writer.request}
            keys=writer.rows['requests']; request=keys[0][1] if keys else writer.request
            reader.audit=[]
            for table in ('workspaces','revisions','requests'):
                for key in writer.rows[table]:
                    reader.audit.append(reader.audit_row(table,key,'INSERT',request))
            writer.audit=[{k:v for k,v in row.items() if k not in ('id','fixture_run','at_epoch')} for row in reader.audit]
            def connect():
                workspace=writer.workspace
                reader.head=[{'id':workspace,'fixture_run':writer.binding['run_id'],'member_id':writer.actors['b'],
                    'owner_id':writer.actors['b'],'trainer_id':None,'route':'B'}] if writer.rows['workspaces'] else []
                reader.requests=[{'workspace_id':workspace,'request_id':key[1],'actor_id':writer.actors['b'],'version':1} for key in writer.rows['requests']]
                reader.revisions=[{'workspace_id':workspace,'version':key[1],'request_id':None if key[1]==0 else request} for key in writer.rows['revisions']]
                reader.subjects=[{'user_id':key[0],'synthetic':True,'enabled':True} for key in writer.rows['subjects']]
                reader.audit=[{**row,'id':index,'fixture_run':writer.binding['run_id'],'at_epoch':'1700000000.000000'} for index,row in enumerate(writer.audit,1)]
                return reader.connect()
            p=reader.providers()
            def attest(binding,observation,seed,terminal):
                result={'binding':binding,'complete':True,'observation_sha256':M.sha(observation)}
                if (binding['phase'],binding['point'])==('subjects','after'):
                    result.update(subject_writes_origin='independent_original_observer',subject_writes=copy.deepcopy(writer.subject_writes))
                return reader.proof('attestation',result)
            p['attest']=attest
            if fail=='terminal':reader.fail_terminal=True
            if fail=='schema':reader.modify_proof=lambda kind,v:v.update(producers_stopped=False) if kind=='schema_seed' else None
            inventory=reader.make(connect=connect,providers=p)
            clean=dict(providers or writer.providers()); verify=clean['verify_original']
            def verify_cleanup(kind,value):
                if kind=='measurement':
                    data=reader.saved[value['reader_id']+'-result.json']
                    return hashlib.sha256(data).hexdigest()==value['reference'] and json.loads(data)=={k:v for k,v in value.items() if k!='reference'}
                return verify(kind,value)
            clean.update(measure=inventory,verify_original=verify_cleanup)
            return original(writer,clean)
        with patch.object(D.Fake,'make',make):
            self.host=nested.make()
            return nested.t.run_host()

    def test_existing_consumer_http_flow_reaches_real_inventory_and_cleanup_interfaces(self):
        result=self.run_composition()
        self.assertEqual(result['completed'],list(C.NORMAL+C.SUFFIX))
        self.assertEqual(result['status'],'OFFLINE_DI_ONLY');self.assertFalse(result['READY'])
        self.assertEqual(len(self.reader.sql),32)
        self.assertEqual(len(self.nested.fake.dispatches),12)
        self.assertFalse(any(self.nested.fake.rows.values()))
        self.assertEqual(len(self.nested.fake.subject_writes),4)
        self.assertTrue(all(c.closed for c in self.reader.connections+self.nested.fake.connections))
        self.assertFalse(self.nested.t.env.closed)  # No actual parent Auth deletes.
        self.assertTrue(self.host.quiesce(self.nested.t.env.diagnostics()['binding']))

    def test_independent_schema_gap_blocks_before_inventory_and_delete(self):
        with self.assertRaisesRegex(M.MeasurementBlocked,'producers_stopped'):self.run_composition('schema')
        self.assertEqual(self.reader.sql,[]);self.assertEqual(self.nested.fake.dispatches,[])
        self.assertTrue(self.nested.fake.rows['workspaces'])
        self.assertFalse(self.host.quiesce(self.nested.t.env.diagnostics()['binding']))
        self.assertEqual(self.host.diagnostics()['first_failure']['phase'],'cleanup_workspace')

    def test_unknown_reader_terminal_blocks_delete_and_parent_auth_cleanup(self):
        with self.assertRaisesRegex(ValueError,'synthetic terminal failure'):self.run_composition('terminal')
        self.assertEqual(len(self.reader.sql),8)
        self.assertEqual(self.nested.fake.dispatches,[])
        self.assertTrue(self.nested.fake.rows['workspaces'])
        self.assertFalse(self.host.quiesce(self.nested.t.env.diagnostics()['binding']))
        self.assertFalse(self.nested.t.env.closed)


if __name__=='__main__':unittest.main()
