import tempfile, subprocess, pathlib, json
from review_diff import analyze
with tempfile.TemporaryDirectory() as tmp:
    def git(*args):
        return subprocess.check_output(['git','-C',tmp,*args],stderr=subprocess.DEVNULL)
    git('init','-q'); git('config','user.email','demo@example.invalid'); git('config','user.name','Demo')
    p=pathlib.Path(tmp)/'app.py'; p.write_text('def total(a, b):\n    return a + b\n'); git('add','app.py'); git('commit','-qm','baseline')
    p.write_text('def total(a, b):\n    return a - b\n'); git('add','app.py')
    before=git('diff','--cached','--no-ext-diff','--no-textconv'); status=git('status','--porcelain'); result=analyze(before)
    assert result['files']==1 and result['additions']==1 and result['deletions']==1
    assert git('diff','--cached','--no-ext-diff','--no-textconv')==before and git('status','--porcelain')==status
    print(json.dumps({'real_git_fixture':result,'staged_diff_and_status_unchanged':True,'diff_bytes':len(before)},indent=2))
