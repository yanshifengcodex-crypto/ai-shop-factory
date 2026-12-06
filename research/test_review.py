import unittest
from datetime import date
from review import review

class ReviewTest(unittest.TestCase):
    def row(self, kind, path='/x', observed='2026-12-06'):
        return {'kind':kind,'url':'https://example.org'+path,'observed':observed}
    def run_review(self, rows, distinct=True):
        return review({'id':'fixture','title':'fixture','distinct_deliverable':distinct,'next_action':'test','evidence':rows},date(2026,12,6))
    def test_no_problem(self):
        self.assertEqual(self.run_review([self.row('paid_offer')])['stage'],'research-problem')
    def test_no_offer(self):
        self.assertEqual(self.run_review([self.row('problem')])['stage'],'research-commercial-alternatives')
    def test_qualified(self):
        r=self.run_review([self.row('problem'),self.row('service_offer','/y')]);self.assertEqual(r['stage'],'candidate-for-free-validation');self.assertFalse(r['own_revenue_verified'])
    def test_duplicate(self):
        r=self.run_review([self.row('problem'),self.row('problem','/x?ref=1')]);self.assertEqual(r['evidence']['problem'],1)
    def test_stale(self):
        self.assertEqual(self.run_review([self.row('problem',observed='2025-01-01')])['evidence']['problem'],0)
    def test_future(self):
        with self.assertRaises(ValueError):self.run_review([self.row('problem',observed='2026-12-07')])
    def test_differentiation(self):
        self.assertEqual(self.run_review([self.row('problem'),self.row('paid_offer','/y')],False)['stage'],'differentiate')
