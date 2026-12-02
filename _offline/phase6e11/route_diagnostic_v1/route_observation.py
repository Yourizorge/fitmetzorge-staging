"""Closed route metadata; one existing BusyBox nc invocation, never an installer.

All external bytes are parsed in memory. No body, headers, argv, environment,
container logs, raw inspect or process command lines enter exported metadata.
"""
import ipaddress
import json
import re

class RouteError(RuntimeError):
    def __init__(self, code):
        self.code = code if code in CODES else 'route_metadata_invalid'
        super().__init__(self.code)

CODES = frozenset(('route_metadata_invalid route_capability_unavailable route_mapping_unavailable '
    'route_container_stopped route_internal_unconfirmed route_http_status route_http_invalid '
    'route_version_mismatch route_snapshot_failed').split())

def need(ok, code='route_metadata_invalid'):
    if not ok: raise RouteError(code)

# No network: help and file hashing only, in the SAME pinned Auth container.
# Reject a BusyBox build without the requested options. Never fall back to wget,
# curl, host-network, another image, a new executable or another container.
CAPABILITY = r'''set -eu
b=/bin/busybox
[ -x "$b" ] || exit 21
for app in nc timeout env sha256sum sh; do
  case "
$($b --list)
" in *"
$app
"*) ;; *) exit 21;; esac
done
h=$($b nc --help 2>&1 || :)
case "$h" in *'-w '*|*'-wN'*) ;; *) exit 21;; esac
h=$($b timeout --help 2>&1 || :)
case "$h" in *'-k '*) ;; *) exit 21;; esac
case "$h" in *'-s '*) ;; *) exit 21;; esac
$b sha256sum /bin/busybox
'''

# A single nc process connects once to a literal IPv4 loopback; HTTP redirect
# responses are data, never followed. nc timeout plus outer timeout; no loop.
# env -i removes proxy/config/credential variables for this child only.
INTERNAL = r'''set -eu
exec /bin/busybox env -i PATH=/usr/bin:/bin LC_ALL=C /bin/busybox timeout -s KILL 5 /bin/busybox nc -w 5 127.0.0.1 9999
'''
REQUEST = b'GET /health HTTP/1.0\r\nHost: 127.0.0.1:9999\r\nConnection: close\r\n\r\n'

# Existing shell builtins only; <=512 rows per table and <=16 listening target
# rows. Do not read environ/cmdline. PID1 comm is reduced to an exact boolean.
PROC = r'''set -eu
present=0; isauth=0
if [ -r /proc/1/comm ]; then
 present=1; IFS= read -r comm < /proc/1/comm || :
 [ "$comm" != auth ] || isauth=1
fi
printf 'P %s %s\n' "$present" "$isauth"
for family in 4 6; do
 table=/proc/net/tcp
 [ "$family" != 6 ] || table=/proc/net/tcp6
 if [ ! -r "$table" ]; then printf 'T %s 0\n' "$family"; continue; fi
 printf 'T %s 1\n' "$family"
 rows=0; found=0
 while read -r slot local remote state rest; do
  rows=$((rows+1)); [ "$rows" -le 512 ] || exit 22
  case "$local:$state" in
   *:270F:0A)
    found=$((found+1)); [ "$found" -le 16 ] || exit 22
    printf 'S %s %s\n' "$family" "$local";;
  esac
 done < "$table"
done
'''

# Whitelist server fields at producer; State.Error and Config.Env never read.
def inspect_format(network):
    need(re.fullmatch('fmz-measure-[a-f0-9]{32}', network))
    return ('{"id":{{json .Id}},"image":{{json .Image}},'
            '"running":{{json .State.Running}},"state":{{json .State.Status}},'
            '"exit_code":{{json .State.ExitCode}},"oom":{{json .State.OOMKilled}},'
            '"pid":{{json .State.Pid}},"restart_count":{{json .RestartCount}},'
            '"configured":{{json (index .HostConfig.PortBindings "9999/tcp")}},'
            '"published":{{json (index .NetworkSettings.Ports "9999/tcp")}},'
            '"network":{{with (index .NetworkSettings.Networks "'+network+'")}}'
            '{"id":{{json .NetworkID}},"ipv4":{{json .IPAddress}}}{{else}}null{{end}}}')

def capability(raw):
    need(type(raw) is bytes and len(raw)<=512,'route_capability_unavailable')
    found=re.fullmatch(rb'([a-f0-9]{64})  /bin/busybox\n?',raw)
    need(found is not None,'route_capability_unavailable')
    return {'available':True,'busybox_sha256':found[1].decode(),
            'method':'busybox_nc_http10','runtime_capability_checked':True}

def ports(rows):
    if rows is None:return []
    need(type(rows) is list and len(rows)<=4)
    result=[]
    for row in rows:
        need(type(row) is dict and set(row)=={'HostIp','HostPort'})
        ip=ipaddress.ip_address(row['HostIp'])
        need(type(row['HostPort']) is str and re.fullmatch('[0-9]{1,5}',row['HostPort']))
        port=int(row['HostPort']);need(0<port<=65535)
        result.append({'address':str(ip),'family':ip.version,'port':port})
    return result

def inspect(raw,item,network_id):
    need(type(raw) is bytes and len(raw)<=8192)
    obj=json.loads(raw)
    need(set(obj)=={'id','image','running','state','exit_code','oom','pid','restart_count','configured','published','network'})
    need(obj['id']==item['id'] and obj['image']==item['image_id'])
    need(type(obj['running']) is bool and type(obj['oom']) is bool)
    need(obj['state'] in ('created','running','paused','restarting','removing','exited','dead'))
    for field in ('exit_code','pid','restart_count'):
        need(type(obj[field]) is int and 0<=obj[field]<=2147483647)
    network=obj['network']
    if network is None:
        need(not obj['running']);network={'id':None,'ipv4':None}
    need(type(network) is dict and set(network)=={'id','ipv4'})
    need(network['id']==network_id or not obj['running'] and network['id'] in ('',None))
    actual_network=network['id'] or None
    address=network['ipv4']
    if address in ('',None):
        need(not obj['running']);address=None
    else:address=str(ipaddress.IPv4Address(address))
    configured,published=ports(obj['configured']),ports(obj['published'])
    expected=[{'address':'127.0.0.1','family':4,'port':59999}]
    return {'running':obj['running'],'state':obj['state'],'exit_code':obj['exit_code'],
            'oom':obj['oom'],'pid_present':obj['pid']>0,'restart_count':obj['restart_count'],
            'configured':configured,'published':published,'mapping_matches':configured==expected and published==expected,
            'owned_network_id':actual_network,'container_ipv4':address}

def proc(raw):
    need(type(raw) is bytes and len(raw)<=8192)
    lines=raw.decode('ascii').splitlines()
    need(3<=len(lines)<=35)
    need(lines[0] in ('P 0 0','P 1 0','P 1 1'))
    result={'pid1_readable':lines[0][2]=='1','pid1_auth':lines[0][4]=='1',
            'tcp4_readable':False,'tcp6_readable':False,'listeners':[]}
    seen=set()
    for line in lines[1:]:
        match=re.fullmatch(r'T ([46]) ([01])',line)
        if match:
            family=int(match[1]);need(family not in seen);seen.add(family)
            result['tcp'+str(family)+'_readable']=match[2]=='1';continue
        match=re.fullmatch(r'S ([46]) ([0-9A-Fa-f]+):270F',line)
        need(match is not None)
        family=int(match[1]);need(family in seen and result['tcp'+str(family)+'_readable'])
        rawaddr=bytes.fromhex(match[2]);need(len(rawaddr)==(4 if family==4 else 16))
        # Linux proc encodes each 32-bit word in host byte order. Candidate
        # runtime identity below requires the x86_64 little-endian runner.
        address=ipaddress.ip_address(b''.join(rawaddr[i:i+4][::-1] for i in range(0,len(rawaddr),4)))
        result['listeners'].append({'family':family,'address':str(address),'port':9999})
        need(len(result['listeners'])<=32)
    need(seen=={4,6})
    return result

def internal_response(raw,record=None,checkpoint=None):
    need(type(raw) is bytes and len(raw)<=65536,'route_http_invalid')
    head,separator,body=raw.partition(b'\r\n\r\n')
    lines=head.split(b'\r\n')
    first=re.fullmatch(rb'HTTP/1\.[01] ([1-5][0-9]{2})(?: [\x20-\x7e]*)?',lines[0])
    need(first is not None,'route_http_invalid');status=int(first[1])
    if record is None:record={}
    # Keep an observed status even when later headers/body are malformed.
    # A complete docker-exec return is required: killed/lost stdout is unknown.
    record.update(status=status,body_bytes=len(body) if separator else None,
                  version_matches=False,category='in_progress')
    if checkpoint is not None:checkpoint()
    need(separator and len(head)<=8192,'route_http_invalid')
    # All headers/body stay transient. Reject ambiguity rather than adding an
    # HTTP stack. Go net/http supports this fixed HTTP/1.0 close request.
    length=None
    for line in lines[1:]:
        key,colon,value=line.partition(b':');need(colon,'route_http_invalid')
        if key.lower()==b'transfer-encoding':raise RouteError('route_http_invalid')
        if key.lower()==b'content-length':
            need(length is None and re.fullmatch(rb'[0-9]+',value.strip()),'route_http_invalid')
            length=int(value.strip())
    need(length is None or length==len(body),'route_http_invalid')
    record['category']='http_status_error'
    if not 200<=status<300:return record
    try:obj=json.loads(body)
    except (ValueError,UnicodeError):record['category']='unreadable_response';return record
    record['version_matches']=type(obj) is dict and obj.get('version') in ('2.197.0','v2.197.0')
    record['category']='health_ok' if record['version_matches'] else 'health_version_mismatch'
    return record

STAGES=('before_runner','after_runner','before_internal','after_internal')
def fresh_route():
    return {'docker_server_version':None,'capability':None,'snapshots':[],
            'internal':None,'comparison_complete':False,'non_atomic':True,'cause':'UNDETERMINED'}

def validate_route(value):
    need(type(value) is dict and set(value)==set(fresh_route()))
    need(value['non_atomic'] is True and value['cause']=='UNDETERMINED' and type(value['comparison_complete']) is bool)
    version=value['docker_server_version']
    need(version is None or type(version) is str and re.fullmatch(r'[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}(?:[-+][A-Za-z0-9.]{1,32})?',version))
    cap=value['capability']
    if cap is not None:
        need(set(cap)=={'available','busybox_sha256','method','runtime_capability_checked'})
        need(cap['available'] is True and cap['runtime_capability_checked'] is True and cap['method']=='busybox_nc_http10')
        need(re.fullmatch('[a-f0-9]{64}',cap['busybox_sha256']))
    snaps=value['snapshots'];need(type(snaps) is list and len(snaps)<=4)
    for index,snap in enumerate(snaps):
        need(set(snap)=={'stage','entered_seconds','returned_seconds','container','proc','confirmed'})
        need(snap['stage']==STAGES[index] and type(snap['confirmed']) is bool)
        for field in ('entered_seconds','returned_seconds'):
            need(snap[field] is None or type(snap[field]) in (int,float) and 0<=snap[field]<=425)
        obj=snap['container']
        if obj is not None:
            need(set(obj)=={'running','state','exit_code','oom','pid_present','restart_count','configured','published','mapping_matches','owned_network_id','container_ipv4'})
            # Round-trip through the same bounded parser; no generic leaves.
            reconstructed={'id':'a'*64,'image':'sha256:'+'b'*64,'running':obj['running'],'state':obj['state'],
              'exit_code':obj['exit_code'],'oom':obj['oom'],'pid':1 if obj['pid_present'] else 0,'restart_count':obj['restart_count'],
              'configured':[{'HostIp':x['address'],'HostPort':str(x['port'])} for x in obj['configured']],
              'published':[{'HostIp':x['address'],'HostPort':str(x['port'])} for x in obj['published']],
              'network':{'id':obj['owned_network_id'],'ipv4':obj['container_ipv4']}}
            need(obj['owned_network_id'] is None or re.fullmatch('[a-f0-9]{64}',obj['owned_network_id']))
            need(inspect(json.dumps(reconstructed).encode(),{'id':'a'*64,'image_id':'sha256:'+'b'*64},obj['owned_network_id'])==obj)
        p=snap['proc']
        if p is not None:
            need(set(p)=={'pid1_readable','pid1_auth','tcp4_readable','tcp6_readable','listeners'})
            for k in ('pid1_readable','pid1_auth','tcp4_readable','tcp6_readable'):need(type(p[k]) is bool)
            need(type(p['listeners']) is list and len(p['listeners'])<=32)
            for row in p['listeners']:
                need(set(row)=={'family','address','port'} and row['family'] in (4,6) and row['port']==9999)
                need(str(ipaddress.ip_address(row['address']))==row['address'] and ipaddress.ip_address(row['address']).version==row['family'])
    item=value['internal']
    if item is not None:
        need(set(item)=={'attempted','returned','status','body_bytes','version_matches','category'})
        for field in ('attempted','returned','version_matches'):need(type(item[field]) is bool)
        need(item['status'] is None or type(item['status']) is int and 100<=item['status']<=599)
        need(item['body_bytes'] is None or type(item['body_bytes']) is int and 0<=item['body_bytes']<=65536)
        need(item['category'] in ('in_progress','health_ok','http_status_error','unreadable_response','health_version_mismatch','unconfirmed','invalid_response'))

