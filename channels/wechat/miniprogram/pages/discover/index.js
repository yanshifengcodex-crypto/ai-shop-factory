const {createListPage}=require('../../lib/list-page');
const {list,wxGet}=require('../../lib/content');

const page=createListPage(['research'],'research');

Object.assign(page.data,{
 shortcuts:[
  {kind:'handbook',action:'逛副业库'},
  {kind:'learn',action:'看教程'},
  {kind:'benefits',action:'找免费资源'}
 ],
 failedCovers:{},
 searchInput:'',
 searchHint:'',
 materials:[],
 materialsBusy:false,
 materialsError:false
});

const {reload,onUnload}=page;
page.search=function(e){
 const searchInput=e.detail.value;
 this.setData({searchInput});
 if(!searchInput.trim()&&this.data.query)return this.clearSearch();
};
page.submitSearch=function(){
 const query=this.data.searchInput.trim().replace(/\s+/g,' ');
 if(query.split(' ').length>12){
  this.setData({searchHint:'请把关键词缩短到 12 组以内。'});
  return;
 }
 if(query===this.data.query&&!this.data.error)return;
 this.setData({query,searchHint:'',rows:[],visible:[],next:0});
 return reload.call(this);
};
page.clearSearch=function(){
 this.setData({searchInput:'',searchHint:''});
 return this.submitSearch();
};
page.reload=function(){
 this.setData({failedCovers:{}});
 return Promise.all([reload.call(this),this.loadMaterials()]);
};
page.onUnload=function(){
 this._materialsRequest=null;
 onUnload.call(this);
};
page.loadMaterials=async function(){
 const request={};
 this._materialsRequest=request;
 this.setData({materialsBusy:true,materialsError:false});
 try{
  const {items}=await list(wxGet,'materials');
  if(this._materialsRequest!==request)return;
  const materials=items.slice(0,2).map(({id,title,summary})=>({id,title,summary}));
  this.setData({materials});
 }catch{
  if(this._materialsRequest===request)this.setData({materialsError:true});
 }finally{
  if(this._materialsRequest===request)this.setData({materialsBusy:false});
 }
};
page.hideFailedCover=function(e){
 const id=e.currentTarget.dataset.id;
 if(!this.data.failedCovers[id])this.setData({failedCovers:{...this.data.failedCovers,[id]:true}});
};
page.showResearch=function(){
 wx.pageScrollTo({selector:'#research',duration:220});
};
page.openLibrary=function(e){
 getApp().globalData.requestedLibrary=e.currentTarget.dataset.kind;
 wx.switchTab({url:'/pages/library/index'});
};
Page(page);
