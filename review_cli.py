"""Read-only local review for cron. No API calls, no writes to business records.
Run on a local machine with SHOP_DB pointing to its database.
"""
import argparse,json,sqlite3
from pathlib import Path
import app,workflow
def main():
    parser=argparse.ArgumentParser(description='Read-only business review')
    parser.add_argument('--project',help='Optional project ID')
    args=parser.parse_args()
    path=Path(app.DB).resolve()
    if not path.is_file(): parser.error('database does not exist')
    with sqlite3.connect(path.as_uri()+'?mode=ro',uri=True) as con:
        rows=con.execute('SELECT payload FROM projects WHERE id=?',(args.project,)).fetchall() if args.project else con.execute('SELECT payload FROM projects ORDER BY rowid DESC').fetchall()
    projects=[json.loads(row[0]) for row in rows]
    if args.project and not projects: parser.error('project not found')
    print(json.dumps([workflow.plan(p,app.research(p),app.report(p)) for p in projects],ensure_ascii=False,indent=2))
if __name__=='__main__':main()
