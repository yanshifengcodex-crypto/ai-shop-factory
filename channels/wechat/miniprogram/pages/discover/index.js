const {createListPage}=require('../../lib/list-page');

const page=createListPage(['research'],'research');
page.data.shortcuts=[
 {kind:'handbook',title:'副业库'},
 {kind:'benefits',title:'免费领'},
 {kind:'learn',title:'学点啥'},
 {kind:'materials',title:'资料库'}
];
page.showResearch=function(){
 wx.pageScrollTo({selector:'#research',duration:220})
};
page.openLibrary=function(e){
 getApp().globalData.requestedLibrary=e.currentTarget.dataset.kind;
 wx.switchTab({url:'/pages/library/index'})
};
Page(page);
