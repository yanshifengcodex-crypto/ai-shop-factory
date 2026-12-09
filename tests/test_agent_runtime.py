import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from ops_agent.agent_runtime import run_agent, draft_payload, get_evidence

ID="a"*32
SOURCE="https://github.com/example/project/blob/"+"b"*40+"/README.md#L3"
ROW={"id":ID,"repo":"example/project","title":"文件整理","topic":"副业工具","section":"Tools","source":SOURCE,"referral_hints":["query:ref"]}
INDEX={"published":False,"sources":[{"repo":"example/project","state":"completed","items":[ROW]}]}
DRAFT={"category":"guide","title":"客户文件整理试做指南","summary":"这个公开索引提供工具线索，尚未证明真实需求或可商用条件。适合尝试重复交付的个人服务者。","action":"准备三组虚构文件，检查命名、分类、打开与版本回退；预计一小时且额外预算零元，记录耗时和错误数量。通过后征得目标用户同意再展示样例，无重复需求就停止投入。","risk":"尚未验证实际运行、商业许可及地区条件；核对官方费用、授权和隐私要求，不承诺收益。"}
class AgentRuntimeTests(unittest.TestCase):
    def test_model_selects_skills_and_draft_with_evidence(self):
        order=iter([{"action":"github-collection"},{"action":"read-evidence","id":ID},{"action":"growth-draft","id":ID},{"action":"submit-editorial","id":ID,"draft":DRAFT}])
        seen=[]
        def model(messages):
            seen.append(messages[-1]["content"])
            return next(order)
        with tempfile.TemporaryDirectory() as d,patch.dict("os.environ",{"SHOP_SYNC_ORIGIN":"","SHOP_RESEARCH_TOKEN":""}):
            result=run_agent(model,d,collect=lambda:INDEX,inspect=lambda row:{"source":row["source"],"excerpt":"real fixture evidence"},sync=True)
            self.assertEqual(result["state"],"draft-created")
            self.assertEqual(result["model_calls"],4)
            self.assertEqual(result["sync"],"blocked-missing-config")
            self.assertIn("real fixture evidence",seen[2])
            draft=json.loads((Path(d)/"editorial-draft.json").read_text())
            self.assertEqual(draft["source"],SOURCE.split("#")[0])
            self.assertEqual(draft["source_line"],3)
            self.assertIsNone(draft["verified_revenue"])
            self.assertFalse(draft["published"])
    def test_model_can_finish_or_fail_without_forcing_a_draft(self):
        for model,state in [(None,"model-unconfigured"),(lambda _:{"action":"finish"},"no-draft"),(lambda _:{"action":"submit-editorial","id":ID,"draft":DRAFT},"failed"),(lambda _:{"action":"shell","command":"anything"},"failed")]:
            with tempfile.TemporaryDirectory() as d:
                result=run_agent(model,d)
                self.assertEqual(result["state"],state)
                self.assertEqual(result["drafts"],0)
                self.assertFalse((Path(d)/"editorial-draft.json").exists())
    def test_unapproved_x_does_not_call_api(self):
        decisions=iter([{"action":"x-free-offers"},{"action":"finish"}])
        def never(*args): raise AssertionError("unexpected network")
        with tempfile.TemporaryDirectory() as d,patch.dict("os.environ",{"SIDEDO_ENABLE_X":"0","X_BEARER_TOKEN":"fixture"}):
            r=run_agent(lambda _:next(decisions),d,x_collect=never)
            self.assertEqual(r["state"],"no-draft")
    def test_quality_gate_and_pinned_read(self):
        with self.assertRaises(ValueError): draft_payload(ROW,{**DRAFT,"summary":"保证赚钱"*20},"2026-12-09")
        import base64
        def request(url,params,token,headers):
            self.assertEqual(url,"https://api.github.com/repos/example/project/readme")
            self.assertEqual(params["ref"],"b"*40)
            return {"encoding":"base64","path":"README.md","content":base64.b64encode(b"one\ntwo\nthree\nfour").decode()}
        self.assertIn("three",get_evidence(ROW,request)["excerpt"])
        with self.assertRaises(ValueError): get_evidence({**ROW,"source":"https://example.org/other"},request)
