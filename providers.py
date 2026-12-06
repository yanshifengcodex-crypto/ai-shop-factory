"""Explicit minimal connectivity probes, not commercial validation."""
import json,os
from urllib.parse import urlparse
from urllib.request import Request,build_opener,HTTPRedirectHandler
from urllib.error import HTTPError
import radar
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None
def open_request(req,timeout):
    return build_opener(NoRedirect()).open(req,timeout=timeout)
def model_config():
    key=os.getenv('SHOP_AI_KEY','');base=os.getenv('SHOP_AI_BASE','').rstrip('/');name=os.getenv('SHOP_AI_MODEL','')
    if not all((key,base,name)):raise ValueError('模型配置不完整')
    u=urlparse(base)
    # Local models may explicitly use loopback HTTP; remote credentials require HTTPS.
    if not u.hostname or u.username or u.password or u.query or u.fragment or not (u.scheme=='https' or (u.scheme=='http' and u.hostname in ('localhost','127.0.0.1','::1'))):
        raise ValueError('模型 API 地址必须是 HTTPS 或本机 HTTP')
    return key,base,name
def probe(d,opener=None,search=None):
    if d.get('allow_external') is not True:raise ValueError('请确认一次外部连通性检查可能消耗额度')
    target=d.get('provider')
    if target not in ('model','search'):raise ValueError('未知服务')
    try:
        if target=='search':
            rows=(search or radar.search)('digital product templates')
            if not rows:raise ValueError('搜索没有返回来源')
            return dict(provider=target,ok=True,detail='搜索服务返回有效来源；尚未验证真实市场需求',sources=len(rows))
        key,base,name=model_config()
        req=Request(base+'/chat/completions',data=json.dumps({'model':name,'messages':[{'role':'user','content':'Reply with OK.'}],'max_tokens':8}).encode(),headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'})
        with (opener or open_request)(req,timeout=25) as res:
            data=json.loads(res.read(100000))
        content=data['choices'][0]['message']['content']
        if not isinstance(content,str) or not content.strip():raise ValueError('模型未返回文本')
        return dict(provider=target,ok=True,detail='模型返回非空文本；尚未验收商品质量或费用')
    except HTTPError as e:
        return dict(provider=target,ok=False,detail='服务返回 HTTP '+str(e.code)+'；请检查密钥、模型与额度')
    except Exception:
        # Never expose headers, secrets, provider response body or URL query.
        return dict(provider=target,ok=False,detail='未通过：检查服务端配置、网络、模型参数及可用额度')
