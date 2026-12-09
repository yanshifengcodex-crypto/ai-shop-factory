---
name: x-free-offers
description: Collect public X posts on side projects, indie development lessons, free domains, servers and cloud storage via official recent search. Use for X acquisition and opportunity research.
---

Choose a topic based on the operator's request: `side-projects` for 副业、独立开发、复盘; `free-resources` for free infrastructure; `all` for both. Run `python3 -m ops_agent.run --source x --x-topic TOPIC --no-sync --output research-agent-output/x-candidates.json`. The command makes at most one search request, with up to ten posts, when both `SIDEDO_ENABLE_X=1` and `X_BEARER_TOKEN` are configured.

Keep source post URLs and external pages separate. For a side-project case, distinguish what the author reports from independently verified demand, revenue, and costs. For a free offer, open the provider's terms and verify expiry, geography, eligibility, renewal and payment-card requirements. Mark claims and free tiers as unverified until reviewed. A referral found in a post is evidence only. Use `/growth-draft` after operator verification to select an outbound link.

For authorization issues, report the sanitized diagnostic and HTTP code from the output. Ask the operator to use the X Developer Console and the repository's Actions secrets. Do not expose Bearer tokens in terminal logs, files or chat.
