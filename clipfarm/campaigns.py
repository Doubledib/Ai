"""Clipping-campaign bookkeeping: which posted links to submit, and what they should pay.

Marketplaces such as Content Rewards have no public submission API for clippers, so the
submit step itself is manual: `clipfarm submissions` lists the links to paste in.
"""
from __future__ import annotations

from .config import Config

URLS = {
    "youtube": "https://www.youtube.com/shorts/{}",
    "tiktok": "{}", "instagram": "{}", "facebook": "{}",   # these APIs return their own ids/urls
}


def queue_submission(con, clip_id: int, platform: str, campaign: str, remote_id: str) -> None:
    url = URLS.get(platform, "{}").format(remote_id)
    con.execute("INSERT OR IGNORE INTO submissions(clip_id,platform,campaign,url) VALUES(?,?,?,?)",
                (clip_id, platform, campaign, url))   # a video can only be submitted once
    con.commit()


def report(cfg: Config, con) -> list[dict]:
    out = []
    for name, camp in cfg.campaigns.items():
        rows = con.execute("SELECT views,status FROM submissions WHERE campaign=?", (name,)).fetchall()
        counted = [r for r in rows if r["status"] != "to_submit"]
        out.append({
            "campaign": name,
            "links": len(rows),
            "awaiting_submission": len(rows) - len(counted),
            "views": sum(r["views"] for r in counted),
            "est_payout": round(sum(camp.payout(r["views"]) for r in counted), 2),
        })
    return out
