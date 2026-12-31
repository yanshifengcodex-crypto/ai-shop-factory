const C=require('../../lib/content');
const F=require('../../lib/favorites');
const A=require('../../lib/account');

const defaultShareImage='/assets/brand/workbench.jpg';
const shareMenus=['shareAppMessage','shareTimeline'];

function singlePageEntry(){
 const scene=wx.getEnterOptionsSync?.()?.scene??wx.getLaunchOptionsSync?.()?.scene;
 return scene===1154;
}

function articleShare(article,coverFailed){
 if(!article||!C.valid(article.kind,article.id))return null;
 const query='kind='+encodeURIComponent(article.kind)+'&id='+encodeURIComponent(article.id);
 const cover=typeof article.cover==='string'&&article.cover.startsWith(C.ORIGIN)
  ? C.safeImage(article.cover.slice(C.ORIGIN.length))
  : null;
 return {title:article.title,query,imageUrl:coverFailed?defaultShareImage:cover||defaultShareImage};
}

const practicalHeadings=[
 {label:'看样稿',pattern:/样品结果|样稿|样品|成品|样板|可[^，。]{0,8}复制[^，。]{0,8}(?:试单|报告|模板)|交付(?:结果|示例)/},
 {label:'看做法',pattern:/制作脚本|操作步骤|制作步骤|工作流程|可运行|可复制[^，。]{0,8}(?:提示词|练习)|复算|如何制作/},
 {label:'看试单验收',pattern:/试单[^，。]{0,14}(?:验收|验证)|验收(?:条件|标准|办法|清单)/}
];

function practicalSections(headings){
 const sections=[];
 for(const {label,pattern} of practicalHeadings){
  const found=headings.find(heading=>pattern.test(heading.text)&&!sections.some(section=>section.key===heading.key));
  if(found)sections.push({key:found.key,label,title:found.text});
 }
 return sections;
}

Page({
 data:{
  article:null,headings:[],practical:[],contentsOpen:false,busy:false,error:'',retryable:false,
  saved:false,favoriteError:'',cloudSaved:false,cloudAvailable:false,cloudBusy:false,
  cloudNotice:'',materialNotice:'',templateNotice:null,singlePage:false,coverFailed:false
 },
 onLoad(q){
  this.kind=q.kind;
  this.id=q.id;
  this._epoch=0;
  this.setData({singlePage:singlePageEntry()});
  return this.load();
 },
 onUnload(){this._epoch++},
 async load(){
  if(!this.data.singlePage)wx.hideShareMenu?.({menus:shareMenus});
  if(!C.valid(this.kind,this.id)){
   this.setData({error:'内容编号无效'});
   return;
  }
  const epoch=++this._epoch;
  this.setData({busy:true,error:'',retryable:false,article:null,headings:[],practical:[],contentsOpen:false,saved:false,
   favoriteError:'',cloudAvailable:false,cloudSaved:false,cloudBusy:false,cloudNotice:'',materialNotice:'',templateNotice:null,coverFailed:false});
  try{
   const a=await C.detail(C.wxGet,this.kind,this.id);
   if(epoch!==this._epoch)return;
   if(!a){
    this.setData({error:'内容尚未发布、已过期或已撤回'});
    return;
   }
   const {raw,...article}=a;
   const firstBlock=article.blocks[0];
   if(firstBlock?.type==='h'&&firstBlock.text.trim()===article.title.trim())article.blocks=article.blocks.slice(1);
   const headings=article.blocks.filter(block=>block.type==='h');
   this.setData({article,headings,practical:article.kind==='research'&&!this.data.singlePage?practicalSections(headings):[]});
   if(!this.data.singlePage){
    this.readSaved();
    wx.setNavigationBarTitle({title:a.label});
    wx.showShareMenu?.({menus:shareMenus});
    if(a.kind==='benefits')void this.readCloud(epoch,a.id);
   }
  }catch{
   if(epoch===this._epoch)this.setData({error:'读取失败，请重试。',retryable:true});
  }finally{
   if(epoch===this._epoch)this.setData({busy:false});
  }
 },
 async readCloud(epoch,id){
  if(this.data.singlePage)return;
  this.setData({cloudAvailable:false,cloudSaved:false,cloudNotice:''});
  if(!A.signed())return;
  try{
   const r=await A.api('benefit-personal',null,true);
   if(epoch===this._epoch)this.setData({cloudAvailable:true,cloudSaved:(r.saved||[]).includes(id)});
  }catch(e){
   if(epoch===this._epoch)this.setData({cloudNotice:e.message});
  }
 },
 async saveCloud(){
  if(this.data.singlePage||!this.data.cloudAvailable||this.data.cloudBusy||!this.data.article)return;
  const id=this.data.article.id,enabled=!this.data.cloudSaved,epoch=this._epoch;
  this.setData({cloudBusy:true,cloudNotice:''});
  try{
   const r=await A.api('benefit-save',{id,enabled},true);
   if(epoch===this._epoch)this.setData({cloudSaved:r.enabled===true});
  }catch(e){
   if(epoch===this._epoch)this.setData({cloudNotice:e.message,cloudAvailable:A.signed()});
  }finally{
   if(epoch===this._epoch)this.setData({cloudBusy:false});
  }
 },
 copyMaterialPage(){
  const article=this.data.article;
  if(this.data.singlePage||article?.kind!=='materials'||!C.valid('materials',article.id))return;
  const epoch=this._epoch;
  wx.setClipboardData({
   data:C.ORIGIN+'/resources?kit='+encodeURIComponent(article.id),
   success:()=>{if(this._epoch===epoch)this.setData({materialNotice:'已复制，可以在浏览器打开。'});},
   fail:()=>{if(this._epoch===epoch)this.setData({materialNotice:'复制链接失败，请重试。'});}
  });
 },
 copyTemplate(e){
  const article=this.data.article;
  if(this.data.singlePage||article?.kind!=='materials')return;
  const index=Number(e.currentTarget.dataset.index);
  const template=article.templates[index];
  if(!Number.isInteger(index)||!template?.text.trim())return;
  const epoch=this._epoch;
  wx.setClipboardData({
   data:template.text,
   success:()=>{if(this._epoch===epoch)this.setData({templateNotice:{index,message:'模板已复制。'}});},
   fail:()=>{if(this._epoch===epoch)this.setData({templateNotice:{index,message:'模板未能复制，请重试。'}});}
  });
 },
 toggleContents(){this.setData({contentsOpen:!this.data.contentsOpen})},
 jumpToSection(e){
  const key=Number(e.currentTarget.dataset.key);
  if(!this.data.headings.some(heading=>heading.key===key))return;
  this.setData({contentsOpen:false},()=>{
   wx.pageScrollTo({selector:'#section-'+key,offsetTop:-58,duration:200});
  });
 },
 readSaved(){
  const article=this.data.article;
  if(this.data.singlePage||!article)return;
  try{
   this.setData({saved:F.has(article.kind,article.id),favoriteError:''})
  }catch{
   this.setData({favoriteError:'暂时无法读取本机收藏。'})
  }
 },
 save(){
  const article=this.data.article;
  if(this.data.singlePage||!article||this.data.favoriteError)return;
  try{
   this.setData({saved:F.toggle(article)})
  }catch{
   this.setData({favoriteError:'本机收藏未能更新。'})
  }
 },
 coverError(){
  this.setData({coverFailed:true});
 },
 onShareAppMessage(){
  if(this.data.singlePage)return;
  const share=articleShare(this.data.article,this.data.coverFailed);
  return share
   ? {title:share.title,path:'/pages/article/index?'+share.query,imageUrl:share.imageUrl}
   : {title:'外快',path:'/pages/discover/index',imageUrl:defaultShareImage};
 },
 onShareTimeline(){
  if(!this.data.singlePage)return articleShare(this.data.article,this.data.coverFailed)||undefined;
 }
});
