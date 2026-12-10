import base64
import unittest
from ops_agent.github_index import clean_url, extract, collect, compare, snapshot

REV="a"*40
REPO="example/curated-list"
SOURCE={"repo":REPO,"topic":"副业","priority":1,"sections":["Cases"]}
DOC="""# Directory
## Navigation
- [Ignore](https://example.org/nav)
## Cases
- [Project](https://example.org/project?utm_source=x) - author reports income
| [Other](https://example.org/other) | 100 stars |
- [Duplicate](https://example.org/project)
- [Sensitive](https://example.org/?token=abc)
<!-- [Hidden](https://example.org/hidden) -->
```md
[Code](https://example.org/code)
```
## Tools
- [Unrelated](https://example.org/tool)
"""

class GitHubIndexTests(unittest.TestCase):
    def test_sections_urls_and_evidence(self):
        rows=extract(DOC,REPO,"README.md",REV,"副业",["Cases"])
        self.assertEqual([x["title"] for x in rows],["Project","Other"])
        self.assertEqual(rows[0]["url"],"https://example.org/project")
        self.assertTrue(rows[0]["source"].endswith("#L5"))
        self.assertIn(REV,rows[0]["source"])
        self.assertIn("author reports income",rows[0]["context"])
        self.assertFalse(rows[0]["claims_verified"])
        self.assertIsNone(clean_url("https://user:pass@example.org/"))
        self.assertEqual(clean_url("https://news.ycombinator.com/item?id=123"),"https://news.ycombinator.com/item?id=123")
    def test_pinned_revision_and_unavailable_no_removal(self):
        calls=[]
        def request(url,params,token,headers):
            calls.append((url,params))
            if url.endswith("/readme"):
                return {"path":"README.md","encoding":"base64","content":base64.b64encode(DOC.encode()).decode()}
            if "/commits/" in url: return {"sha":REV}
            return {"private":False,"archived":False,"full_name":REPO,"default_branch":"main","license":{"spdx_id":"MIT"}}
        row=collect(SOURCE,request=request)
        self.assertEqual(row["count"],2)
        self.assertEqual(calls[-1][1],{"ref":REV})
        old={"sources":[row]}
        self.assertEqual(compare(old,old)[0]["state"],"unchanged")
        def offline(*args): raise OSError("offline")
        new=snapshot({"schema_version":1,"sources":[SOURCE]},request=offline)
        self.assertEqual(compare(old,new)[0]["state"],"unavailable-no-removal")
    def test_registry_rejects_invalid_and_limits(self):
        with self.assertRaises(ValueError): snapshot({"schema_version":1,"sources":[{**SOURCE,"repo":"../evil"}]})
        self.assertEqual(len(extract(DOC,REPO,"README.md",REV,"副业",["Cases"],1)),1)

    def test_relative_chapters_are_pinned_and_ignore_navigation_and_traversal(self):
        doc = "# Chapters\n- [案例](程序员的副业赚钱宝典/ch0443.md)\n- [Navigation](#chapters)\n- [Escape](../other.md)\n- [Encoded](%2e%2e/other.md)\n- [Archive](payload.zip)\n- [External](http://example.org/a.md)"
        rows = extract(doc,REPO,"README.md",REV,"副业",["Chapters"])
        self.assertEqual(len(rows),1)
        self.assertTrue(rows[0]["url"].startswith("https://github.com/"+REPO+"/blob/"+REV+"/"))
        self.assertTrue(rows[0]["url"].endswith("/ch0443.md"))
        self.assertFalse(rows[0]["claims_verified"])

    def test_default_covers_ten_sources_even_when_unavailable(self):
        cfg={"schema_version":1,"sources":[{**SOURCE,"repo":"example/source"+str(i)} for i in range(10)]}
        calls=[]
        def offline(url,*args):
            calls.append(url)
            raise OSError("synthetic unavailable")
        result=snapshot(cfg,request=offline)
        self.assertEqual(len(calls),10)
        self.assertEqual(len(result["sources"]),10)
        self.assertTrue(all(x["state"]=="unavailable" for x in result["sources"]))
