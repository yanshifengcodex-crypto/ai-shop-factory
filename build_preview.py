"""Build a review-only sample artifact from a clean in-memory project, no live records."""
from pathlib import Path
import shutil,tempfile
import app
out=Path('preview-artifact');out.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as d:
    app.DB=Path(d)/'sample.db'
    p=app.create_pilot()
    assert not p['approved']
    (out/'free-preview.zip').write_bytes(app.export(p,True))
    shutil.copyfile(app.ROOT/'static/defect_tracker.html',out/'defect_tracker.html')
(out/'README.txt').write_text('V0.8 内部体验样品，尚未人工审核，不得视为正式上架商品。打开 defect_tracker.html 本地体验；无预置订单或真实房屋数据。free-preview.zip 含首节指南。该样品不依赖 API 或公网服务。',encoding='utf-8')
