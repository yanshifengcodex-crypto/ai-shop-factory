const {valid}=require('./content');
const KEY='waikuai.local.favorites.v1';
const LIMIT=200;

function read(){
 const stored=wx.getStorageSync(KEY);
 if(stored===''||stored==null)return [];
 if(!Array.isArray(stored))throw Error('本机收藏格式异常');
 return stored.filter(row=>row&&valid(row.kind,row.id)&&typeof row.title==='string').slice(0,LIMIT)
}

function has(kind,id){
 return read().some(row=>row.kind===kind&&row.id===id)
}

function toggle(row){
 const rows=read();
 const index=rows.findIndex(saved=>saved.kind===row.kind&&saved.id===row.id);
 if(index>=0)rows.splice(index,1);
 else{
  const {key,kind,id,title,summary,label,tags}=row;
  rows.unshift({key,kind,id,title,summary,label,tags})
 }
 wx.setStorageSync(KEY,rows.slice(0,LIMIT));
 return index<0
}

module.exports={read,has,toggle};
