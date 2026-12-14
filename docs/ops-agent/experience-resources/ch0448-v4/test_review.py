import unittest
from review import inspect, LIMIT


def diff(body):
    return ('diff --git a/demo.py b/demo.py\n--- a/demo.py\n+++ b/demo.py\n'
            '@@ -1,1 +1,4 @@\n-old\n' + body).encode()


class ReviewTests(unittest.TestCase):
    def test_findings_and_no_echo(self):
        r = inspect(diff('+x = 1  \n+breakpoint()\n+<<<<<<< example\n+print("private-demo")\n'))
        self.assertEqual(r['added_lines'], 4)
        self.assertEqual([x['rule'] for x in r['findings']],
                         ['trailing-whitespace', 'debug-call-candidate', 'conflict-marker'])
        self.assertEqual([x['line'] for x in r['findings']], [1, 2, 3])
        self.assertNotIn('private-demo', str(r))
        self.assertNotIn('demo.py', str(r))

    def test_clean(self):
        self.assertEqual(inspect(diff('+x = 1\n'))['findings'], [])

    def test_deleted_debug_ignored(self):
        self.assertEqual(inspect(diff('-breakpoint()\n+x = 1\n'))['findings'], [])

    def test_empty(self):
        self.assertEqual(inspect(b'')['files'], 0)

    def test_oversize(self):
        with self.assertRaises(ValueError):
            inspect(b'x' * (LIMIT + 1))

    def test_non_diff(self):
        with self.assertRaises(ValueError):
            inspect(b'not a diff')

    def test_invalid_utf8(self):
        with self.assertRaises(UnicodeError):
            inspect(b'\xff')


if __name__ == '__main__':
    unittest.main()
