const {createListPage}=require('../../lib/list-page');

const page=createListPage(['research'],'research');
page.data.shortcuts=[
 {kind:'handbook',title:'副业库'},
 {kind:'benefits',title:'免费领'},
 {kind:'learn',title:'学点啥'},
 {kind:'materials',title:'资料库'}
];
page.data.failedCover='';
page.data.featured=null;
const renderList=page.render;
page.render=function(){
 renderList.call(this);
 const firstItems=this.data.rows.slice(0,6);
 this.setData({featured:firstItems.find(item=>item.cover)||firstItems[0]||null})
};
page.onFeatureCoverError=function(e){
 this.setData({failedCover:e.currentTarget.dataset.key})
};
page.showResearch=function(){
 wx.pageScrollTo({selector:'#research',duration:220})
};
page.openLibrary=function(e){
 getApp().globalData.requestedLibrary=e.currentTarget.dataset.kind;
 wx.switchTab({url:'/pages/library/index'})
};
Page(page);
