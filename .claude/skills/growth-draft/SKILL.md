---
name: growth-draft
description: Prepare a SideDo acquisition campaign with audited official or first-party referral links.
---


Run `python3 -m ops_agent.handoff growth --offer offer.json --site https://ai-shop-factory.yanshifengcodex.workers.dev --output draft.json`. Add `--referral referral.json` only when the operator has evidence the invite belongs to SideDo and program terms allow the planned channel. Keep the original source and outgoing claim separate. Create the campaign code in the growth console before using its landing link. Record platform registrations and first claims separately from external link clicks and provider settlement. Give the operator the draft and disclosure for approval.


## Referral-aware research and selection

When GitHub or X contains a referral hint, treat the third-party link as a discovery lead, not a destination to copy. Read the original evidence and the provider's official referral/affiliate program rules. Verify the exact provider and offer, eligibility, reward and settlement conditions, allowed acquisition channels, user benefit and geographic restrictions. Distinguish public affiliate programs from private invitation-only promotions; do not bypass program limits or self-referral rules.

Use a private operator-maintained registry, never commit actual account credentials, invite links or private evidence to the public repository. The example below is an empty schema; fill it locally using authorized provider account evidence, not inferred codes.

```json
{"schema_version":1,"programs":[]}
```

An eligible program record contains provider_id, offer_id, state=active, checked_on, valid_until (ISO dates), url (provider-issued SideDo-owned link), terms_url, evidence (private ownership/authorization record), official_referral_hosts (exact verified host names), and boolean ownership_verified, terms_verified, user_terms_verified, channel_verified, user_no_worse_than_official. All must be true; review at least every 30 days or earlier if terms change. Keep the registry outside version control. For offers, use a stable provider_id and offer_id, plus the existing growth-draft offer fields. Supply a separately verified non-referral official_claim_url.

```sh
python3 -m ops_agent.referrals --offer offer.json --registry /private/path/referral-registry.json --site https://ai-shop-factory.yanshifengcodex.workers.dev --output research-agent-output/growth-review.json
```

The router selects an exact, current, operator-verified first-party link or the official fallback. It never substitutes referral parameters, applies for programs, registers accounts, claims bonuses, or publishes automatically. If a program has not been enrolled, create an operator action to obtain the official link. Do not fabricate approval or earnings. The generated draft requires separate operator approval through the existing promotion-aware benefit save flow; the research-only draft API deliberately rejects promoted=true.

Track impressions (if measured), outgoing click events, externally verified qualifying conversions, pending rewards, reversals, settled rewards and acquisition costs separately. Actual reward terms and provider receipts determine revenue. Preserve attribution to the original article or repository even if a separately obtained SideDo link is used.

Before selecting a single offer, create the cross-source referral review queue from available snapshots. No token or network request is needed:

```sh
python3 -m ops_agent.referrals --snapshot research-agent-output/github-index.json --snapshot research-agent-output/x-candidates.json --output research-agent-output/referral-review.json
```

Use one or more available snapshots, up to ten. This report retains source evidence and referral hints but has no outbound claim URLs and no verified commission. Review each item against the provider's actual program before creating an offer record. Missing hints are not proof that no referral program exists; check official programs for valuable resources even when there is no detected signal.
