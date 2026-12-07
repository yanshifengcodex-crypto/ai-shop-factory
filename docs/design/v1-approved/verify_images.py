"""Check that the three user-approved original PNGs are preserved, byte for byte."""
from pathlib import Path
import hashlib
import sys

BASE=Path(__file__).resolve().parent
EXPECTED={
    "01-home.png":"241eb465c6da7a427f9b9b7c239c12b6d65ce939226b123fe37c3212bfc696b3",
    "02-insights.png":"bda227690dae1005def010051abd53a44eaf993773402f78830b9871ca2fdd68",
    "03-workspace.png":"ecff196ef75f8391605f10bdc1aa5b61179422a42bfa6b570b1adf37a550c2f0",
}
failed=False
for name,expected in EXPECTED.items():
    path=BASE/"images"/name
    if not path.is_file():
        print("MISSING",path)
        failed=True
        continue
    data=path.read_bytes()
    ok=data.startswith(b"\x89PNG\r\n\x1a\n") and hashlib.sha256(data).hexdigest()==expected
    print("PASS" if ok else "MISMATCH",name)
    failed|=not ok
sys.exit(int(failed))
