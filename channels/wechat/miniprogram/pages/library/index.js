const {createListPage}=require('../../lib/list-page');
const C=require('../../lib/content');
const sections=[
 {kind:'materials',label:'资料模板',description:'清单、表格和可复制的交付样例',action:'拿模板',symbol:'表'},
 {kind:'handbook',label:'副业库',description:'按方向找具体做法与交付流程',action:'查做法',symbol:'案'},
 {kind:'learn',label:'教程',description:'跟着步骤练习一个小任务',action:'学方法',symbol:'学'},
 {kind:'benefits',label:'免费领',description:'查看使用条件、来源与有效期',action:'找资源',symbol:'领'}
];
const categories=[
 {id:'',label:'全部'},{id:'commerce',label:'电商'},{id:'content',label:'内容'},
 {id:'service',label:'服务'},{id:'tech',label:'技术'},{id:'other',label:'其他'}
];
const page=createListPage(sections.map(({kind})=>kind),'materials');
const {readPage,reload,onUnload,search,clearSearch}=page;
const refreshAfter=75*1000;

Object.assign(page.data,{
 tabs:sections,sections,categories,
 overview:true,sectionTitle:'资料模板',category:'',searchInput:'',remoteSearch:false,
 template:null,templateBusy:true,templateError:false
});

page.requestedKind=function(){
 const app=getApp();
 const kind=app.globalData.requestedLibrary;
 app.globalData.requestedLibrary=null;
 return sections.some(section=>section.kind===kind)?kind:null;
};
page.onLoad=function(){
 this._epoch=0;
 const kind=this.requestedKind();
 return kind?this.select(kind):this.loadTemplate();
};
page.onShow=function(){
 const kind=this.requestedKind();
 if(kind)return this.select(kind);
};
page.onUnload=function(){
 this._templateRequest=null;
 onUnload.call(this);
};
page.materialIndex=function(force=false){
 if(!force&&this._materialIndex&&Date.now()-this._materialIndex.at<refreshAfter)return Promise.resolve(this._materialIndex.data);
 if(this._materialRequest)return this._materialRequest;
 this._materialRequest=C.list(C.wxGet,'materials').then(data=>{
  this._materialIndex={at:Date.now(),data};
  return data;
 }).finally(()=>{this._materialRequest=null;});
 return this._materialRequest;
};
page.loadTemplate=async function(force=false){
 const request={};
 this._templateRequest=request;
 this.setData({templateBusy:true,templateError:false});
 try{
  const {items}=await this.materialIndex(force);
  if(this._templateRequest===request){
   const first=items[0];
   this.setData({template:first?{id:first.id,title:first.title,summary:first.summary}:null});
  }
 }catch{
  if(this._templateRequest===request)this.setData({templateError:true});
 }finally{
  if(this._templateRequest===request)this.setData({templateBusy:false});
 }
};
page.readPage=function(kind,offset){
 if(kind==='materials')return this.materialIndex();
 return readPage.call(this,kind,offset);
};
page.reload=function(){
 if(this.data.overview)return this.loadTemplate(true);
 if(this.data.kind==='materials')this._materialIndex=null;
 return reload.call(this);
};
page.select=function(kind){
 const section=sections.find(item=>item.kind===kind);
 if(!section||(!this.data.overview&&kind===this.data.kind))return;
 wx.pageScrollTo?.({scrollTop:0,duration:0});
 this.setData({overview:false,kind,sectionTitle:section.label,category:'',query:'',searchInput:'',remoteSearch:C.serverSearch(kind),rows:[],visible:[],next:0,partial:false});
 return reload.call(this);
};
page.goOverview=function(){
 this._epoch++;
 wx.pageScrollTo?.({scrollTop:0,duration:0});
 this.setData({overview:true,query:'',searchInput:'',busy:false,error:''});
 if(!this.data.template&&!this.data.templateError)return this.loadTemplate();
};
page.search=function(e){
 if(!this.data.remoteSearch)return search.call(this,e);
 this.setData({searchInput:e.detail.value});
 if(!this.data.searchInput.trim()&&this.data.query)return this.clearSearch();
};
page.submitSearch=function(){
 if(!this.data.remoteSearch)return;
 const query=this.data.searchInput.trim();
 if(query===this.data.query&&!this.data.error)return;
 this.setData({query,rows:[],visible:[],next:0});
 return reload.call(this);
};
page.clearSearch=function(){
 if(!this.data.remoteSearch)return clearSearch.call(this);
 this.setData({searchInput:''});
 return this.submitSearch();
};
page.chooseCategory=function(e){
 const category=e.currentTarget.dataset.category;
 if(this.data.kind!=='handbook'||this.data.category===category||!categories.some(item=>item.id===category))return;
 this.setData({category,rows:[],visible:[],next:0});
 return reload.call(this);
};

Page(page);
