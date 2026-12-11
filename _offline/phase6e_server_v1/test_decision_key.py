"""Independent Python outbox canonicalization versus browser decision key. No IO server."""
import json
from pathlib import Path
import subprocess
import unittest

import outbox

HERE=Path(__file__).resolve().parent


class Tests(unittest.TestCase):
    def test_exact_existing_python_outbox_key_including_decimal_and_unicode(self):
        cases=[{'source':'a'*64,'kind':'checkin','base':1,'target':{
            'weight':value,'rir':0,'rpe':7.5,'missing':None,'label':'Één übung 😀'}}
            for value in (0,75.5,12.25,0.0001,0.00001,0.000001,1e-7,-0.00001,999999.25)]
        code="const R=require('./decision_review.js');let s='';process.stdin.on('data',d=>s+=d);process.stdin.on('end',async()=>{const v=JSON.parse(s);console.log(JSON.stringify({wire:JSON.stringify(v),keys:await Promise.all(v.map(R.noticeKey))}));});"
        result=subprocess.run(['node','-e',code],input=json.dumps(cases),text=True,encoding='utf-8',cwd=HERE,capture_output=True,timeout=15,check=True)
        result=json.loads(result.stdout)
        # Existing server parses the exact original domain JSON, not Python's input type assumptions.
        parsed=json.loads(result['wire'])
        self.assertEqual(len(result['keys']),len(parsed))
        for value,key in zip(parsed,result['keys']):
            with self.subTest(weight=value['target']['weight']):
                self.assertEqual(key,outbox.key(value))


if __name__=='__main__': unittest.main()
