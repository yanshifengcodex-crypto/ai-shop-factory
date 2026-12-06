// CI ONLY: deterministic fixture, never used as production Worker main.
import worker from './worker.mjs';
const kit={title:'会议行动工具包（CI合成）',summary:'合成测试数据，不是实际模型生成内容',sections:['准备','议程','纪要','跟进'].map(h=>({heading:h,body:'先确定该阶段的明确目标和责任范围，登记需要核对的具体事项，并在完成之后安排复盘。'})),rows:['准备','议程','纪要','跟进'].map(h=>[h,'完成'+h+'并记录结果','待完成','']),limitations:'仅供集成测试'};
const AI={run:async()=>({response:JSON.stringify(kit),usage:{prompt_tokens:100,completion_tokens:200}})};
export default {fetch:(req,env,ctx)=>worker.fetch(req,{...env,AI},ctx),scheduled:(event,env,ctx)=>worker.scheduled(event,{...env,AI},ctx)};
