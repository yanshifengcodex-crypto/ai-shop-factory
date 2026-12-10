"""Collect specifically selected, pinned MIT SVG assets; never execute upstream code."""
import argparse,csv,hashlib,html,json,re,shutil,subprocess
from pathlib import Path
from xml.etree import ElementTree as ET
from ops_agent.bundle import build,verify_download,git_blob
REV="ee6275cfcf4b3b656d5615ec1f0916053fe626a5"
NAMES={"home":"首页","search":"搜索","menu-2":"菜单","arrow-right":"下一步","chevron-left":"返回","download":"下载","upload":"上传","file-text":"文档","folder":"目录","bookmark":"收藏","user":"账号","settings":"设置","check":"成功","alert-circle":"警告","mail":"邮件","calendar":"日历","clock":"时间","chart-bar":"统计","shopping-cart":"购物车","external-link":"外部链接"}
def collect(upstream,out,zip_path):
    upstream=Path(upstream).resolve();out=Path(out);zip_path=Path(zip_path)
    if subprocess.check_output(["git","-C",str(upstream),"rev-parse","HEAD"],text=True).strip()!=REV:raise ValueError("upstream revision mismatch")
    if out.exists():raise ValueError("preserve existing collection")
    license=(upstream/"LICENSE").read_bytes()
    if b"MIT License" not in license or b"Copyright" not in license or b"Permission is hereby granted" not in license:raise ValueError("license mismatch")
    out.mkdir(parents=True);rows=[]
    def store(path,data,source=None):
        target=out/path;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
        row={"path":path,"git_blob":git_blob(data),"origin":"SideDo original" if source is None else "https://github.com/tabler/tabler-icons/blob/"+REV+"/"+source,"license":"SideDo original; distribution subject to operator review" if source is None else "MIT"}
        if source:row["license_path"]="upstream/LICENSE"
        rows.append(row)
    store("upstream/LICENSE",license,"LICENSE")
    for name in NAMES:
        rel="icons/outline/"+name+".svg";raw=(upstream/rel).read_bytes()
        expected=subprocess.check_output(["git","-C",str(upstream),"rev-parse",REV+":"+rel],text=True).strip()
        if git_blob(raw)!=expected or len(raw)>16000:raise ValueError("SVG hash/size mismatch")
        if b"<!DOCTYPE" in raw or b"<!ENTITY" in raw:raise ValueError("unsafe SVG")
        root=ET.fromstring(raw);ns="{http://www.w3.org/2000/svg}"
        if root.tag!=ns+"svg" or root.get("viewBox")!="0 0 24 24" or root.get("stroke-width")!="2":raise ValueError("invalid icon grid")
        for node in root.iter():
            if node.tag not in {ns+x for x in ("svg","path","circle","rect","line","polyline","polygon","ellipse","g")}:raise ValueError("unsafe element")
            for k,v in node.attrib.items():
                if k.lower().startswith("on") or "href" in k.lower() or "url(" in v.lower() or "javascript:" in v.lower():raise ValueError("unsafe attribute")
        store("upstream/"+rel,raw,rel)
    guide="""# 网页接单常用20枚 SVG 图标
20枚 Tabler Icons 原始线性图标，完整 MIT 许可，固定上游版本。不是多鱼独家图标。
解压后打开 preview.html，可离线预览；按图标用途表选用。下载图标复制到项目 assets/icons/download.svg，HTML 使用 <img src="assets/icons/download.svg" alt="" width="24" height="24">，旁边写可见的“下载资料”。单独图标按钮必须提供可访问名称。img 外部加载不继承父级 currentColor；需要跟随文字色使用内联SVG或官方组件。保持24×24视口、2px线宽，不拉伸。
资料站可直接使用 home、search、bookmark、download、file-text、user。商品页可使用 shopping-cart、check、external-link。后台可使用 settings、chart-bar、calendar、clock、alert-circle。保留上游版权及MIT许可。其他品牌、字体、素材许可不包含在内。
官方完整入口 https://tabler.io/icons 。本包静态检查原始文件和本地预览引用；实际客户页面视觉和完整无障碍仍需验收。
"""
    store("00-使用指南.md",guide.encode())
    cards="".join('<div class="tile"><img alt="" src="upstream/icons/outline/'+name+'.svg"><strong>'+html.escape(label)+'</strong><code>'+name+'.svg</code></div>' for name,label in NAMES.items())
    preview='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>多鱼 · 网页常用图标</title><style>body{font:16px system-ui;max-width:960px;margin:40px auto;padding:0 20px;color:#172c27;background:#f7f8f5}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px}.tile{background:white;border:1px solid #dce2dc;border-radius:12px;padding:20px;display:grid;gap:8px;justify-items:center}img{width:32px;height:32px}code{font-size:12px}</style><h1>网页接单 · 20枚常用图标</h1><p>Tabler Icons / MIT · 导航、文件、账号、状态、交易入口</p><main class="grid">'+cards+'</main><p>图标：Paweł Kuna / Tabler Icons，<a href="upstream/LICENSE">完整MIT许可</a>。多鱼整理。</p></html>\n'
    store("preview.html",preview.encode())
    store("01-图标用途.csv",("文件,使用场景\n"+"\n".join(n+".svg,"+v for n,v in NAMES.items())+"\n").encode())
    assert all((out/x).is_file() for x in re.findall(r'<img alt="" src="([^"]+)"',preview))
    manifest={"schema_version":1,"id":"tabler-freelance-web-kit-v1","title":"网页接单常用20枚 SVG 图标与离线预览","state":"review-required","published":False,"files":rows,"limitations":"固定版本原始Tabler线性SVG、完整MIT许可、原创中文指南与离线预览。仅静态文件及ZIP校验，未实际客户交付、网盘上传或正式上架；专项权利与实际交付审核仍必需。"}
    (out/"bundle.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
    receipt=build(out/"bundle.json",zip_path)
    verify_download(zip_path,receipt["sha256"]);receipt.update({"svg_count":len(NAMES),"upstream_commit":REV,"offline_preview_references_verified":True})
    (out/"receipt.json").write_text(json.dumps(receipt,ensure_ascii=False,indent=2)+"\n")
    return receipt
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--upstream",required=True);p.add_argument("--out",required=True);p.add_argument("--zip",required=True);a=p.parse_args();print(json.dumps(collect(a.upstream,a.out,a.zip),ensure_ascii=False))
