---
name: x-free-offers
description: Collect public X posts on side projects, indie development lessons, free domains, servers and cloud storage from operator-supplied public URLs or official recent search. Use for X acquisition and opportunity research.
---

Use the zero-API workflow by default. For operator-provided public links, run `python3 -m ops_agent.intake x --post URL --output research-agent-output/x-candidates.json`. Repeat `--post` for additional URLs. To add a title, category or the operator's own notes, provide `--input FILE.json` with a JSON list of objects containing `url` and optional `title`, `topic`, `notes`. Store an original summary only after the cited evidence can be read. A bare URL stays pending for source review.

Merge this file with a GitHub snapshot through `python3 -m ops_agent.intake merge --input GITHUB.json --input X.json --output mixed.json`. Use the merged snapshot with the update or analysis skill.

If the operator explicitly chooses paid official X search, select the topic: `side-projects` for 副业、独立开发、复盘; `free-resources` for free infrastructure; `all` for both. Run `python3 -m ops_agent.run --source x --x-topic TOPIC --no-sync --output research-agent-output/x-candidates.json`. The command makes at most one search request, with up to ten posts, when both `SIDEDO_ENABLE_X=1` and `X_BEARER_TOKEN` are configured.

Keep source post URLs and external pages separate. For a side-project case, distinguish what the author reports from independently verified demand, revenue, and costs. For a free offer, open the provider's terms and verify expiry, geography, eligibility, renewal and payment-card requirements. Mark claims and free tiers as unverified until reviewed. A referral found in a post is evidence only. Use `/growth-draft` after operator verification to select an outbound link.

For authorization issues, report the sanitized diagnostic and HTTP code from the output. Ask the operator to use the X Developer Console and the repository's Actions secrets. Do not expose Bearer tokens in terminal logs, files or chat.

For manual intake, original notes or titles mentioning referral programs now generate referral hints without calling X. Merge retains signals from both manual and API evidence. Use the growth-draft batch queue for the next step. Do not paste private account tokens into notes.
