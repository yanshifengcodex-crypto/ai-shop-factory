import unittest
from review_diff import analyze, MAX_BYTES


def diff(path, lines):
    return f'diff --git a/{path} b/{path}\n--- a/{path}\n+++ b/{path}\n@@ -1 +1 @@\n{lines}\n'.encode()


class ReviewTests(unittest.TestCase):
    def test_empty(self):
        self.assertEqual(analyze(b'')['files'], 0)

    def test_code_without_test(self):
        result = analyze(diff('app.py', '-old\n+new'))
        self.assertEqual((result['files'], result['additions'], result['deletions']), (1, 1, 1))
        self.assertEqual(len(result['hints']), 1)

    def test_test_path(self):
        self.assertTrue(analyze(diff('tests/test_app.py', '-old\n+new'))['recognized_test_path'])

    def test_manifest(self):
        self.assertTrue(analyze(diff('package.json', '-old\n+new'))['dependency_manifest'])

    def test_large(self):
        self.assertEqual(len(analyze(diff('app.py', '\n'.join(['+line'] * 201)))['hints']), 2)

    def test_over_limit(self):
        with self.assertRaises(ValueError):
            analyze(b'x' * (MAX_BYTES + 1))

    def test_not_echo_source(self):
        self.assertNotIn('DUMMY_PRIVATE_MARKER', str(analyze(diff('app.py', '+DUMMY_PRIVATE_MARKER'))))


if __name__ == '__main__':
    unittest.main()
