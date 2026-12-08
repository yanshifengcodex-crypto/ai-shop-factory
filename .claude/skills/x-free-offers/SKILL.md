---
name: x-free-offers
description: Collect public X posts about free domains, servers, and storage through the official recent-search API.
---

In the SideDo chat service, use the scoped `mcp__sidedo__collect_x` tool. The command below is for an operator running Claude Code locally.

Run `python3 -m ops_agent.run --source x --output research-agent-output/x-candidates.json` with `SIDEDO_ENABLE_X=1` and a securely configured `X_BEARER_TOKEN`. It requests at most ten posts per run. Open each source post, trace the offer to the provider, and check expiry, geography, eligibility, renewal cost and payment-card requirements. Keep the original post as evidence. Send reviewed offers to the growth draft skill to choose the outgoing link.
