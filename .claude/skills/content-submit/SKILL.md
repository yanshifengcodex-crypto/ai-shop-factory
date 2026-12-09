---
name: content-submit
description: Submit original SideDo practice kits and official-source free-benefit candidates to the private review queue, from any agent runtime. Never publish or use administrative credentials.
---

Work from the SideDo repository root. First use the collection, research, or collection-builder skills as appropriate. Produce a JSON manifest matching the example at [the first batch](../../../docs/collection-learning/2026-12-09-public-experience-content-drafts.json).

- Set schema_version to 1, state to review-required, and published to false.
- A benefit candidate needs a stable lowercase ID, title, provider, category, original summary, conditions, official source and claim URLs, optional expiry (Unix seconds), promoted:false, reviewed:false, missing and evidence arrays. Unknown conditions stay unknown. Do not create invitation links.
- A material draft needs a stable UUID v4 and the existing validateKit format: title, summary, sections, four-column action rows, limitations. Preserve sources and distinguish actual observations from assumptions.
- Run the local preview first:
  `python3 -m ops_agent.submit_drafts --input PATH.json`
- If the operator has authorized submission and the scoped token and HTTPS origin are already configured in environment variables, run:
  `python3 -m ops_agent.submit_drafts --input PATH.json --sync`
- Report each HTTP receipt. HTTP 200 is an unchanged retry, HTTP 201 is a newly submitted draft, HTTP 409 means a changed draft or capacity conflict. Reuse IDs only for unchanged retries. Do not retry changed payloads with a new ID merely to bypass a review conflict.
- A submitted draft is not a published item, a claimed resource, or a commercial result. Only the operator's separate authenticated review/publish process may make content public. Never request or embed the operator password in the agent skill.

Claude Code can load this skill from the current project directory. Other agents can read this same file and invoke the same CLI from a checked-out repository; native installation in Hermes is a separate acceptance step.
