const {createListPage}=require('../../lib/list-page');
const A=require('../../lib/account');
const Avatar=require('../../lib/profile-avatar');
const C=require('../../lib/content');

const p=createListPage(['saved'],'saved');
const {onShow,onUnload}=p;
p.data={
 ...p.data,
 account:null,
 consent:false,
 accountBusy:false,
 accountNotice:'',
 accountReadError:false,
 accountReadNotice:'',
 accountChecking:false,
 accountExpanded:false,
 avatar:'',
 profileEditing:false,
 profileBusy:false,
 profileAvatar:'',
 profileNickname:'',
 profileNotice:'',
 savedView:'local',
 cloudSaved:[],
 cloudUnavailable:[]
};

p.toggleAccount=function(){
 this.setData({accountExpanded:!this.data.accountExpanded});
};
p.chooseSavedView=function(e){
 const view=e.currentTarget.dataset.view;
 if(view==='local'||view==='cloud'&&this.data.account)this.setData({savedView:view});
};
p.onShow=function(){
 onShow.call(this);
 if(!this.data.profileEditing)return this.refreshAccount();
};
p.onUnload=function(){
 onUnload.call(this);
 this._accountRead=undefined;
};
p.consentChange=function(e){
 this.setData({consent:e.detail.value.includes('agree')});
};

p.refreshAccount=function(){
 return this.readAccount();
};
p.readAccount=async function(signedInUser){
 const request={};
 this._accountRead=request;
 const hasSession=A.signed();
 this.setData({accountReadError:false,accountReadNotice:'',accountChecking:hasSession});
 if(!hasSession){
  if(this.data.account)this.clearAccount();
  return;
 }
 try{
  const user=signedInUser||(await A.api('me',null,true)).user;
  if(this._accountRead!==request)return;
  this.setData({account:user,avatar:this.data.account?.id===user.id?this.data.avatar:Avatar.read(user.id)});
  const benefits=await A.api('benefit-personal',null,true);
  if(this._accountRead!==request)return;
  const saved=new Set(benefits.saved||[]);
  this.setData({cloudSaved:C.normalize('benefits',(benefits.active||[]).filter(x=>saved.has(x.id))).map(({raw,...x})=>x),cloudUnavailable:(benefits.unavailable||[]).filter(x=>saved.has(x.id))});
 }catch(error){
  if(this._accountRead!==request)return;
  if(!A.signed()){
   this.clearAccount();
   this.setData({accountNotice:'微信登录已失效，请重新登录。'});
  }else{
   this.setData({accountReadError:true,accountReadNotice:error.message});
  }
 }finally{
  if(this._accountRead===request)this.setData({accountChecking:false});
 }
};

p.signIn=async function(){
 if(this.data.accountBusy||this.data.accountChecking||this.data.account||!this.data.consent)return;
 this._accountRead=undefined;
 this.setData({accountBusy:true,accountNotice:'',accountReadError:false,accountReadNotice:''});
 let user;
 try{
  ({user}=await A.authenticate(this.data.consent));
  this.setData({accountExpanded:false,accountNotice:'已使用微信登录。'});
 }catch(error){
  this.setData({accountNotice:error.message});
 }finally{
  this.setData({accountBusy:false});
 }
 if(user){
  const read=this.readAccount(user);
  if(user.nickname==='微信用户'&&!Avatar.seen(user.id))this.openProfileEditor();
  return read;
 }
};

p.openProfileEditor=function(){
 const user=this.data.account;
 if(!user)return;
 Avatar.markSeen(user.id);
 this.setData({
  profileEditing:true,profileAvatar:'',profileNotice:'',
  profileNickname:user.nickname==='微信用户'?'':user.nickname||''
 });
};
p.closeProfileEditor=function(){
 if(!this.data.profileBusy)this.setData({profileEditing:false,profileAvatar:'',profileNotice:''});
};
p.chooseAvatar=function(e){
 const path=e.detail?.avatarUrl;
 if(this.data.profileEditing&&!this.data.profileBusy&&typeof path==='string'&&path){
  this.setData({profileAvatar:path,profileNotice:''});
 }
};
p.useDefaultAvatar=function(){this.setData({avatar:''})};
p.saveProfile=async function(e){
 const user=this.data.account;
 if(!user||!this.data.profileEditing||this.data.profileBusy)return;
 const nickname=String(e.detail?.value?.nickname||'').trim();
 const tempAvatar=this.data.profileAvatar;
 if(!nickname&&!tempAvatar){this.closeProfileEditor();return}
 this.setData({profileBusy:true,profileNotice:''});
 try{
  if(nickname&&nickname!==user.nickname){
   const result=await A.api('update-profile',{nickname},true);
   if(this.data.account?.id!==user.id)return;
   this.setData({account:result.user,profileNickname:result.user.nickname});
  }
  if(tempAvatar){
   const avatar=await Avatar.save(user.id,tempAvatar);
   if(this.data.account?.id!==user.id)return;
   this.setData({avatar});
  }
  this.setData({profileEditing:false,profileAvatar:'',accountNotice:'个人资料已更新。'});
 }catch(error){
  if(!A.signed()){
   this.clearAccount();
   this.setData({accountNotice:'微信登录已失效，请重新登录。'});
  }else{
   this.setData({profileNotice:error.message||'个人资料暂未保存，请重试。'});
  }
 }finally{
  this.setData({profileBusy:false});
 }
};

p.clearAccount=function(){
 this.setData({account:null,accountExpanded:false,avatar:'',profileEditing:false,profileAvatar:'',profileNotice:'',savedView:'local',cloudSaved:[],cloudUnavailable:[],consent:false});
};

p.signOut=async function(){
 if(this.data.accountBusy)return;
 this._accountRead=undefined;
 this.setData({accountBusy:true,accountChecking:false});
 try{
  await A.logout();
  this.setData({accountNotice:'已退出微信会话。'});
 }catch{
  this.setData({accountNotice:'本机已退出；服务器会话撤销未确认。'});
 }finally{
  this.clearAccount();
  this.setData({accountBusy:false});
 }
};

p.deleteAccount=async function(){
 if(this.data.accountBusy||!this.data.account||this.data.account.auth_method==='email')return;
 this.setData({accountBusy:true,accountNotice:''});
 try{
  const {confirm}=await new Promise((resolve,reject)=>wx.showModal({
   title:'注销外快账号',
   content:'注销后将失去此账号和跨端收藏，本机收藏会保留。',
   confirmText:'注销账号',
   confirmColor:'#B3261E',
   success:resolve,
   fail:reject
  }));
  if(!confirm)return;
  this._accountRead=undefined;
  this.setData({accountChecking:false});
  const uid=this.data.account.id;
  await A.deleteAccount(confirm);
  Avatar.remove(uid);
  this.clearAccount();
  this.setData({accountNotice:'外快账号已注销，本机收藏仍可使用。'});
 }catch(error){
  if(!A.signed())this.clearAccount();
  this.setData({accountNotice:error.message||'暂时无法注销账号，请重试。'});
 }finally{
  this.setData({accountBusy:false});
 }
};

p.removeCloud=async function(e){
 if(this.data.accountBusy)return;
 const id=e.currentTarget.dataset.id;
 this.setData({accountBusy:true});
 try{
  await A.api('benefit-save',{id,enabled:false},true);
  await this.refreshAccount();
 }catch(error){
  this.setData({accountNotice:error.message});
 }finally{
  this.setData({accountBusy:false});
 }
};

Page(p);
