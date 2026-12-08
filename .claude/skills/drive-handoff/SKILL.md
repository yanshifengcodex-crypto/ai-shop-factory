---
name: drive-handoff
description: Prepare a vetted SideDo file for an authorized Quark or other cloud-drive handoff.
---


Run `python3 -m ops_agent.handoff drive --file PACKAGE.pdf --rights rights.json --output handoff.json`. The rights record supplies `file_rights_checked`, `rights_evidence`, and `approved_sha256`. Open the official authorized drive client or skill and upload privately first. Download the file, compare the SHA-256, and verify the sharing scope, expiry and revocation before recording a share URL. Keep authorization and share passwords out of GitHub artifacts.
