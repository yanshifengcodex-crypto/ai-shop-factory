import unittest,base64,json
from ops_agent.github_depth import collect_depth,list_items
class DepthTests(unittest.TestCase):
    def test_readme_chapters_nodes_and_pinned_revision(self):
        rev="a"*40;repo="example/knowledge"
        def doc(path,text):return {"path":path,"encoding":"base64","content":base64.b64encode(text.encode()).decode()}
        def request(url,params,*args):
            if url.endswith("/readme"):return doc("README.md","# Knowledge\n## Contents\n- [Nav](#x)\n## Ideas\n- **Business idea**: example\n- [Chapter](chapters/ch1.md)\n- [Source](https://example.org/docs)")
            if "/commits/" in url:return {"sha":rev}
            if "/git/trees/" in url:return {"truncated":False,"tree":[{"type":"blob","path":"chapters/ch1.md"},{"type":"blob","path":"chapters/ch2.md"},{"type":"blob","path":"chapters/README.md"}]}
            if "/contents/" in url:return doc("package.json",json.dumps({"n8n":{"nodes":["dist/nodes/Example/Example.node.js","dist/nodes/Example/ExampleTrigger.node.js"]}}))
            return {"private":False,"archived":False,"full_name":repo,"default_branch":"main"}
        row=collect_depth({"repo":repo,"depth_profile":{"chapter_dirs":["chapters"],"node_manifests":["package.json"]}},request=request)
        self.assertEqual(row["count"],6)
        self.assertEqual(sum(x["kind"]=="chapter" for x in row["items"]),2)
        self.assertEqual(row["deep_read_count"],0)
        self.assertFalse(row["published"])
    def test_navigation_and_code_are_not_candidates(self):
        self.assertEqual(list_items("# x\n## Contents\n- [fake](https://example.org/fake)\n## Real\n```\n- [code](https://example.org/code)\n```","example/repo","README.md","b"*40),[])

    def test_nested_contents_and_html_tables(self):
        from ops_agent.github_depth import html_items
        rows=list_items("# Table of Contents\n- [Nav](#abc)\n## Real\n- [Resource](https://example.org/docs)","example/repo","README.md","b"*40)
        self.assertEqual(len(rows),1)
        rows=list_items("# Repo\n## Contents\n### Real entries\n- **[Resource](https://example.org/docs)**","example/repo","README.md","b"*40)
        self.assertEqual(len(rows),1)
        rows=html_items('<nav>fake</nav><main><section id="x"><h2>Useful</h2><table><tr><th>Header</th></tr><tr><td><a>One</a></td><td>Detail</td></tr></table><h4>Two</h4></section></main>',"example/repo","projects.html")
        self.assertEqual([x["title"] for x in rows],["One","Two"])
