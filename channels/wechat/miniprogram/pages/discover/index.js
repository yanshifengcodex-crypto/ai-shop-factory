const {createListPage}=require('../../lib/list-page');

const page=createListPage(['research'],'research');
page.data.shortcuts=[
 {kind:'handbook',title:'副业库'},
 {kind:'benefits',title:'免费领'},
 {kind:'learn',title:'学点啥'},
 {kind:'materials',title:'资料库'}
];
page.data.failedCovers={};
const reload=page.reload;
page.reload=function(){
 this.setData({failedCovers:{}});
 return reload.call(this);
};
page.hideFailedCover=function(e){
 const key=e.currentTarget.dataset.id;
 if(this.data.failedCovers[key])return;
 this.setData({failedCovers:{...this.data.failedCovers,[key]:true}});
};
page.showResearch=function(){
 wx.pageScrollTo({selector:'#research',duration:220})
};
page.openLibrary=function(e){
 getApp().globalData.requestedLibrary=e.currentTarget.dataset.kind;
 wx.switchTab({url:'/pages/library/index'})
};
Page(page);
