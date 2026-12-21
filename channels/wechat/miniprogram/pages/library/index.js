const {createListPage}=require('../../lib/list-page');
const page=createListPage(['handbook','benefits','learn','materials'],'handbook');

page.data.intros={
 handbook:{title:'副业库',description:'看真实案例，找适合自己的做法。'},
 benefits:{title:'免费领',description:'先看使用条件，再选你用得上的免费资源。'},
 learn:{title:'学点啥',description:'照着教程做，完成一个小成果。'},
 materials:{title:'资料库',description:'找清单、表格和可以直接上手的模板。'}
};

Page(page);
