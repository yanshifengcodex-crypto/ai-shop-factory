"""Offline evidence review; no calls, publishing, purchases or customer data."""
import json
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

KINDS = {'problem', 'paid_offer', 'free_alternative', 'service_offer'}

def review(candidate, today=None):
    today = today or date.today()
    evidence = candidate.get('evidence', [])
    seen = set()
    counts = {k: 0 for k in sorted(KINDS)}
    for row in evidence:
        u = urlsplit(row['url'])
        kind = row['kind']
        observed = date.fromisoformat(row['observed'])
        if u.scheme != 'https' or not u.hostname or u.username or u.password or kind not in KINDS or observed > today:
            raise ValueError('Invalid public evidence')
        key = (u.hostname.lower(), u.path.rstrip('/'))
        if key in seen:
            continue
        seen.add(key)
        if (today - observed).days <= 180:
            counts[kind] += 1
    demand = counts['problem']
    offers = counts['paid_offer'] + counts['service_offer']
    if not demand:
        stage = 'research-problem'
    elif not offers:
        stage = 'research-commercial-alternatives'
    elif not candidate.get('distinct_deliverable'):
        stage = 'differentiate'
    else:
        stage = 'candidate-for-free-validation'
    return {'id': candidate['id'], 'title': candidate['title'], 'evidence': counts, 'stage': stage,
            'next_action': candidate['next_action'], 'own_revenue_verified': False,
            'note': 'Public leads only; not verified demand, sales, profit or country-specific market fit.'}

def main():
    data = json.loads(Path(__file__).with_name('leads.json').read_text(encoding='utf-8'))
    print(json.dumps([review(c) for c in data], ensure_ascii=False, indent=2))

if __name__ == '__main__':
    main()
