"""Bounded immutable synthetic keyset protocol. No hosted member tables."""
import hashlib
import json
import pathlib
import sys
HERE=pathlib.Path(__file__).resolve().parent
ROOT=HERE.parents[3]
sys.path.insert(0,str(HERE.parents[1]/'fingerprint_v1'))
from guard import Stop,save,digest
VERSION='fmz6e11-small-pages-v1'
COUNT=25
SIZE=8
DATASET_SQL="""select i::int ord,
 jsonb_build_object('weight',case when i%3=0 then null when i%3=1 then 0 else 2.5 end,
 'note',case when i%3=0 then null when i%3=1 then '' else 'synthetic NL EN DE' end)::text payload,
 (i%4<>0) keep from generate_series(1,25) i"""
DATASET_SHA=hashlib.sha256(DATASET_SQL.encode()).hexdigest()

def page_sql(cursor):
    if type(cursor) is not int or not 0<=cursor<COUNT:raise Stop('cursor')
    return f"""/* fmz6e11:qv1:synthetic_page */
with fmz6e11_qv1_rows as materialized ({DATASET_SQL}),
 frames as (select ord,payload,keep,encode(sha256(convert_to(payload,'UTF8')),'hex') h from fmz6e11_qv1_rows),
 page as (select * from frames where ord>{cursor} order by ord limit {SIZE})
select current_setting('server_version_num') version,current_setting('server_encoding') encoding,
 '{VERSION}' protocol,'{DATASET_SHA}' dataset, {cursor} cursor,
 coalesce((select json_agg(page order by ord) from page),'[]') frames,
 (select count(*)::text from page) page_count,
 (select max(ord) from page) next_cursor,
 (select count(*)::text from frames) total_count,
 (select encode(sha256(convert_to(string_agg(h||':'||keep::text,',' order by ord),'UTF8')),'hex') from frames) terminal_sha256"""

def hash_text(s):
    return hashlib.sha256(s.encode()).hexdigest()

class Sink:
    def __init__(self,directory,resume=None):
        self.path=pathlib.Path(directory);self.path.mkdir()
        self.frames=[];self.cursor=0;self.pages=0;self.terminal=None;self.complete=False
        if resume is not None:
            if set(resume)!={'value','sha256'} or digest(resume['value'])!=resume['sha256']:
                raise Stop('checkpoint_digest')
            value=resume['value']
            if value['protocol']!=VERSION or value['dataset']!=DATASET_SHA or value['complete']:
                raise Stop('checkpoint_contract')
            # Revalidate the full committed prefix, not merely a claimed cursor.
            for page in value['pages']:self.accept(page)
            if self.cursor!=value['cursor']:raise Stop('checkpoint_cursor')
        self.source=hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest()

    def accept(self,result):
        if self.complete:raise Stop('already_complete')
        if not isinstance(result,list) or len(result)!=1:raise Stop('response_shape')
        value=result[0]
        if value['version']!='170006' or value['encoding']!='UTF8' or value['protocol']!=VERSION or value['dataset']!=DATASET_SHA:
            raise Stop('dataset_binding')
        if value['cursor']!=self.cursor or value['total_count']!=str(COUNT):
            raise Stop('page_cursor_or_total')
        rows=value['frames']
        expected=list(range(self.cursor+1,min(COUNT,self.cursor+SIZE)+1))
        if value['page_count']!=str(len(expected)) or [r['ord'] for r in rows]!=expected or value['next_cursor']!=expected[-1]:
            raise Stop('page_incomplete_or_order')
        if self.terminal is not None and value['terminal_sha256']!=self.terminal:
            raise Stop('dataset_changed')
        for row in rows:
            if type(row['keep']) is not bool or row['keep']!=(row['ord']%4!=0):
                raise Stop('exclusion_changed')
            if hash_text(row['payload'])!=row['h']:raise Stop('payload_digest')
            k=row['ord']%3
            expected_payload={'weight':None if k==0 else 0 if k==1 else 2.5,
                              'note':None if k==0 else '' if k==1 else 'synthetic NL EN DE'}
            if json.loads(row['payload'])!=expected_payload:raise Stop('null_zero_content')
        # Commit a page durably before advancing the exactly-once cursor.
        save(self.path/f'page-{self.pages:03d}.json',{'protocol':VERSION,'result':result})
        self.frames.extend(rows);self.cursor=expected[-1];self.pages+=1;self.terminal=value['terminal_sha256']
        save(self.path/f'checkpoint-{self.pages:03d}.json',self.checkpoint())
        return self.cursor

    def checkpoint(self):
        pages=[json.loads(p.read_text())['result'] for p in sorted(self.path.glob('page-*.json'))]
        value={'protocol':VERSION,'dataset':DATASET_SHA,'cursor':self.cursor,'pages':pages,'complete':self.complete}
        return {'value':value,'sha256':digest(value)}

    def finish(self):
        if self.cursor!=COUNT or len(self.frames)!=COUNT:raise Stop('missing_terminal')
        root=hash_text(','.join(r['h']+':'+str(r['keep']).lower() for r in self.frames))
        if root!=self.terminal:raise Stop('terminal_digest')
        self.complete=True
        return {'complete':True,'rows':COUNT,'pages':self.pages,'distinct_ordinals':len({r['ord'] for r in self.frames}),
                'duplicate_payloads':COUNT-len({r['h'] for r in self.frames}),
                'protected_rows':sum(r['keep'] for r in self.frames),'terminal_sha256':root,
                'dataset':DATASET_SHA,'protocol':VERSION,'member_tables_read':0}
