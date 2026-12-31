// Reuse the same pagination, recovery, filtering and stale-response protection across native tabs.
const C=require('./content'),F=require('./favorites');
function createListPage(kinds,initial){
 return {data:{tabs:kinds.map(kind=>({kind,label:C.labels[kind]||'本机收藏'})),kind:initial,rows:[],visible:[],query:'',next:0,busy:false,error:'',partial:false},
 onLoad(){this._epoch=0;if(initial!=='saved')return this.reload()},
 onShow(){if(this.data.kind==='saved')this.saved();if(kinds.includes('handbook')){const app=getApp(),kind=app.globalData.requestedLibrary;app.globalData.requestedLibrary=null;if(kinds.includes(kind)&&kind!==this.data.kind)this.select(kind)}},
 onUnload(){this._epoch++},
 select(kind){if(!kinds.includes(kind)||kind===this.data.kind)return;this._epoch++;this.setData({kind,query:'',rows:[],visible:[],next:0,busy:false,error:'',partial:false});return this.reload()},
 choose(e){return this.select(e.currentTarget.dataset.kind)},
 search(e){this.setData({query:e.detail.value});this.render()},
 submitSearch(){},
 clearSearch(){this.setData({query:''});this.render()},
 render(){this.setData({visible:this.data.kind==='research'?this.data.rows:C.filter(this.data.rows,this.data.query)})},
 saved(){
  try{
   this.setData({rows:F.read(),next:null,busy:false,error:'',partial:false});
   this.render()
  }catch{
   this.setData({error:this.data.rows.length?'本机收藏暂时无法读取，已保留当前列表。':'本机收藏暂时无法读取，请重试。'})
  }
 },
 reload(){
  if(this.data.kind==='saved'){this.saved();return Promise.resolve()}
  this._failedRefresh=false;
  return this.fetchPage(0,true)
 },
 load(){
  const {next,busy,kind}=this.data;
  if(busy||kind==='saved')return;
  if(this._failedRefresh)return this.reload();
  if(next!==null)return this.fetchPage(next,false)
 },
 async fetchPage(offset,replace){
  const kind=this.data.kind,epoch=++this._epoch;
  this.setData({busy:true,error:''});
  try{
   const page=await C.list(C.wxGet,kind,offset,this.data.query,{topic:this.data.topic});
   if(epoch!==this._epoch)return;
   const items=page.items.map(({raw,...entry})=>kind==='research'?{...entry,displayTitle:C.researchTitle(entry.title)}:entry);
   this.setData({rows:replace?items:C.merge(this.data.rows,items),next:page.next,partial:page.partial});
   this.render()
  }catch(error){
   if(epoch!==this._epoch)return;
   this._failedRefresh=replace;
   this.setData({error:error?.code==='request-domain'?'小程序请求域名尚未配置，暂时无法读取外快内容。':this.data.rows.length?'读取失败，已保留当前列表。':'暂时无法读取内容，请重试。'})
  }finally{
   if(epoch===this._epoch)this.setData({busy:false})
  }
 },
 onPullDownRefresh(){Promise.resolve(this.reload()).finally(()=>wx.stopPullDownRefresh())},
 open(e){const {kind,id}=e.currentTarget.dataset;if(C.valid(kind,id))wx.navigateTo({url:'/pages/article/index?kind='+kind+'&id='+encodeURIComponent(id)})},
 onShareAppMessage(){return {title:'外快 · 从真实需求开始',path:'/pages/discover/index'}}
 }
}
module.exports={createListPage};
