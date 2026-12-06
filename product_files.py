"""Portable, dependency-free OOXML and offline product assets."""
import html, io, re, zipfile
from xml.sax.saxutils import escape

XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
MAIN='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
PKG='http://schemas.openxmlformats.org/package/2006/relationships'
def clean(value):
    return escape(re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', '',str(value))[:32767])
def xlsx(rows,title):
    data=[['任务','状态','证据','备注']]+[list(row) for row in rows]
    if len(data)>10001 or any(len(r)!=4 for r in data): raise ValueError('工作簿行列数不合法')
    xmlrows=[]
    for i,row in enumerate(data,1):
        cells=[]
        for j,val in enumerate(row):
            ref=chr(65+j)+str(i)
            # Inline strings prevent formula injection; no external links or macros.
            cells.append(f'<c r="{ref}" s="{1 if i==1 else 2}" t="inlineStr"><is><t xml:space="preserve">{clean(val)}</t></is></c>')
        xmlrows.append(f'<row r="{i}" ht="{28 if i==1 else 42}" customHeight="1">{"".join(cells)}</row>')
    types=XML+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'
    rootrels=XML+f'<Relationships xmlns="{PKG}"><Relationship Id="rId1" Type="{REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    workbook=XML+f'<workbook xmlns="{MAIN}" xmlns:r="{REL}"><sheets><sheet name="任务清单" sheetId="1" r:id="rId1"/></sheets></workbook>'
    rels=XML+f'<Relationships xmlns="{PKG}"><Relationship Id="rId1" Type="{REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="{REL}/styles" Target="styles.xml"/></Relationships>'
    styles=XML+f'<styleSheet xmlns="{MAIN}">'+'''<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF19746E"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'''
    sheet=XML+f'<worksheet xmlns="{MAIN}"><dimension ref="A1:D{len(data)}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="1" width="42" customWidth="1"/><col min="2" max="2" width="18" customWidth="1"/><col min="3" max="4" width="36" customWidth="1"/></cols><sheetData>{"".join(xmlrows)}</sheetData><autoFilter ref="A1:D{len(data)}"/></worksheet>'
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
        for path,body in {'[Content_Types].xml':types,'_rels/.rels':rootrels,'xl/workbook.xml':workbook,'xl/_rels/workbook.xml.rels':rels,'xl/styles.xml':styles,'xl/worksheets/sheet1.xml':sheet}.items(): z.writestr(path,body)
    return buf.getvalue()

def checklist(item):
    esc=html.escape
    rows=''.join('<tr><td><input type="checkbox" aria-label="完成任务"></td><td>'+esc(str(r[0]))+'</td><td><input aria-label="状态" value="'+esc(str(r[1]),quote=True)+'"></td><td><textarea aria-label="证据">'+esc(str(r[2]))+'</textarea></td><td><textarea aria-label="备注">'+esc(str(r[3]))+'</textarea></td></tr>' for r in item['rows'])
    return '''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'''+esc(item['title'])+'''</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#203d39;background:#eef5f3;margin:0;padding:24px}main{max-width:1000px;margin:auto;background:white;border-radius:16px;padding:24px}h1{font-size:clamp(22px,4vw,34px)}progress{width:100%;height:20px;accent-color:#19746e}button{background:#19746e;color:white;border:0;border-radius:7px;padding:10px 16px;margin:8px 6px 8px 0;cursor:pointer}table{border-collapse:collapse;width:100%}th,td{padding:10px 6px;text-align:left;border-bottom:1px solid #c9dad5}textarea,input:not([type=checkbox]){width:100%;box-sizing:border-box;font:inherit;border:1px solid #c9dad5;padding:5px;border-radius:4px}textarea{min-width:90px}div.scroll{overflow-x:auto}tr.done{background:#e4f4e8}small{color:#506762}@media print{button{display:none}body{background:white;padding:0}main{padding:0}}</style><main><h1>'''+esc(item['title'])+'''</h1><p>'''+esc(item['summary'])+'''</p><p id="progress-text" role="status"></p><progress id="progress" value="0"></progress><div class="scroll"><table><thead><tr><th>完成</th><th>任务</th><th>状态</th><th>证据</th><th>备注</th></tr></thead><tbody>'''+rows+'''</tbody></table></div><button id="csv">保存当前记录为 CSV</button><button id="print">打印 / 保存 PDF</button><p><small>本工具完全离线运行，不上传数据。关闭页面前请导出记录；浏览器刷新会丢失未导出的修改。</small></p></main><script>
const rows=[...document.querySelectorAll("tbody tr")],bar=document.getElementById("progress"),txt=document.getElementById("progress-text");
function refresh(){let n=0;for(const row of rows){const yes=row.querySelector("input[type=checkbox]").checked;row.classList.toggle("done",yes);n+=yes?1:0}bar.max=Math.max(rows.length,1);bar.value=n;txt.textContent="已完成 "+n+" / "+rows.length}
document.querySelector("tbody").addEventListener("change",refresh);refresh();
function csvCell(v){v=String(v);if(/^[\\s]*[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"'}
document.getElementById("csv").onclick=()=>{const data=[["完成","任务","状态","证据","备注"],...rows.map(row=>[row.querySelector("input[type=checkbox]").checked?"是":"否",row.cells[1].textContent,row.cells[2].querySelector("input").value,row.cells[3].querySelector("textarea").value,row.cells[4].querySelector("textarea").value])];const blob=new Blob(["\\ufeff"+data.map(row=>row.map(csvCell).join(",")).join("\\r\\n")],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="任务清单.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
document.getElementById("print").onclick=()=>window.print();
</script></html>'''

def listing(item):
    esc=html.escape
    sections=''.join('<li>'+esc(s['heading'])+'</li>' for s in item['sections'])
    return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(item['title'])+'</title><style>body{margin:0;padding:25px;background:#f0f5f4;color:#203d39;font:16px/1.7 system-ui}main{max-width:850px;margin:auto;background:white;padding:30px;border-radius:18px}img{max-width:280px;width:100%;border-radius:10px}h1{font-size:28px}h2{font-size:20px;color:#19746e}li{margin:8px 0}</style><main><img src="cover.svg" alt="商品封面"><h1>'+esc(item['title'])+'</h1><p>'+esc(item['summary'])+'</p><h2>内容目录</h2><ul>'+sections+'</ul><h2>交付内容</h2><p>HTML 指南、Excel 任务清单、CSV、离线交互工具。</p><h2>商品介绍</h2><p>'+esc(item['marketing'])+'</p><h2>使用限制</h2><p>'+esc(item['limitations'])+'</p></main></html>'
