"""Discover referral signals and choose verified first-party links, never rewrite a third-party code."""
import argparse
import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit
from ops_agent.handoff import growth_draft, https

KEYS={"ref","referral","referralcode","refcode","invite","invitecode","invitation","affiliate","affiliateid","aff","affid","partner","partnerid","coupon","promocode","via"}
PATH_HINT=re.compile(r"/(?:invite|referral|refer|affiliates?|r|ref|i)(?:/|$)",re.I)
TEXT_HINT=re.compile(r"referral|affiliate|invite link|refer a friend|邀请|邀新|返利|佣金|推广链接",re.I)

def signals(url, text=""):
    """Only hints, not proof of a reward program or permission to publish."""
    try:
        u=urlsplit(url)
        if u.scheme!="https" or not u.hostname or u.username or u.password or u.port not in (None,443):
            return []
        keys={re.sub(r"[^a-z0-9]","",k.casefold()) for k,_ in parse_qsl(u.query,max_num_fields=50)}
        hits=["query:"+k for k in sorted(keys & KEYS)]
        if PATH_HINT.search(u.path): hits.append("referral-like-path")
        if TEXT_HINT.search(text): hits.append("referral-like-text")
        return hits
    except (TypeError,ValueError):
        return []

def choose(offer, registry, site, today=None):
    """Route by exact provider and offer IDs; registry must be privately maintained by operator."""
    today=today or date.today()
    if not isinstance(registry,dict) or registry.get("schema_version")!=1 or not isinstance(registry.get("programs"),list) or len(registry["programs"])>500:
        raise ValueError("invalid program registry")
    provider=offer.get("provider_id")
    offer_id=offer.get("offer_id")
    if not isinstance(provider,str) or not provider or not isinstance(offer_id,str) or not offer_id:
        raise ValueError("provider_id and offer_id required")
    official=offer.get("official_claim_url","")
    https(official)
    if signals(official):
        raise ValueError("verify a non-referral official fallback link")
    matches=[x for x in registry["programs"] if x.get("provider_id")==provider and x.get("offer_id")==offer_id]
    if len(matches)>1: raise ValueError("ambiguous referral records")
    record=matches[0] if matches else None
    reason="no-owned-program"
    eligible=False
    if record:
        reason="program-not-verified-or-expired"
        try:
            valid_until=date.fromisoformat(record["valid_until"])
            checked=date.fromisoformat(record["checked_on"])
            terms=https(record["terms_url"])
            eligible=(record.get("state")=="active" and checked<=today<=valid_until
                      and (today-checked).days<=30
                      and record.get("ownership_verified") is True and record.get("terms_verified") is True
                      and record.get("user_terms_verified") is True and record.get("channel_verified") is True
                      and record.get("user_no_worse_than_official") is True
                      and isinstance(record.get("evidence"),str) and bool(record["evidence"].strip())
                      and isinstance(record.get("official_referral_hosts"),list)
                      and bool(record["official_referral_hosts"])
                      and urlsplit(https(record["url"])).hostname in record["official_referral_hosts"])
        except (ValueError,TypeError,KeyError):
            eligible=False
    draft=growth_draft(offer,record if eligible else None,site)
    draft["referral_decision"]={"provider_id":provider,"offer_id":offer_id,"state":"owned-referral-selected" if eligible else "official-fallback","reason":"verified-program" if eligible else reason,"requires_release_review":True}
    draft["next_action"]="review and publish with disclosure" if eligible else "check provider program and obtain SideDo-owned link, or publish official fallback"
    draft["commission_verified"]=None
    return draft

def read(path):
    if path.stat().st_size>2*1024*1024: raise ValueError("JSON exceeds 2 MiB")
    return json.loads(path.read_text(encoding="utf-8"))

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--offer",type=Path,required=True)
    p.add_argument("--registry",type=Path,required=True)
    p.add_argument("--site",required=True)
    p.add_argument("--output",type=Path,required=True)
    a=p.parse_args()
    result=choose(read(a.offer),read(a.registry),a.site)
    a.output.parent.mkdir(parents=True,exist_ok=True)
    a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"state":result["referral_decision"]["state"],"published":False},ensure_ascii=False))

if __name__=="__main__":
    main()
