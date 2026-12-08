"""Prepare operator-approved storage handoffs and acquisition drafts."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlencode, urlsplit, urlunsplit

from drive_loop.sync import destination


def https(value):
    parts = urlsplit(value)
    if parts.scheme != "https" or not parts.hostname or "." not in parts.hostname or parts.username or parts.password or parts.port not in (None, 443):
        raise ValueError("Expected an HTTPS link without embedded credentials")
    return value


def drive_handoff(package, rights_record):
    if rights_record.get("file_rights_checked") is not True or not rights_record.get("rights_evidence", "").strip():
        raise ValueError("Document the rights to store and share this file")
    if package.suffix.lower() not in {".pdf", ".zip"} or not 0 < package.stat().st_size <= 40 * 1024 * 1024:
        raise ValueError("Expected a PDF or ZIP of up to 40 MiB")
    checksum = hashlib.sha256()
    with package.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            checksum.update(block)
    digest = checksum.hexdigest()
    if rights_record.get("approved_sha256") != digest:
        raise ValueError("Rights review does not match this file")
    return {
        "state": "needs-authorized-drive-session",
        "file": package.name, "sha256": digest, "bytes": package.stat().st_size,
        "rights_evidence": rights_record["rights_evidence"].strip(),
        "private_first": True, "share_url": None,
        "verification": ["upload via official authorized client", "download and compare SHA-256", "review sharing scope and expiry"],
    }


def growth_draft(offer, referral, site):
    source = https(offer["source"])
    official = https(offer["official_claim_url"])
    campaign = offer["campaign"]
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{2,31}", campaign):
        raise ValueError("Invalid SideDo campaign code")
    if offer.get("reviewed") is not True or not all(offer.get(field, "").strip() for field in ("offer_id", "provider", "title", "conditions")):
        raise ValueError("Offer and free conditions require official review")
    claim = official
    if referral:
        if (referral.get("offer_id") != offer["offer_id"] or referral.get("ownership_verified") is not True
                or referral.get("terms_verified") is not True or not referral.get("evidence", "").strip()):
            raise ValueError("A verified first-party referral is required for this exact offer")
        claim = https(referral["url"])
        approved = set(referral.get("official_referral_hosts", []))
        if urlsplit(claim).hostname not in approved:
            raise ValueError("Referral destination is not a verified provider host")
    landing = urlunsplit(("https", urlsplit(destination(site)).netloc, "/resources", urlencode({"ref": campaign}), ""))
    return {
        "state": "review-required", "published": False, "campaign": campaign,
        "sidedo_landing": landing,
        "source": source,
        "benefit": {
            "title": offer["title"], "provider": offer["provider"], "summary": offer.get("summary", offer["title"]),
            "conditions": offer["conditions"], "category": offer.get("category", "cloud"), "source": source, "claim": claim,
            "promoted": bool(referral), "expires": offer.get("expires"),
        },
        "disclosure": "推广链接，符合条件的领取可能为多鱼带来收益。" if referral else "",
        "metrics": ["出站点击", "多鱼注册", "首次领取", "已核验的供应商结算"],
        "before_release": ["在增长后台创建对应的渠道编号", "复核地区、续费、绑卡和有效期", "人工确认发布"],
    }


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    drive = commands.add_parser("drive")
    drive.add_argument("--file", type=Path, required=True)
    drive.add_argument("--rights", type=Path, required=True)
    growth = commands.add_parser("growth")
    growth.add_argument("--offer", type=Path, required=True)
    growth.add_argument("--referral", type=Path)
    growth.add_argument("--site", required=True)
    for command in (drive, growth):
        command.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    result = (drive_handoff(args.file, read_json(args.rights)) if args.command == "drive"
              else growth_draft(read_json(args.offer), read_json(args.referral) if args.referral else None, args.site))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
