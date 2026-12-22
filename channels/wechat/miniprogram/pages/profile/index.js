const {createListPage}=require('../../lib/list-page'),A=require('../../lib/account'),C=require('../../lib/content');const p=createListPage(['saved'],'saved'),onShow=p.onShow;p.data={...p.data,enabled:false,account:null,consent:false,accountBusy:false,accountNotice:'',accountReadError:false,pairCode:'',pairExpiry:0,cloudSaved:[],cloudUnavailable:[]};p.data.webLoginCode='';
p.data.webLogin=false;
p.data.accountExpanded=false;
p.data.accountChecking=true;
p.data.accountReadNotice='';
p.data.bindingRequired=false;
p.data.savedView='local';
p.toggleAccount=function(){this.setData({accountExpanded:!this.data.accountExpanded})};
p.chooseSavedView=function(e){
 const view=e.currentTarget.dataset.view;
 if(view==='local'||view==='cloud'&&this.data.account)this.setData({savedView:view})
};
p.onShow=function(){onShow.call(this);this.refreshAccount()};p.consentChange=function(e){this.setData({consent:e.detail.value.includes('agree')})};const onUnload=p.onUnload;
p.onUnload=function(){onUnload.call(this);this._accountRead=undefined};
p.refreshAccount=async function(){
 const request={};
 this._accountRead=request;
 this.setData({accountReadError:false,accountReadNotice:'',accountChecking:true});
 try{
  const status=await A.api('status');
  if(this._accountRead!==request)return;
  this.setData({enabled:status.enabled===true,webLogin:status.web_login===true});
  if(!status.enabled||!A.signed()){
   if(!status.enabled)A.clear();
   this.setData({account:null,savedView:'local',cloudSaved:[],cloudUnavailable:[],pairCode:''});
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
p.connect=async function(e){
 if(this.data.accountBusy||!this.data.enabled||!this.data.consent)return;
 const pair=e.currentTarget.dataset.mode==='pair';
 this._accountRead=undefined;
 this.setData({accountBusy:true,accountChecking:false,accountNotice:''});
 try{
  const result=await A.authenticate(this.data.consent,pair);
  if(pair){
   this.setData({bindingRequired:true,pairCode:result.code,pairExpiry:result.expires});
   return
  }
  this.setData({account:result.user,accountExpanded:false,bindingRequired:false,pairCode:'',pairExpiry:0,accountNotice:'已使用微信登录。'});
  await this.refreshAccount()
 }catch(err){
  if(err.state==='binding-required'){
   this.setData({bindingRequired:true,accountNotice:this.data.pairCode
    ? '外快网站尚未确认绑定，请完成绑定后再登录。'
    : '请先生成绑定码，然后到外快网站确认。'})
  }else{
   this.setData({accountNotice:err.message})
  }
 }finally{
  this.setData({accountBusy:false})
 }
};
p.copyPair=function(){if(this.data.pairCode&&this.data.pairExpiry*1000>Date.now())wx.setClipboardData({data:this.data.pairCode});else this.setData({pairCode:'',accountNotice:'绑定码已过期，请重新生成。'})};p.copyConnect=function(){wx.setClipboardData({data:C.ORIGIN+'/wechat-connect'})};p.signOut=async function(){if(this.data.accountBusy)return;this._accountRead=undefined;this.setData({accountBusy:true,accountChecking:false});try{await A.logout();this.setData({accountNotice:'已退出微信会话。'})}catch{this.setData({accountNotice:'本机已退出；服务器会话撤销未确认。'})}finally{this.setData({account:null,savedView:'local',cloudSaved:[],cloudUnavailable:[],accountBusy:false,consent:false,bindingRequired:false,webLoginCode:''})}};p.removeCloud=async function(e){if(this.data.accountBusy)return;const id=e.currentTarget.dataset.id;this.setData({accountBusy:true});try{await A.api('benefit-save',{id,enabled:false},true);await this.refreshAccount()}catch(err){this.setData({accountNotice:err.message})}finally{this.setData({accountBusy:false})}};p.webCodeInput=function(e){this.setData({webLoginCode:e.detail.value.trim().toLowerCase()})};
p.approveWebLogin=async function(){
 if(this.data.accountBusy||!this.data.account||!this.data.webLogin||!A.signed())return;
 const code=this.data.webLoginCode;
 if(!/^[a-f0-9]{12}$/.test(code)){this.setData({accountNotice:'请输入网页上的 12 位登录码。'});return}
 this.setData({accountBusy:true,accountNotice:''});
 try{
  await A.api('web-approve',{code,confirm:true},true);
  this.setData({webLoginCode:'',accountNotice:'已确认。请回到自己打开的网页完成登录。'})
 }catch(e){this.setData({accountNotice:e.message})}
 finally{this.setData({accountBusy:false})}
};
Page(p);
