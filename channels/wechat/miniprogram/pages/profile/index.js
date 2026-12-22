const {createListPage}=require('../../lib/list-page');
const A=require('../../lib/account');
const C=require('../../lib/content');

const p=createListPage(['saved'],'saved');
const {onShow,onUnload}=p;
p.data={
 ...p.data,
 enabled:false,
 account:null,
 consent:false,
 accountBusy:false,
 accountNotice:'',
 accountReadError:false,
 accountReadNotice:'',
 accountChecking:true,
 accountExpanded:false,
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
 return this.refreshAccount();
};
p.onUnload=function(){
 onUnload.call(this);
 this._accountRead=undefined;
};
p.consentChange=function(e){
 this.setData({consent:e.detail.value.includes('agree')});
};

p.refreshAccount=async function(){
 const request={};
 this._accountRead=request;
 this.setData({accountReadError:false,accountReadNotice:'',accountChecking:true});
 try{
  const status=await A.api('status');
  if(this._accountRead!==request)return;
  this.setData({enabled:status.enabled===true});
  if(!status.enabled||!A.signed()){
   if(!status.enabled)A.clear();
   this.setData({account:null,savedView:'local',cloudSaved:[],cloudUnavailable:[]});
   return
  }
  const [me,benefits]=await Promise.all([A.api('me',null,true),A.api('benefit-personal',null,true)]);
  if(this._accountRead!==request)return;
  const saved=new Set(benefits.saved||[]);
  this.setData({account:me.user,cloudSaved:C.normalize('benefits',(benefits.active||[]).filter(x=>saved.has(x.id))).map(({raw,...x})=>x),cloudUnavailable:(benefits.unavailable||[]).filter(x=>saved.has(x.id))})
 }catch(error){
  if(this._accountRead!==request)return;
  if(!A.signed())this.setData({account:null,savedView:'local',cloudSaved:[],cloudUnavailable:[]});
  this.setData({accountReadError:true,accountReadNotice:error.message})
 }finally{
  if(this._accountRead===request)this.setData({accountChecking:false})
 }
};

p.signIn=async function(){
 if(this.data.accountBusy||this.data.account||!this.data.enabled||!this.data.consent)return;
 this._accountRead=undefined;
 this.setData({accountBusy:true,accountChecking:false,accountNotice:''});
 try{
  const {user}=await A.authenticate(this.data.consent);
  this.setData({account:user,accountExpanded:false,accountNotice:'已使用微信登录。'});
  await this.refreshAccount();
 }catch(error){
  this.setData({accountNotice:error.message});
 }finally{
  this.setData({accountBusy:false});
 }
};

p.clearAccount=function(){
 this.setData({account:null,accountExpanded:false,savedView:'local',cloudSaved:[],cloudUnavailable:[],consent:false});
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
  await A.deleteAccount(confirm);
  this.clearAccount();
  this.setData({accountNotice:'外快账号已注销，本机收藏仍可使用。'});
 }catch(error){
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
