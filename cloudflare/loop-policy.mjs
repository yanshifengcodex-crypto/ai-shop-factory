// Advisory decision policy. Uses recorded operational evidence, not generated revenue.
// This module cannot call a model, spend money, publish, or change a third-party account.
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const signed=v=>Number.isSafeInteger(v)?v:null;
function observe(s){
 const g=s?.growth,t=g?.totals,c=g?.campaigns;
 return {campaigns:Array.isArray(c)?c.filter(x=>x.enabled===1||x.enabled===true).length:null,
  registrations:Array.isArray(c)&&c.every(x=>count(x.registrations)!==null)?c.reduce((n,x)=>n+x.registrations,0):null,
  activated:Array.isArray(c)&&c.every(x=>count(x.activated)!==null)?c.reduce((n,x)=>n+x.activated,0):null,
  settled_net:signed(t?.net),settled_count:count(t?.settled_count),pending:count(t?.pending),
  paid_orders:count(s?.commerce?.paid_orders)};
}
export function nextLoopPlan(current,previous=null){
 const now=observe(current),before=previous?.snapshot?observe(previous.snapshot):null;
 const delta={};
 for(const key of Object.keys(now))delta[key]=before&&now[key]!==null&&before[key]!==null?now[key]-before[key]:null;
 const actions=[{strategy:'resources',task:'discover-and-review-sources',state:'recommendation'},
  {strategy:'opportunities',task:'research-new-business-hypothesis',state:'recommendation'}];
 let focus,reason;
 if(now.settled_net===null||now.settled_count===null||now.campaigns===null){
  focus='verify-observations';reason='经营数据缺失，先核对数据源；未知不等于零。';
 }else if(now.settled_count>0&&now.settled_net<0){
  focus='reconcile-costs';reason='账本记录净额为负；核对实际费用，暂停新增支出建议，不自动扩大试验。';
 }else if(now.settled_count>0&&now.settled_net>0){
  focus='verify-and-repeat';reason='账本记录正净额；须核对凭证和归因，再考虑零新增成本复验。';
 }else if((now.pending??0)>0||(now.paid_orders??0)>0){
  focus='reconcile-settlement';reason='存在待结算或已付款订单，不能当作实际到账利润。';
 }else if(now.campaigns===0){
  focus='validate-distribution';reason='没有启用的自有渠道推广链接，先验证交付和授权渠道，不能因没有流量而判定商品无需求。';
 }else if(delta.registrations!==null&&delta.registrations>0){
  focus='validate-conversion';reason='记录的归因注册总数增加，核对测试账号和真实来源后验证领取与付款意愿。';
 }else{
  focus='explore-and-observe';reason='缺少足够商业证据，继续探索新方向并核对真实触达；不把无订单当作失败证明。';
 }
 actions.push({strategy:'shared',task:focus,state:'recommendation'});
 return {policy:'business-loop-v1',previous_day:previous?.day??null,previous_focus:previous?.loopPlan?.focus??null,
  observations:now,delta,focus,reason,actions,execution:'advisory-only',additional_spend_authorized:0,
  note:'累计计数变化可能来自删除、测试或数据修订；不是独立用户、渠道因果或已核验收益。'};
}
