const {createListPage}=require('../../lib/list-page');
const C=require('../../lib/content');

const page=createListPage(['research'],'research');
const topics=[
 {id:'copy',title:'文案营销',short:'文案',example:'商品文案、活动推广',symbol:'文'},
 {id:'design',title:'设计素材',short:'设计',example:'插画、海报、动效',symbol:'图'},
 {id:'shop',title:'小店运营',short:'小店',example:'预约、上架、核对',symbol:'店'},
 {id:'tools',title:'工具自动化',short:'自动化',example:'脚本、表格、工作流',symbol:'工'}
];
const cacheKey='waikuai:discover-home:v1';
const maxAge=30*60*1000;

Object.assign(page.data,{
 topics,
 topic:'',
 collection:false,
 searchInput:'',
 searchHint:'',
 highlights:[],
 lead:null,
 failedCover:'',
 homeBusy:true,
 homeError:'',
 shortcuts:[
  {kind:'handbook',action:'副业库',example:'查找系统做法'},
  {kind:'learn',action:'教程',example:'跟着步骤练习'},
  {kind:'benefits',action:'免费领',example:'查看领取条件'}
 ]
});

function homeCards(items){
 if(!Array.isArray(items))return [];
 return items.filter(item=>item&&C.valid('research',item.id)&&typeof item.title==='string'&&item.title.trim())
  .slice(0,3).map(({id,title,summary,cover})=>({
   id,
   title:C.researchTitle(title),
   summary:typeof summary==='string'?summary.trim():'',
   cover:typeof cover==='string'&&cover.startsWith(C.ORIGIN+'/')?C.safeImage(cover.slice(C.ORIGIN.length)):null
  }));
}

page.showHomeCards=function(highlights){
 const first=highlights[0];
 const short=first?.title.split(/[，。；]/,1)[0].trim();
 const lead=first?{...first,headline:short.length>=12&&short.length<=36?short:first.title}:null;
 this.setData({highlights,lead});
};
page.hideLeadCover=function(e){
 const cover=e.currentTarget.dataset.cover;
 if(cover&&cover===this.data.lead?.cover)this.setData({failedCover:cover});
};

const {reload,onUnload}=page;
page.onLoad=function(){
 this._epoch=0;
 try{
  const cached=wx.getStorageSync(cacheKey);
  if(Number.isSafeInteger(cached?.at)&&cached.at<=Date.now()&&Date.now()-cached.at<maxAge)this.showHomeCards(homeCards(cached.items));
 }catch{/* Storage is optional on the public home. */}
 return this.loadHome();
};
page.loadHome=async function(){
 const request={};
 this._homeRequest=request;
 this.setData({homeBusy:true,homeError:''});
 try{
  const {items}=await C.list(C.wxGet,'research',0,'',{limit:3});
  if(this._homeRequest!==request)return;
  const highlights=homeCards(items);
  this.showHomeCards(highlights);
  try{wx.setStorageSync(cacheKey,{at:Date.now(),items:highlights})}catch{/* Network result is already visible. */}
 }catch(error){
  if(this._homeRequest===request)this.setData({homeError:error?.code==='request-domain'?'小程序请求域名尚未配置，暂时无法读取外快内容。':this.data.highlights.length?'暂时无法更新，正在展示上次的案例。':'暂时无法读取案例。'});
 }finally{
  if(this._homeRequest===request){
   this._homeRequest=null;
   this.setData({homeBusy:false});
  }
 }
};
page.reload=function(){return this.data.collection?reload.call(this):this.loadHome()};
page.onUnload=function(){
 this._homeRequest=null;
 onUnload.call(this);
};
page.search=function(e){
 const searchInput=e.detail.value;
 this.setData({searchInput,searchHint:''});
 if(!searchInput.trim()&&this.data.query)return this.clearSearch();
};
page.submitSearch=function(){
 const query=this.data.searchInput.trim().replace(/\s+/g,' ');
 if(query.split(' ').length>12){
  this.setData({searchHint:'请把关键词缩短到 12 组以内。'});
  return;
 }
 if(query===this.data.query&&this.data.collection&&!this.data.error)return;
 if(!query&&!this.data.collection)return;
 return this.openCollection(this.data.topic,query);
};
page.clearSearch=function(){
 this.setData({searchInput:'',searchHint:''});
 if(this.data.query)return this.openCollection(this.data.topic,'');
};
page.chooseTopic=function(e){
 const topic=e.currentTarget.dataset.topic;
 if(!(topic===''||topics.some(item=>item.id===topic)))return;
 if(this.data.collection&&topic===this.data.topic)return;
 return this.openCollection(topic,this.data.query);
};
page.openCollection=function(topic='',query=''){
 wx.pageScrollTo?.({scrollTop:0,duration:0});
 this.setData({collection:true,topic,query,searchInput:query,searchHint:'',rows:[],visible:[],next:0});
 return reload.call(this);
};
page.returnHome=function(){
 this._epoch++;
 wx.pageScrollTo?.({scrollTop:0,duration:0});
 this.setData({collection:false,topic:'',query:'',searchInput:'',searchHint:'',rows:[],visible:[],busy:false,error:'',next:0});
 if(!this.data.highlights.length&&!this._homeRequest)return this.loadHome();
};
page.openLibrary=function(e){
 getApp().globalData.requestedLibrary=e.currentTarget.dataset.kind;
 wx.switchTab({url:'/pages/library/index'});
};
Page(page);
