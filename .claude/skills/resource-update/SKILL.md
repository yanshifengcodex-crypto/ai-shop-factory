---
name: resource-update
description: Update SideDo resource research by collecting a current snapshot, comparing it to a prior one, and preparing reviewed changes with source evidence.
---

1. Ask for or locate the operator's previous collection snapshot. Use `/github-collection` or `/x-free-offers` for a new pull of the same sources.
2. Run `python3 -m ops_agent.review update --previous PREVIOUS.json --current CURRENT.json --output updates.json`.
3. Open the official source for changed rules, renewal prices, availability, expiry and licensing. Keep the old and new facts separate. Missing rows from a search result are leads to recheck, including on provider failures.
4. Return proposed additions, corrections and follow-up checks with direct source links. Await operator review before changing published items or their invitation links.
