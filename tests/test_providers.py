import io,json,unittest
from unittest.mock import patch
import providers
class ProviderTests(unittest.TestCase):
    def test_requires_consent(self):
        with self.assertRaises(ValueError):providers.probe({'provider':'model'})
    def test_model_minimal_and_no_secret_return(self):
        with patch.dict('os.environ',{'SHOP_AI_KEY':'example-test-secret','SHOP_AI_BASE':'https://example.com/v1','SHOP_AI_MODEL':'test-model'}):
            def fake(req,timeout):
                self.assertEqual(req.full_url,'https://example.com/v1/chat/completions')
                self.assertEqual(json.loads(req.data)['max_tokens'],8)
                self.assertEqual(timeout,25)
                return io.BytesIO(b'{"choices":[{"message":{"content":"OK"}}]}')
            r=providers.probe({'provider':'model','allow_external':True},opener=fake)
            self.assertTrue(r['ok']);self.assertNotIn('example-test-secret',str(r))
    def test_unconfigured_or_insecure(self):
        with patch.dict('os.environ',{'SHOP_AI_KEY':'secret','SHOP_AI_BASE':'http://example.com/v1','SHOP_AI_MODEL':'test'}):
            self.assertFalse(providers.probe({'provider':'model','allow_external':True})['ok'])
    def test_search_mock(self):
        r=providers.probe({'provider':'search','allow_external':True},search=lambda _: [{'url':'https://example.com'}])
        self.assertTrue(r['ok']);self.assertEqual(r['sources'],1)
