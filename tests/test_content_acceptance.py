import importlib.util
import json
import tempfile
import unittest
from datetime import datetime, timezone, timedelta
from pathlib import Path
spec=importlib.util.spec_from_file_location('content_acceptance',Path(__file__).resolve().parents[1]/'cloudflare/content_acceptance.py')
mod=importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

class ContentAcceptanceTest(unittest.TestCase):
    def setUp(self):
        self.day='2026-12-10'
        self.now=int(datetime.fromisoformat(self.day+'T12:00:00+08:00').timestamp())
        self.pack={'editorial':{'day':self.day,'state':'review-required','published':False,'editorial':[],'benefits':[],'material':None},'material':{'day':self.day,'state':'review-required','published':False,'sources':[{}],'materials':[{'id':'a','kit':{'title':'A'}}],'collections':[]}}
        self.skill={'enabled':True,'runs':[{'day':self.day,'state':'no-qualified-content','checked':self.now,'editorial':0,'benefits':0,'materials':0,'skipped':0}]}
        self.material={'enabled':True,'runs':[{'day':self.day,'state':'stored-draft','checked':self.now,'sources':1,'materials':1,'awaiting_files':0,'skipped':0}]}
    def check(self,goods):
        return mod.evaluate_day(self.day,self.pack,self.skill,self.material,[],[],goods,self.now)
    def test_real_receipt_and_public_match_required(self):
        self.assertFalse(self.check([])['passed'])
        self.assertFalse(self.check([{'id':'a','title':'wrong'}])['passed'])
        self.assertTrue(self.check([{'id':'a','title':'A'}])['passed'])
        self.material['runs'][0]['skipped']=1
        self.assertFalse(self.check([{'id':'a','title':'A'}])['passed'])
    def test_missing_manifest_or_stale_receipt(self):
        self.material['runs'][0]['checked']=self.now-86400
        self.assertFalse(self.check([{'id':'a','title':'A'}])['passed'])
        del self.pack['editorial']
        self.assertFalse(self.check([{'id':'a','title':'A'}])['passed'])
    def test_archive_errors_preserve_daily_diagnostics_and_fail_strict_acceptance(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            (root/'material-inbox').mkdir()
            material=root/'material-inbox'/(self.day+'.json')
            material.write_text(json.dumps(self.pack['material']),encoding='utf-8')
            packages=mod.load_daily_manifests(self.day,root)
            result=mod.evaluate_day(self.day,packages,self.skill,self.material,[],[],[{'id':'a','title':'A'}],self.now)
            self.assertEqual(result['tracks']['editorial']['state'],'manifest-missing')
            self.assertTrue(result['tracks']['material']['passed'])

            (root/'inbox').mkdir()
            inbox=root/'inbox'/(self.day+'.json')
            for invalid_bytes in (b'{',b'\xff',b'null',b'['*1100+b']'*1100):
                with self.subTest(invalid_prefix=invalid_bytes[:12]):
                    inbox.write_bytes(invalid_bytes)
                    packages=mod.load_daily_manifests(self.day,root)
                    result=mod.evaluate_day(self.day,packages,self.skill,self.material,[],[],[{'id':'a','title':'A'}],self.now)
                    self.assertEqual(result['tracks']['editorial']['state'],'manifest-invalid')
                    self.assertTrue(result['tracks']['material']['passed'])
                    self.assertFalse(mod.release_gate({
                        'public_routes_verified':True,'daily_evaluated_at':'2026-12-10T12:00:00+08:00',
                        'daily_content_acceptance':[{'day':'2026-12-09','passed':True},result],
                        'material_v2':{'diagnostics_deployed':True,'business_state':'passed'},
                    },True))

            inbox.write_text(json.dumps(self.pack['editorial']),encoding='utf-8')
            material.write_text(json.dumps({**self.pack['material'],'sources':{'bad':'mapping'}}),encoding='utf-8')
            packages=mod.load_daily_manifests(self.day,root)
            result=mod.evaluate_day(self.day,packages,self.skill,self.material,[],[],[{'id':'a','title':'A'}],self.now)
            self.assertTrue(result['tracks']['editorial']['passed'])
            self.assertEqual(result['tracks']['material']['state'],'manifest-invalid')
            self.assertFalse(result['passed'])

    def test_separate_strict_release_gate_fails_closed(self):
        first={'day':'2026-12-09','passed':True}
        second={'day':self.day,'passed':True}
        report={
            'public_routes_verified':True,
            'daily_evaluated_at':'2026-12-10T02:00:00+00:00',
            'daily_content_acceptance':[first,second],
            'material_v2':{'diagnostics_deployed':True,'business_state':'passed'},
        }
        self.assertTrue(mod.release_gate(report,True))
        for patch in (
            {'public_routes_verified':False},
            {'daily_evaluated_at':None},
            {'daily_evaluated_at':'2026-12-10T10:00:00'},
            {'daily_content_acceptance':[]},
            {'daily_content_acceptance':[first]},
            {'daily_content_acceptance':[first,first]},
            {'daily_content_acceptance':[first,{'day':self.day,'passed':False}]},
            {'daily_content_acceptance':[first,second,{'day':'2026-12-11','passed':True}]},
            {'daily_content_acceptance':[first,second,None]},
            {'material_v2':None},
            {'material_v2':{'diagnostics_deployed':True,'business_state':'not-ingested'}},
        ):
            with self.subTest(patch=patch):
                self.assertFalse(mod.release_gate({**report,**patch},True))
        coverage=mod.daily_coverage({**report,'daily_content_acceptance':[first,first,{},None]})
        self.assertEqual(coverage['missing_days'],[self.day])
        self.assertEqual(coverage['duplicate_days'],[first['day']])
        self.assertEqual(coverage['invalid_rows'],2)
        early={**report,'daily_evaluated_at':'2026-12-10T01:59:59+00:00','daily_content_acceptance':[first]}
        self.assertTrue(mod.release_gate(early,True))
        self.assertFalse(mod.release_gate({},False))
        self.assertTrue(mod.release_gate({'public_routes_verified':True},False))
        # Explicit historic Skill provenance is required independently from the
        # product route status, with no synthetic or missing-receipt shortcut.
        product={"public_routes_verified":True}
        expected="2026-12-09-monitoring-v1"
        self.assertFalse(mod.release_gate(product,False,expected))
        self.assertFalse(mod.release_gate({**product,"skill_production":{"reviewed_release":{"id":expected},"database_verified":False,"public_verified":True}},False,expected))
        self.assertFalse(mod.release_gate({**product,"skill_production":{"reviewed_release":{"id":"wrong"},"database_verified":True,"public_verified":True}},False,expected))
        self.assertTrue(mod.release_gate({**product,"skill_production":{"reviewed_release":{"id":expected},"database_verified":True,"public_verified":True}},False,expected))

    def test_due_dates(self):
        z=timezone(timedelta(hours=8))
        self.assertEqual(mod.due_days(datetime(2026,12,10,9,tzinfo=z)),['2026-12-09'])
        self.assertEqual(mod.due_days(datetime(2026,12,10,10,tzinfo=z)),['2026-12-09','2026-12-10'])
        self.assertEqual(len(mod.due_days(datetime(2026,12,20,12,tzinfo=z))),7)

    def test_operating_records_require_result_and_full_coverage(self):
        from ops_agent.knowledge_plan import read
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            for folder in ('plans','plan-results','daily'):(root/folder).mkdir()
            plan=read(Path(__file__).resolve().parents[1]/'docs/ops-agent/plans/2026-12-10.json')
            (root/'plans'/ (self.day+'.json')).write_text(json.dumps(plan),encoding='utf-8')
            (root/'daily'/ (self.day+'.md')).write_text('Synthetic evidence fixture; not an actual run.',encoding='utf-8')
            self.assertFalse(mod.evaluate_operating_records(self.day,root)['passed'])
            result={'schema_version':1,'day':self.day,'state':'review-required','published':False,'results':[{'id':t['id'],'state':'blocked','evidence':[],'observed':'Synthetic test only','next_action':'Check actual permissions'} for t in plan['tasks']],'metrics':{'benefit_confirmed_new_users':None,'drive_confirmed_new_users':None,'settled_revenue_fen':None},'verified_receipt_refs':[],'next_plan_inputs':['Synthetic blocked fixture only']}
            out=root/'plan-results'/(self.day+'.json')
            out.write_text(json.dumps(result),encoding='utf-8')
            checked=mod.evaluate_operating_records(self.day,root)
            self.assertTrue(checked['passed']);self.assertFalse(checked['truth_verified'])
            self.assertEqual(checked['task_states']['blocked'],len(plan['tasks']))
            result['results'].pop();out.write_text(json.dumps(result),encoding='utf-8')
            self.assertFalse(mod.evaluate_operating_records(self.day,root)['passed'])
