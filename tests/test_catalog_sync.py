import unittest
from pathlib import Path
from unittest.mock import patch
from ops_agent.catalog_sync import valid,run

class CatalogSyncTests(unittest.TestCase):
    def test_fixed_request_scope_and_age(self):
        now=1797037200
        d={"schema_version":2,"target":"catalogs","requested_at":now,"slot":now//36000}
        self.assertTrue(valid(d,now))
        self.assertFalse(valid({**d,"url":"https://example.com"},now))
        self.assertFalse(valid({**d,"target":"radar"},now))
        self.assertFalse(valid(d,now+43201))
        self.assertFalse(valid({**d,"slot":d["slot"]+1},now))
    def test_no_request_is_read_only(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            with patch("ops_agent.catalog_sync.probe",return_value={"state":"deployment-verified","revision":2}) as probe:
                result=run(Path(tmp)/"missing.json","")
                self.assertEqual(result["state"],"no-request")
                self.assertEqual(result["preflight"]["state"],"deployment-verified")
                probe.assert_called_once()
