"""Default-off loopback app entry. GoTrue tokens remain in server memory only."""
import http.cookies,http.server,json,mimetypes,pathlib,secrets,threading,time,traceback,uuid
from store import Denied,identifier
HERE=pathlib.Path(__file__).resolve().parent

class Application:
    def __init__(self,store,workspaces,enabled=False,release_slice=None):
        if enabled is not True:raise Denied('feature_disabled')
        if release_slice is not None:
            from release_selection import validate_slice
            validate_slice(release_slice)
        self.release_slice=release_slice
        self.store=store;self.workspaces=frozenset(identifier(x) for x in workspaces)
        self.sessions={};self.lock=threading.Lock()
    def authorize_action(self,workspace,token,request):
        if self.release_slice is None:return
        from release_selection import require_action,SelectionDenied
        view=self.store.read(workspace,token)
        kind='registration12' if view.get('capabilities',{}).get('registration12') else 'primary'
        try:
            require_action(self.release_slice,request,role=view['role'],
                route=view['state'].get('route'),workspace_kind=kind)
        except SelectionDenied:raise Denied('release_slice_denied') from None
    def session(self,cookie):
        jar=http.cookies.SimpleCookie()
        try:jar.load(cookie or '');sid=jar['fmz_local'].value
        except (KeyError,http.cookies.CookieError):raise Denied('login_required') from None
        with self.lock:
            session=self.sessions.get(sid)
            if not session or session['expires']<=time.time():
                self.sessions.pop(sid,None);raise Denied('login_required')
            return sid,dict(session)
    # Seams for the online stand (hosted_backend.HostedApplication overrides these).
    def workspaces_for(self,session):return sorted(self.workspaces)
    def allows(self,session,workspace):return workspace in self.workspaces
    def public_post(self,path,data):return None
    def session_post(self,path,session,data):return None
    def login(self,data):
        if set(data)!= {'email','password'}:raise Denied('payload')
        token=self.store.auth.call('/token?grant_type=password',data=data)['access_token']
        self.store.auth.verify(token)
        def allowed(workspace):
            try:self.store.read(workspace,token);return True
            except Denied:return False
        if not any(allowed(workspace) for workspace in self.workspaces):raise Denied('workspace_denied')
        sid=secrets.token_urlsafe(32)
        with self.lock:
            self.sessions={k:v for k,v in self.sessions.items() if v['expires']>time.time()}
            if len(self.sessions)>=20:raise Denied('local_capacity')
            self.sessions[sid]={'token':token,'csrf':secrets.token_urlsafe(32),'expires':time.time()+900}
        return {'ok':True},'fmz_local='+sid+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=900'
    def logout(self,sid,session):
        self.store.auth.call('/logout?scope=local',session['token'],{},method='POST')
        with self.lock:self.sessions.pop(sid,None)
        return 'fmz_local=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/'

def serve(app,port=8766):
    class Handler(http.server.BaseHTTPRequestHandler):
        def log_message(self,*args):pass
        def send(self,status,value,cookie=None,mime='application/json'):
            raw=json.dumps(value).encode() if mime=='application/json' else value
            self.send_response(status);self.send_header('Content-Type',mime)
            self.send_header('Content-Length',str(len(raw)));self.send_header('Cache-Control','no-store')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Content-Security-Policy',"default-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
            self.send_header('Referrer-Policy','no-referrer')
            if cookie:self.send_header('Set-Cookie',cookie)
            self.end_headers();self.wfile.write(raw)
        def valid_host(self):
            if self.headers.get('Host')!='127.0.0.1:'+str(self.server.server_port):raise Denied('host')
        def failed(self,error):
            frames=[{'file':pathlib.Path(f.filename).name,'line':f.lineno}
                    for f in traceback.extract_tb(error.__traceback__)
                    if pathlib.Path(f.filename).parent==HERE]
            self.send(503,{'code':'server_unavailable','class':type(error).__name__,
                           'sqlstate':getattr(error,'sqlstate',None),'frames':frames})
        def do_GET(self):
            try:
                self.valid_host()
                static={'/':'ui.html','/ui.js':'ui.js','/ui.css':'ui.css','/panels.js':'panels.js','/display.js':'display.js','/draft_queue.js':'draft_queue.js','/queue_ui.js':'queue_ui.js'}
                static.update({('/'+name):name for name in (
                    'offline_shell.html','offline_shell.css','offline_shell.js','offline_sw.js','account_center.js','draft_review.js','connection_status.js','progress_view.js','training_edit_review.js','training_edit_ui.js','restore_review.js','restore_ui.js','plan_apply_review.js','plan_apply_ui.js','reminder_projection.js','reminder_review.js','reminder_ui.js')})
                frozen={'/training-coach-catalog.js':'coach-review-demo/catalog.js',
                        '/training-intake-data.js':'independent-intake-demo/data.js',
                        '/training-rules-catalog.js':'training-rules-demo/catalog.js',
                        '/training-rules-model.js':'training-rules-demo/model.js'}
                if self.path in frozen:
                    return self.send(200,(HERE.parents[1]/frozen[self.path]).read_bytes(),mime='text/javascript')
                if self.path=='/workout-model.js':
                    return self.send(200,(HERE.parents[1]/'assets/training-workout-model.js').read_bytes(),mime='text/javascript')
                if self.path=='/brand.png':
                    return self.send(200,(HERE.parents[1]/'assets/fit-met-zorge-logo-cropped.png').read_bytes(),mime='image/png')
                if self.path in static:
                    path=HERE/static[self.path]
                    return self.send(200,path.read_bytes(),mime=mimetypes.guess_type(str(path))[0] or 'text/plain')
                _,session=app.session(self.headers.get('Cookie'))
                if self.path!='/api/today':raise Denied('route')
                views=[]
                for workspace in app.workspaces_for(session):
                    try:views.append(app.store.read(workspace,session['token']))
                    except Denied as e:
                        if str(e)!='workspace_denied':raise
                if not views:raise Denied('workspace_denied')
                self.send(200,{'views':views,'csrf':session['csrf']})
            except Denied as e:self.send(503 if str(e)=='auth_unavailable' else 403,{'code':str(e)})
            except Exception as e:
                self.failed(e)
        def do_POST(self):
            try:
                self.valid_host()
                if self.headers.get('Origin')!='http://127.0.0.1:'+str(self.server.server_port):raise Denied('origin')
                if self.headers.get('Content-Type')!='application/json':raise Denied('content_type')
                size=int(self.headers.get('Content-Length','0'))
                if not 0<size<=131072:raise Denied('request_size')
                data=json.loads(self.rfile.read(size))
                if self.path=='/api/login':
                    body,cookie=app.login(data)
                    return self.send(200,body,cookie=cookie)
                public=app.public_post(self.path,data)
                if public is not None:return self.send(*public)
                sid,session=app.session(self.headers.get('Cookie'))
                if not secrets.compare_digest(self.headers.get('X-CSRF',''),session['csrf']):raise Denied('csrf')
                if self.path=='/api/logout':
                    return self.send(200,{'ok':True},cookie=app.logout(sid,session))
                private=app.session_post(self.path,session,data)
                if private is not None:return self.send(*private)
                if self.path!='/api/action' or set(data)!= {'workspace','request_id','version','request'}:raise Denied('route')
                if not app.allows(session,data['workspace']):raise Denied('workspace_denied')
                app.authorize_action(data['workspace'],session['token'],data['request'])
                result=app.store.execute(data['workspace'],session['token'],data['request_id'],data['version'],data['request'])
                self.send(200,result)
            except Denied as e:self.send(503 if str(e)=='auth_unavailable' else 403,{'code':str(e)})
            except (ValueError,KeyError,TypeError):self.send(400,{'code':'payload'})
            except Exception as e:
                self.failed(e)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',port),Handler)
    server.daemon_threads=True
    return server

if __name__=='__main__':
    import os,sys
    try:
        integration=os.environ.get('FMZ_LOCAL_INTEGRATION_ENABLED')=='1'
        registration=os.environ.get('FMZ_LOCAL_REGISTRATION12_ENABLED')=='1'
        if integration==registration:raise Denied('feature_disabled')
        from store import Store,LocalAuth
        path=pathlib.Path(os.environ['FMZ_LOCAL_INTEGRATION_CONFIG']).resolve()
        # Only a private local operator supplies this configuration. Never serve it.
        config=json.loads(path.read_text())
        if registration:
            from registration_store import RegistrationStore
            if set(config)!= {'dsn','auth_url','bindings'}:raise Denied('configuration')
            store=RegistrationStore(config['dsn'],LocalAuth(config['auth_url']),config['bindings'],enabled=True)
            workspaces=list(config['bindings'])
        else:
            if set(config) not in ({'dsn','auth_url','workspaces'},{'dsn','auth_url','workspaces','registration_bindings'}):raise Denied('configuration')
            store=Store(config['dsn'],LocalAuth(config['auth_url']),enabled=True,
                        full_day21=os.environ.get('FMZ_LOCAL_FULL_DAY21_ENABLED')=='1')
            workspaces=config['workspaces']
            if 'registration_bindings' in config:
                from composed_store import ComposedStore
                from registration_store import RegistrationStore
                registration_store=RegistrationStore(config['dsn'],store.auth,config['registration_bindings'],enabled=True,journey=True)
                store=ComposedStore(store,workspaces,registration_store)
                workspaces=list(workspaces)+list(registration_store.bindings)
        app=Application(store,workspaces,enabled=True,release_slice=os.environ.get('FMZ_LOCAL_RELEASE_SLICE'))
        http=serve(app)
        print('LOCAL SYNTHETIC ONLY: http://127.0.0.1:8766',flush=True)
        try:http.serve_forever()
        finally:http.server_close()
    except (Denied,KeyError,ValueError,OSError):
        print('Local integration unavailable; check the private local configuration.',file=sys.stderr)
        sys.exit(2)
