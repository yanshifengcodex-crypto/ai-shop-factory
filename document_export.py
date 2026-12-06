"""Native PDF and editable PPTX. Original product content only."""
import io,re,unicodedata
from xml.sax.saxutils import escape
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,PageBreak
from pptx import Presentation
from pptx.util import Inches,Pt
from pptx.dml.color import RGBColor
from pptx.oxml.xmlchemy import OxmlElement

FONT='STSong-Light'
def clean(value):
    return re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]','',str(value))
def pdf(item):
    pdfmetrics.registerFont(UnicodeCIDFont(FONT))
    buf=io.BytesIO()
    doc=SimpleDocTemplate(buf,pagesize=A4,leftMargin=52,rightMargin=52,topMargin=56,bottomMargin=55,title=clean(item['title']),author='AI Shop Factory')
    teal=colors.HexColor('#19746e'); dark=colors.HexColor('#203d39')
    style=lambda name,size,lead,color,after:ParagraphStyle(name,fontName=FONT,fontSize=size,leading=lead,textColor=color,spaceAfter=after,wordWrap='CJK',alignment=TA_LEFT,allowWidows=1,allowOrphans=1)
    title=style('Title',26,36,dark,22); heading=style('Heading',17,25,teal,12); body=style('Body',12,20,dark,12); small=style('Small',10,16,dark,8)
    def para(text,s): return Paragraph(escape(clean(text)).replace('\n','<br/>'),s)
    flow=[para('原创数字商品 / PRODUCT KIT',small),Spacer(1,50),para(item['title'],title),para(item['summary'],body),Spacer(1,20),para('内容目录',heading)]
    flow += [para(f'{i:02d}  {s["heading"]}',body) for i,s in enumerate(item['sections'],1)]
    flow.append(PageBreak())
    for s in item['sections']: flow.extend([para(s['heading'],heading),para(s['body'],body),Spacer(1,8)])
    flow.extend([para('使用说明与限制',heading),para(item['limitations'],body)])
    def footer(canvas,doc):
        canvas.saveState(); w,h=A4; canvas.setStrokeColor(teal);canvas.line(52,40,w-52,40);canvas.setFont(FONT,9);canvas.setFillColor(dark);canvas.drawString(52,25,'AI SHOP FACTORY');canvas.drawRightString(w-52,25,str(doc.page));canvas.restoreState()
    doc.build(flow,onFirstPage=footer,onLaterPages=footer)
    return buf.getvalue()
def chunks(text,width=38,lines=8):
    # Bound the line count and wide-character width so long CJK text does not overflow.
    out=[]; line=''; used=0
    for c in clean(text):
        w=2 if unicodedata.east_asian_width(c) in 'WFA' else 1
        if c=='\n' or used+w>width:
            out.append(line);line='';used=0
            if c=='\n':continue
        line+=c;used+=w
    if line or not out:out.append(line)
    return ['\n'.join(out[i:i+lines]) for i in range(0,len(out),lines)]
def pptx(item):
    prs=Presentation();prs.slide_width=Inches(13.333);prs.slide_height=Inches(7.5)
    teal=RGBColor(25,116,110);dark=RGBColor(32,61,57);muted=RGBColor(80,103,98)
    def box(slide,text,x,y,w,h,size,color,bold=False):
        tf=slide.shapes.add_textbox(Inches(x),Inches(y),Inches(w),Inches(h)).text_frame
        tf.word_wrap=True;tf.margin_left=Inches(.05);tf.margin_right=Inches(.05)
        for i,line in enumerate(clean(text).split('\n')):
            p=tf.paragraphs[0] if i==0 else tf.add_paragraph();p.space_after=Pt(6)
            run=p.add_run();run.text=line;run.font.name='Microsoft YaHei';run.font.size=Pt(size);run.font.color.rgb=color;run.font.bold=bold
            ea=OxmlElement('a:ea');ea.set('typeface','Microsoft YaHei');run._r.get_or_add_rPr().append(ea)
    def page(head,text,sub='原创数字商品'):
        sl=prs.slides.add_slide(prs.slide_layouts[6]);sl.background.fill.solid();sl.background.fill.fore_color.rgb=RGBColor(244,249,247)
        box(sl,sub,0.7,0.35,11.9,.45,14,teal,True)
        box(sl,head,0.7,0.95,11.9,1.35,28,dark,True)
        box(sl,text,0.8,2.5,11.7,4.0,21,dark)
        box(sl,'AI SHOP FACTORY  /  '+str(len(prs.slides)),0.7,6.95,11.9,.35,11,muted)
    # Split title, summary and sections rather than silently truncating the content.
    for i,part in enumerate(chunks(item['title']+'\n'+item['summary'],64,7)):page('商品介绍' if i==0 else '商品介绍（续）',part)
    for index,s in enumerate(item['sections'],1):
        parts=chunks(s['heading']+'\n'+s['body'],64,7)
        for i,part in enumerate(parts):page('第 '+str(index)+' 节'+('（续）' if i else ''),part)
    for i,part in enumerate(chunks(item['limitations'],64,7)):page('使用说明与限制'+('（续）' if i else ''),part)
    buf=io.BytesIO();prs.save(buf);return buf.getvalue()
