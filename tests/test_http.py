"""Exercise the actual HTTP server, not just Python functions."""
import base64,io,json,tempfile,threading,unittest,zipfile
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest.mock import patch
import app
class HTTPFlow(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.old=app.DB;app.DB=Path(self.tmp.name)/'http.db'
        self.env=patch.dict('os.environ',{'SHOP_PASSWORD':'ci-only-password','SHOP_REQUIRE_AUTH':'1'});self.env.start()
        self.server=app.ThreadingHTTPServer(('127.0.0.1',0),app.Handler);self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start()
        self.base='http://127.0.0.1:'+str(self.server.server_port)
    def tearDown(self):
        self.server.shutdown();self.server.server_close();self.thread.join(3);self.env.stop();app.DB=self.old;self.tmp.cleanup()
    def req(self,path,body=None,auth=True,origin=None):
        headers={}
        if auth:headers['Authorization']='Basic '+base64.b64encode(b'shop:ci-only-password').decode()
        if body is not None:headers['Content-Type']='application/json'
        if origin:headers['Origin']=origin
        req=Request(self.base+path,data=json.dumps(body).encode() if body is not None else None,headers=headers)
        try:
            with urlopen(req,timeout=20) as r:return r.status,r.read()
        except HTTPError as e:return e.code,e.read()
    def test_auth_and_origin(self):
        self.assertEqual(self.req('/health',auth=False)[0],200)
        self.assertEqual(self.req('/api/projects',auth=False)[0],401)
        self.assertEqual(self.req('/api/pilot/home',{},auth=False)[0],401)
        self.assertEqual(self.req('/api/pilot/home',{},origin='https://unrelated.example')[0],403)
        self.assertEqual(self.req('/')[0],200)
    def test_pilot_end_to_end(self):
        status,data=self.req('/api/pilot/home',{});self.assertEqual(status,201);p=json.loads(data)
        pid=p['id'];path='/api/projects/'+pid
        self.assertEqual(len(p['evidence']),6);self.assertFalse(any(e['verified'] for e in p['evidence']))
        self.assertEqual(len(p['product']['sections']),7)
        self.assertEqual(json.loads(self.req('/api/pilot/home',{})[1])['id'],pid)
        self.assertEqual(self.req(path+'/export')[0],400)
        with zipfile.ZipFile(io.BytesIO(self.req(path+'/preview')[1])) as z:self.assertNotIn('defect_tracker.html',z.namelist())
        self.assertEqual(self.req(path+'/approve',dict(original=True,quality=True,claims=True,platform=True))[0],200)
        status,data=self.req(path+'/export');self.assertEqual(status,200)
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            self.assertIn('defect_tracker.html',z.namelist());self.assertIn('guide.pdf',z.namelist())
            tool=z.read('defect_tracker.html').decode();self.assertIn('localStorage',tool);self.assertIn('备份 JSON',tool)
        raw='platform,order_id,paid,refund,fee\n测试平台,T001,19.90,0,0.90\n'
        self.assertEqual(self.req(path+'/import_orders',{'csv':raw})[0],200)
        report=json.loads(self.req(path+'/report')[1]);self.assertEqual(report['net'],19.0)
        self.assertEqual(report['orders'],1)
