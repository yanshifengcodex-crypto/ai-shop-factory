import datetime as dt
import tempfile
import unittest
from pathlib import Path
from collect_pdf import allowed, validate_pdf, collect, SOURCES

DAY=dt.date(2026,12,6)
DATA=b"%PDF-1.4\n"+b"0"*1500+b"\n%%EOF"

class CollectionTests(unittest.TestCase):
    def test_origin_boundary(self):
        hosts=SOURCES[0]["hosts"]
        self.assertTrue(allowed(SOURCES[0]["download"],hosts))
        self.assertFalse(allowed("http://pressbooks.bccampus.ca/mycopy/",hosts))
        self.assertFalse(allowed("https://pressbooks.bccampus.ca.example.org/",hosts))
        self.assertFalse(allowed("https://user:pass@pressbooks.bccampus.ca/",hosts))
    def test_invalid_file(self):
        for data in (b"html",b"%PDF-"+b"0"*1500,b"x"*1500+b"%%EOF"):
            with self.assertRaises(ValueError):validate_pdf(data)
    def test_success_is_quarantined(self):
        with tempfile.TemporaryDirectory() as tmp:
            r=collect(DAY,tmp,fetch=lambda s:DATA,check=lambda p:42)
            item=r["materials"][0]
            self.assertEqual(item["state"],"downloaded-review-required")
            self.assertEqual(item["pages"],42)
            self.assertFalse(item["commercial_clearance"])
            self.assertEqual((Path(tmp)/item["file"]).read_bytes(),DATA)
            self.assertIsNone(item["verified_revenue"])
    def test_failed_parse_does_not_leave_file(self):
        def fail(p):raise ValueError("parser rejected")
        with tempfile.TemporaryDirectory() as tmp:
            r=collect(DAY,tmp,fetch=lambda s:DATA,check=fail)
            self.assertEqual(r["materials"][0]["state"],"download-blocked")
            self.assertFalse(list(Path(tmp).glob("*.pdf")))

if __name__=="__main__":unittest.main()
