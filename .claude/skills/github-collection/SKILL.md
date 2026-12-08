---
name: github-collection
description: Find public GitHub repositories about side projects, free infrastructure, and self-hosted file sharing for the SideDo review queue.
---

In the SideDo chat service, use the scoped `mcp__sidedo__collect_github` tool. The command below is for an operator running Claude Code locally.

From the repository root, run `python3 -m ops_agent.run --source github --output research-agent-output/candidates.json`. The collector uses GitHub repository search and accepts a read-only `GH_TOKEN` when available. Review canonical repository URLs, actual maintenance, upstream terms, and per-file licensing. Repository visibility and popularity are discovery signals. Describe exceptions in the review record. Sync uses the existing research identity and writes link-only leads.
