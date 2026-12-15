// Reuse the same pagination, recovery, filtering and stale-response protection across native tabs.
const C=require('./content'),F=require('./favorites');
function createListPage(kinds,initial){
 return {data:{tabs:kinds.map(kind=>({kind,label:C.labels[kind]||'本机收藏'})),kind:initial,rows:[],visible:[],query:'',next:0,busy:false,error:'',partial:false},
 onLoad(){this._epoch=0;this.reload()},
 onShow(){if(this.data.kind==='saved')this.saved();if(kinds.includes('handbook')){const app=getApp(),kind=app.globalData.requestedLibrary;app.globalData.requestedLibrary=null;if(kinds.includes(kind)&&kind!==this.data.kind)this.select(kind)}},
 onUnload(){this._epoch++},
 select(kind){if(!kinds.includes(kind)||kind===this.data.kind)return;this._epoch++;this.setData({kind,query:'',rows:[],visible:[],next:0,busy:false,error:'',partial:false});return this.reload()},
 choose(e){return this.select(e.currentTarget.dataset.kind)},
 search(e){this.setData({query:e.detail.value});this.render()},
 render(){this.setData({visible:C.filter(this.data.rows,this.data.query)})},
 saved(){this.setData({rows:F.read(),next:null,busy:false,error:'',partial:false});this.render()},
 reload(){if(this.data.kind==='saved'){this.saved();return Promise.resolve()}this._epoch++;this.setData({rows:[],visible:[],next:0,busy:false,error:'',partial:false});return this.load()},
 async load(){const {kind,next,busy}=this.data;if(busy||next===null||kind==='saved')return;const epoch=this._epoch;this.setData({busy:true,error:''});try{const d=await C.list(C.wxGet,kind,next);if(epoch!==this._epoch)return;this.setData({rows:C.merge(this.data.rows,d.items.map(({raw,...x})=>x)),next:d.next,partial:d.partial});this.render()}catch{if(epoch===this._epoch)this.setData({error:'读取失败，已加载内容保留，请重试。'})}finally{if(epoch===this._epoch)this.setData({busy:false})}},
 onPullDownRefresh(){Promise.resolve(this.reload()).finally(()=>wx.stopPullDownRefresh())},
 open(e){const {kind,id}=e.currentTarget.dataset;if(C.valid(kind,id))wx.navigateTo({url:'/pages/article/index?kind='+kind+'&id='+encodeURIComponent(id)})},
 onShareAppMessage(){return {title:'外快 · 从真实需求开始',path:'/pages/discover/index'}}
 }
}
module.exports={createListPage};
