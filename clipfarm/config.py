"""Config: which sources we may clip, and which brand/accounts each clip goes to."""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

# The only bases on which the pipeline will touch someone's footage.
#   own               - footage you (or a player you pay) recorded
#   clipping_program  - streamer/agency runs a clipping campaign you have joined
#   written_permission- you hold an email/contract from the rights holder
ALLOWED_LICENSES = {"own", "clipping_program", "written_permission"}


class LicenseError(RuntimeError):
    pass


@dataclass
class Source:
    name: str
    channel_id: str = ""          # YouTube channel id (UC...) for the watcher
    license: str = "none"
    license_ref: str = ""         # campaign URL / email / contract id proving it
    brand: str = ""               # which brand gets this source's clips
    credit: str = ""              # on-screen credit, e.g. "@streamer"
    campaign: str = ""            # clipping campaign that pays for this source's clips

    def require_license(self) -> None:
        if self.license not in ALLOWED_LICENSES:
            raise LicenseError(
                f"source '{self.name}' has license='{self.license}'. "
                f"Refusing to ingest: set one of {sorted(ALLOWED_LICENSES)} and a license_ref."
            )
        if self.license != "own" and not self.license_ref:
            raise LicenseError(f"source '{self.name}' needs license_ref (proof of permission).")


@dataclass
class Brand:
    name: str
    angle: str = ""                               # editorial angle, used in AI titling
    accounts: dict[str, str] = field(default_factory=dict)  # platform -> handle
    daily_cap: int = 4                            # posts per platform per day


@dataclass
class Campaign:
    """A pay-per-view clipping campaign (Content Rewards, Vyro, a streamer's Discord...)."""
    name: str
    url: str = ""                                 # campaign page; doubles as proof of permission
    rate_per_1k: float = 1.0                      # $ per 1,000 verified views
    max_per_clip: float = 0.0                     # payout cap per video (0 = none)
    min_payout: float = 0.0                       # a clip earns nothing until it clears this
    fee: float = 0.10                             # marketplace's cut of your payout
    platforms: list[str] = field(default_factory=list)      # where the campaign counts views
    required_tags: list[str] = field(default_factory=list)  # hashtags/mentions the brief demands

    def payout(self, views: int) -> float:
        """Net $ you receive for one clip with this many verified views."""
        gross = views / 1000 * self.rate_per_1k
        if self.max_per_clip:
            gross = min(gross, self.max_per_clip)
        if gross < self.min_payout:
            return 0.0
        return round(gross * (1 - self.fee), 2)


@dataclass
class Config:
    sources: dict[str, Source]
    brands: dict[str, Brand]
    campaigns: dict[str, Campaign] = field(default_factory=dict)

    @classmethod
    def load(cls, path: str | Path) -> "Config":
        raw = json.loads(Path(path).read_text())
        sources = {s["name"]: Source(**s) for s in raw.get("sources", [])}
        brands = {b["name"]: Brand(**b) for b in raw.get("brands", [])}
        campaigns = {c["name"]: Campaign(**c) for c in raw.get("campaigns", [])}
        for s in sources.values():
            if s.brand and s.brand not in brands:
                raise ValueError(f"source '{s.name}' points at unknown brand '{s.brand}'")
            if s.campaign:
                if s.campaign not in campaigns:
                    raise ValueError(f"source '{s.name}' points at unknown campaign '{s.campaign}'")
                s.license = "clipping_program"
                s.license_ref = s.license_ref or campaigns[s.campaign].url
        return cls(sources, brands, campaigns)
