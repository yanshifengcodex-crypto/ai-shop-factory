"""Prevent accidental revival of retired product runtimes and independent schedulers."""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

class RetiredArchitectureTests(unittest.TestCase):
    def test_retired_paths_absent_and_current_paths_present(self):
        for path in ["app.py","factory.py","pilot.py","workflow.py","radar.py","ledger.py","commission.py","selection.py","providers.py","opportunities.py","build_preview.py","review_cli.py","product_files.py","document_export.py","Dockerfile",".env.example","requirements.txt","static/app.js","static/defect_tracker.html","static/index.html","static/style.css","tests/browser_acceptance.py","tests/docker_smoke.sh","tests/test_app.py","tests/test_factory.py","tests/test_http.py","tests/test_opportunities.py","tests/test_product_files.py","tests/test_providers.py","tests/test_radar.py","tests/test_v05.py","tests/test_v09.py","tests/test_workflow.py","ops_agent/agent_runtime.py","tests/test_agent_runtime.py"] + ["pending", "cloudflare/public/awesome.js", "cloudflare/public/awesome.css", ".github/workflows/public-v1-browser.yml", ".github/workflows/sidedo-autonomous-agent.yml"]:
            self.assertFalse((ROOT / path).exists(), path)
        for path in ("cloudflare/worker.mjs", "cloudflare/domestic/Dockerfile", "cloudflare/public/learn.js", "cloudflare/public/learn-lessons-v1.json", "cloudflare/awesome.mjs", "ops_agent/catalog_sync.py", "ops_agent/content_sync.py", "ops_agent/experience_sync.py", "ops_agent/autonomous_release.py"):
            self.assertTrue((ROOT / path).is_file(), path)

    def test_transport_not_independent_autonomous_generation(self):
        for name in ("daily-materials.yml", "drive-first.yml"):
            workflow = (ROOT / ".github/workflows" / name).read_text(encoding="utf-8")
            self.assertNotRegex(workflow, r"(?m)^  (schedule|push):")
        worker = (ROOT / "cloudflare/worker.mjs").read_text(encoding="utf-8")
        self.assertIn("scheduled:scheduledMaintenance", worker)
        scheduled = (ROOT / "cloudflare/scheduled-maintenance.mjs").read_text(encoding="utf-8")
        for name in ("dailyIntel", "runCycle", "produce", "runAI", "scanMarket", "runCold", "prepareOffers"):
            self.assertNotRegex(scheduled, r"\b" + name + r"\(")
        for name in ("pullCollectionRequest", "pullSkillInbox", "pullMaterialInbox", "retryEmailDeletions"):
            self.assertIn(name + "(", scheduled)
        html = (ROOT / "cloudflare/public/insights.html").read_text(encoding="utf-8")
        for retired in ("/awesome.js", "/awesome.css", 'id="awesomeCatalog"'):
            self.assertNotIn(retired, html)
        self.assertIn('id="learnLibrary"', html)

    def test_retired_catalog_writers_absent(self):
        for name, patterns in {"awesome.mjs": ("syncAwesome", "parseAwesomeTar", "fetchArchive"), "handbook.mjs": ("function syncHandbook(", "cdn.jsdelivr.net", "readIndex(")}.items():
            source = (ROOT / "cloudflare" / name).read_text(encoding="utf-8")
            for pattern in patterns:
                self.assertNotIn(pattern, source)
        self.assertIn("syncHandbookArchive", (ROOT / "cloudflare/chatgpt-catalogs.mjs").read_text(encoding="utf-8"))

    def test_worker_delegates_without_moving_private_routes_into_public_module(self):
        worker = (ROOT / "cloudflare/worker.mjs").read_text(encoding="utf-8")
        public = (ROOT / "cloudflare/public-routes.mjs").read_text(encoding="utf-8")
        self.assertIn("publicRoute(req,env,u,path)", worker)
        self.assertIn("operatorGate(req,env,path)", worker)
        self.assertLess(worker.index("publicRoute(req,env,u,path)"), worker.index("operatorGate(req,env,path)"))
        self.assertLess(worker.index("operatorGate(req,env,path)"), worker.index("adminRoute(req,env,u,path)"))
        self.assertNotIn("/api/admin/", public)
        self.assertNotIn("/api/research/", public)
        self.assertNotIn("/api/review/", public)
        self.assertIn("return null;", public)

    def test_research_and_admin_route_boundaries(self):
        worker = (ROOT / "cloudflare/worker.mjs").read_text(encoding="utf-8")
        research = (ROOT / "cloudflare/research-routes.mjs").read_text(encoding="utf-8")
        self.assertLess(worker.index("researchRoute(req,env,path)"), worker.index("operatorGate(req,env,path)"))
        self.assertIn("independentReviewAuth", research)
        self.assertIn("autonomousPublicationOIDC", research)
        self.assertIn("researchAuth", research)
        self.assertNotIn("adminRoute(req", research)
        self.assertIn("projectRoute(req,env,path)", worker)
