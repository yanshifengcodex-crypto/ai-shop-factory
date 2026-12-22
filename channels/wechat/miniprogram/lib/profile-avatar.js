// Avatar images stay in WeChat's local app storage, scoped to the signed-in UID.
const key=id=>'waikuai:avatar:'+id;
const seenKey=(id,section)=>section==='phone'?'waikuai:phone-profile-seen:'+id:'waikuai:profile-seen:'+id;

function read(id){
 try{
  const path=wx.getStorageSync(key(id));
  return typeof path==='string'?path:'';
 }catch{return ''}
}
function seen(id,section){
 try{return wx.getStorageSync(seenKey(id,section))===true}catch{return false}
}
function markSeen(id,section){
 try{wx.setStorageSync(seenKey(id,section),true)}catch{}
}
function discard(path){
 if(!path)return;
 try{wx.getFileSystemManager().removeSavedFile({filePath:path,fail:()=>{}})}catch{}
}
async function save(id,tempFilePath){
 const previous=read(id);
 const stored=await new Promise((resolve,reject)=>wx.getFileSystemManager().saveFile({
  tempFilePath,success:r=>resolve(r.savedFilePath),fail:reject
 }));
 if(typeof stored!=='string'||!stored)throw Error('头像暂未保存，请重试。');
 try{wx.setStorageSync(key(id),stored)}catch(error){discard(stored);throw error}
 if(previous!==stored)discard(previous);
 return stored;
}
function remove(id){
 discard(read(id));
 try{wx.removeStorageSync(key(id));wx.removeStorageSync(seenKey(id));wx.removeStorageSync(seenKey(id,'phone'))}catch{}
}
module.exports={read,seen,markSeen,save,remove};
