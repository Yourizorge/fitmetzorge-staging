"""Retained exact-owned binding/DeadlineSocket subset. No work on import.

Caller supplies its already-budgeted Docker dispatcher and create-time ownership;
not values taken from an artifact or URL. No install, discovery, retry or fallback.
"""
from dataclasses import dataclass
import hashlib
import http.client
import io
import ipaddress
import json
from pathlib import Path
import re
import socket
import time
import types

AUTH_DIGEST='supabase/gotrue@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b'
PORT=9999
RFC1918=tuple(ipaddress.IPv4Network(x) for x in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16'))
CODES=frozenset(('ownership_input source_changed network_identity container_identity labels '
 'network_mode container_state endpoint subnet target_changed deadline already_used peer '
 'unexpected_transport metadata_invalid tunnel_denied').split())
class RouteError(RuntimeError):
    def __init__(self,code):
        self.code=code if code in CODES else 'metadata_invalid'
        super().__init__(self.code)
def require(ok,code):
    if not ok:raise RouteError(code)
def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode()).hexdigest()

@dataclass(frozen=True)
class Expected:
    container_id:str
    image_id:str
    network_id:str
    nonce:str
    source_commit:str
    run_id:str
    attempt:str
    participant_ids:tuple
    image_digest:str=AUTH_DIGEST
    def __post_init__(self):
        for value in (self.container_id,self.network_id):require(type(value) is str and re.fullmatch('[a-f0-9]{64}',value),'ownership_input')
        require(type(self.image_id) is str and re.fullmatch('sha256:[a-f0-9]{64}',self.image_id),'ownership_input')
        require(type(self.nonce) is str and re.fullmatch('[a-f0-9]{32}',self.nonce),'ownership_input')
        require(type(self.source_commit) is str and re.fullmatch('[a-f0-9]{40}',self.source_commit),'ownership_input')
        require(type(self.run_id) is str and re.fullmatch('[1-9][0-9]{0,19}',self.run_id),'ownership_input')
        require(type(self.attempt) is str and re.fullmatch('phase6e11-[a-z0-9-]{1,80}',self.attempt),'ownership_input')
        require(self.image_digest==AUTH_DIGEST,'ownership_input')
        require(type(self.participant_ids) is tuple and 1<=len(self.participant_ids)<=3 and
                all(type(x) is str and re.fullmatch('[a-f0-9]{64}',x) for x in self.participant_ids)
                and len(set(self.participant_ids))==len(self.participant_ids)
                and self.container_id in self.participant_ids,'ownership_input')
    @property
    def network_name(self):return 'fmz-measure-'+self.nonce
    @property
    def container_name(self):return 'fmz-auth-'+self.nonce
    @property
    def labels(self):return {'fmz.measurement':self.attempt,'fmz.nonce':self.nonce,'fmz.source':self.source_commit,'fmz.run':self.run_id}

def label_template(prefix):
    keys=('fmz.measurement','fmz.nonce','fmz.source','fmz.run')
    return '{'+','.join('"'+k+'":{{json (index '+prefix+' "'+k+'")}}' for k in keys)+'}'

def inspect_commands(expected):
    """Exactly two selective read-only commands, both keyed by full owned ID."""
    network=('{'+'"id":{{json .Id}},"name":{{json .Name}},"internal":{{json .Internal}},'
      '"driver":{{json .Driver}},"scope":{{json .Scope}},"labels":'+label_template('.Labels')+','
      '"subnets":{{json .IPAM.Config}},"member_ids":[{{$sep := ""}}{{range $id, $_ := .Containers}}{{$sep}}{{json $id}}{{$sep = ","}}{{end}}],'
      '"member":{{with (index .Containers "'+expected.container_id+'")}}'
      '{"name":{{json .Name}},"endpoint":{{json .EndpointID}},"ipv4":{{json .IPv4Address}}}{{else}}null{{end}}}')
    container=('{'+'"id":{{json .Id}},"name":{{json .Name}},"image":{{json .Image}},'
      '"labels":'+label_template('.Config.Labels')+',"mode":{{json .HostConfig.NetworkMode}},'
      '"running":{{json .State.Running}},"paused":{{json .State.Paused}},'
      '"restarting":{{json .State.Restarting}},"pid":{{json .State.Pid}},'
      '"restarts":{{json .RestartCount}},"started":{{json .State.StartedAt}},'
      '"network_count":{{len .NetworkSettings.Networks}},'
      '"endpoint":{{with (index .NetworkSettings.Networks "'+expected.network_name+'")}}'
      '{"network":{{json .NetworkID}},"endpoint":{{json .EndpointID}},"ipv4":{{json .IPAddress}},'
      '"prefix":{{json .IPPrefixLen}},"gateway":{{json .Gateway}}}{{else}}null{{end}}}')
    return [('owned_network',['network','inspect','--format',network,expected.network_id]),
            ('owned_container',['inspect','--format',container,expected.container_id])]

@dataclass(frozen=True)
class Bound:
    address:str
    identity_sha256:str

def bind(expected,network,container):
    try:return _bind(expected,network,container)
    except (ValueError,TypeError,KeyError,OverflowError):raise RouteError('metadata_invalid') from None

def _bind(expected,network,container):
    """No generic private-address admission: two exact-owned endpoints must agree."""
    require(type(network) is dict and set(network)=={'id','name','internal','driver','scope','labels','subnets','member_ids','member'},'network_identity')
    require(type(container) is dict and set(container)=={'id','name','image','labels','mode','running','paused','restarting','pid','restarts','started','network_count','endpoint'},'container_identity')
    require(network['id']==expected.network_id and network['name']==expected.network_name and network['internal'] is True and network['driver']=='bridge' and network['scope']=='local','network_identity')
    require(container['id']==expected.container_id and container['name']=='/'+expected.container_name and container['image']==expected.image_id,'container_identity')
    require(network['labels']==expected.labels and container['labels']==expected.labels,'labels')
    require(container['mode'] in (expected.network_id,expected.network_name) and type(container['network_count']) is int and container['network_count']==1,'network_mode')
    require(container['running'] is True and container['paused'] is False and container['restarting'] is False and type(container['pid']) is int and container['pid']>0 and type(container['restarts']) is int and container['restarts']==0,'container_state')
    require(type(container['started']) is str and re.fullmatch('[0-9TZ:.+-]{1,48}',container['started']),'container_state')
    members=network['member_ids']
    require(type(members) is list and 1<=len(members)<=3 and
            all(type(x) is str and re.fullmatch('[a-f0-9]{64}',x) for x in members) and
            len(set(members))==len(members) and expected.container_id in members and
            set(members)<=set(expected.participant_ids),'network_identity')
    subnets=network['subnets'];require(type(subnets) is list and len(subnets)==1,'subnet')
    require(type(subnets[0]) is dict and set(subnets[0])=={'Subnet','Gateway'},'subnet')
    subnet=ipaddress.IPv4Network(subnets[0]['Subnet'],strict=True)
    require(subnet.prefixlen>=16 and subnet.prefixlen<=30 and any(subnet.subnet_of(s) for s in RFC1918),'subnet')
    ep=container['endpoint'];member=network['member']
    require(type(ep) is dict and set(ep)=={'network','endpoint','ipv4','prefix','gateway'},'endpoint')
    require(type(member) is dict and set(member)=={'name','endpoint','ipv4'},'endpoint')
    require(ep['network']==expected.network_id and re.fullmatch('[a-f0-9]{64}',ep['endpoint']) and member['endpoint']==ep['endpoint'] and member['name']==expected.container_name,'endpoint')
    require(type(ep['ipv4']) is str,'endpoint');address=ipaddress.IPv4Address(ep['ipv4'])
    require(str(address)==ep['ipv4'] and address in subnet and address not in (subnet.network_address,subnet.broadcast_address),'endpoint')
    require(type(ep['prefix']) is int and ep['prefix']==subnet.prefixlen,'endpoint')
    require(member['ipv4']==str(address)+'/'+str(subnet.prefixlen),'endpoint')
    gateway=ipaddress.IPv4Address(subnets[0]['Gateway'])
    # Internal networks need not install a container default route. A missing
    # endpoint gateway is not a missing host bridge address or license to route
    # elsewhere; only the network's own IPAM gateway is used for exclusion.
    require(gateway in subnet and address!=gateway and ep['gateway'] in ('',str(gateway)),'endpoint')
    # Includes PID/starttime/endpoint ID: an unexpected restart or replacement
    # between the two inspections cannot silently bind a new service.
    return Bound(str(address),digest({'network':{**network,'member_ids':sorted(members)},'container':container}))

class DeadlineSocket:
    """Fixed socket, absolute network-I/O deadline; no retry or reconnection.

    The parent's 300s SIGTERM/cleanup boundary is still required for durable
    callbacks, scheduling, kernel/runner loss and non-I/O work.
    """
    def __init__(self,sock,end,clock):self.raw,self.end,self.clock=sock,end,clock
    def budget(self):
        left=self.end-self.clock();require(left>0,'deadline');self.raw.settimeout(min(5,left))
    def settimeout(self,value):self.budget()
    def connect(self,target):self.budget();self.raw.connect(target);self.budget()
    def getpeername(self):self.budget();return self.raw.getpeername()
    def sendall(self,data):self.budget();self.raw.sendall(data);self.budget()
    def close(self):self.raw.close()
    def makefile(self,mode):
        require(mode=='rb','unexpected_transport');self.budget()
        raw=self.raw.makefile(mode,buffering=0);owner=self
        class Reader(io.RawIOBase):
            def readable(self):return True
            def readinto(self,buffer):
                owner.budget();size=raw.readinto(buffer);owner.budget();return size
            def close(self):
                try:raw.close()
                finally:super().close()
        return io.BufferedReader(Reader())
