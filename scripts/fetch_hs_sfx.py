#!/usr/bin/env python3
"""Fetch Hearthstone Wiki sound effect audio files via MediaWiki API (with HTML fallback)."""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

API_URL = "https://hearthstone.fandom.com/api.php"
WIKI_BASE = "https://hearthstone.fandom.com/wiki/"
DEFAULT_ROOT_CATEGORY = "Category:Audio_files"
ALLOWED_EXTENSIONS = (".ogg", ".mp3", ".wav")
USER_AGENT = "BookingWarsAssetFetcher/1.0 (+https://hearthstone.fandom.com/wiki/Category:Audio_files)"

# Subcategories known to hold voice-over lines or full music tracks rather than SFX.
SKIP_SUBCAT_PREFIXES = (
    "Category:Soundmission",
    "Category:Soundotherminion",
    "Category:Music",
)


class _CategoryHtmlParser(HTMLParser):
    """Minimal stdlib HTML fallback parser for Fandom category File: links and next page."""

    def __init__(self) -> None:
        super().__init__()
        self.file_titles: list[str] = []
        self.next_url: str | None = None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag != "a":
            return
        attr_map = dict(attrs)
        href = attr_map.get("href") or ""
        cls = attr_map.get("class") or ""
        if "category-page__pagination-next" in cls and href:
            self.next_url = urllib.parse.urljoin(WIKI_BASE, href)
        elif "/wiki/File:" in href:
            title_part = href.split("/wiki/", 1)[1].split("?", 1)[0]
            decoded = urllib.parse.unquote(title_part).replace("_", " ")
            if decoded.startswith("File:") and decoded not in self.file_titles:
                self.file_titles.append(decoded)


def http_get(url: str, delay: float, retries: int = 3) -> bytes:
    """Perform a polite GET request with User-Agent, delay, and 429/5xx backoff."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    last_err: Exception | None = None
    for attempt in range(retries):
        if delay > 0:
            time.sleep(delay)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                return resp.read()
        except urllib.error.HTTPError as err:
            last_err = err
            if err.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                backoff = max(delay, 1.0) * (2 ** attempt)
                print(f"[warn] HTTP {err.code} on {url}; retrying in {backoff:.1f}s...", file=sys.stderr)
                time.sleep(backoff)
                continue
            raise
        except urllib.error.URLError as err:
            last_err = err
            if attempt < retries - 1:
                time.sleep(max(delay, 1.0) * (2 ** attempt))
                continue
            raise
    assert last_err is not None
    raise last_err


def api_query(params: dict[str, Any], delay: float) -> dict[str, Any]:
    """Query the Fandom MediaWiki API and return parsed JSON."""
    query_params = {**params, "format": "json"}
    url = f"{API_URL}?{urllib.parse.urlencode(query_params)}"
    raw = http_get(url, delay=delay)
    return json.loads(raw.decode("utf-8"))


def should_skip_subcat(title: str, include_voice_subcats: bool) -> bool:
    if include_voice_subcats:
        return title.startswith("Category:Music")
    return any(title.startswith(prefix) for prefix in SKIP_SUBCAT_PREFIXES)


def discover_categories_and_files_api(
    root_category: str,
    delay: float,
    max_depth: int = 2,
    include_voice_subcats: bool = False,
) -> list[str]:
    """Walk root_category and SFX subcategories via MediaWiki API and collect File: titles."""
    visited_cats: set[str] = set()
    queue: list[tuple[str, int]] = [(root_category, 0)]
    file_titles: list[str] = []
    seen_files: set[str] = set()

    while queue:
        cat_title, depth = queue.pop(0)
        if cat_title in visited_cats:
            continue
        visited_cats.add(cat_title)
        print(f"[api] Scanning {cat_title} (depth={depth})...")

        # 1. Discover subcategories if within depth limit
        if depth < max_depth:
            cmcontinue: str | None = None
            while True:
                params: dict[str, Any] = {
                    "action": "query",
                    "list": "categorymembers",
                    "cmtitle": cat_title,
                    "cmtype": "subcat",
                    "cmlimit": 500,
                }
                if cmcontinue:
                    params["cmcontinue"] = cmcontinue
                data = api_query(params, delay=delay)
                for member in data.get("query", {}).get("categorymembers", []):
                    sub_title = member["title"]
                    if sub_title not in visited_cats and not should_skip_subcat(sub_title, include_voice_subcats):
                        queue.append((sub_title, depth + 1))
                if "continue" in data and "cmcontinue" in data["continue"]:
                    cmcontinue = data["continue"]["cmcontinue"]
                else:
                    break

        # 2. Discover file members (namespace 6)
        cmcontinue = None
        while True:
            params = {
                "action": "query",
                "list": "categorymembers",
                "cmtitle": cat_title,
                "cmnamespace": 6,
                "cmlimit": 500,
            }
            if cmcontinue:
                params["cmcontinue"] = cmcontinue
            data = api_query(params, delay=delay)
            for member in data.get("query", {}).get("categorymembers", []):
                title = member["title"]
                if title not in seen_files:
                    seen_files.add(title)
                    file_titles.append(title)
            if "continue" in data and "cmcontinue" in data["continue"]:
                cmcontinue = data["continue"]["cmcontinue"]
            else:
                break

    return file_titles


def discover_files_html_fallback(root_category: str, delay: float) -> list[str]:
    """Fallback HTML category pagination scraper if MediaWiki API fails."""
    url: str | None = f"{WIKI_BASE}{urllib.parse.quote(root_category.replace(' ', '_'))}"
    titles: list[str] = []
    seen: set[str] = set()

    while url:
        print(f"[html-fallback] Fetching {url}...")
        html_bytes = http_get(url, delay=delay)
        html_text = html_bytes.decode("utf-8", errors="replace")

        try:
            from bs4 import BeautifulSoup  # type: ignore

            soup = BeautifulSoup(html_text, "html.parser")
            for a in soup.select("a[href*='/wiki/File:']"):
                href = a.get("href") or ""
                title_part = href.split("/wiki/", 1)[1].split("?", 1)[0]
                decoded = urllib.parse.unquote(title_part).replace("_", " ")
                if decoded.startswith("File:") and decoded not in seen:
                    seen.add(decoded)
                    titles.append(decoded)
            next_link = soup.select_one("a.category-page__pagination-next")
            url = urllib.parse.urljoin(WIKI_BASE, next_link["href"]) if next_link and next_link.get("href") else None
        except ImportError:
            parser = _CategoryHtmlParser()
            parser.feed(html_text)
            for t in parser.file_titles:
                if t not in seen:
                    seen.add(t)
                    titles.append(t)
            url = parser.next_url

    return titles


def is_sfx_title(title: str) -> bool:
    """Filter out VO_ / 'VO ' dialogue and non-audio files."""
    name = title[5:] if title.startswith("File:") else title
    upper = name.upper()
    if re.match(r"^VO[\s_]", upper) or "_VO_" in upper or " VO " in upper:
        return False
    return name.lower().endswith(ALLOWED_EXTENSIONS)


COMBAT_FILTER_PATTERN = re.compile(r"\b(attack|atk|impact|launch|hit|strike|slash|swipe|swing|blast|bite|punch|shot)\b", re.IGNORECASE)
ATTACK_FILTER_PATTERN = re.compile(r"\b(attack|atk)\b", re.IGNORECASE)


def matches_sfx_filter(title: str, sfx_filter: str | None) -> bool:
    """Apply optional category/keyword filter ('attack', 'combat', or regex)."""
    if not sfx_filter:
        return True
    name = title[5:] if title.startswith("File:") else title
    if sfx_filter == "attack":
        return bool(ATTACK_FILTER_PATTERN.search(name))
    if sfx_filter == "combat":
        return bool(COMBAT_FILTER_PATTERN.search(name))
    return bool(re.search(sfx_filter, name, re.IGNORECASE))


def sanitize_filename(wiki_title: str) -> str:
    """Strip File: prefix and unsafe filesystem characters."""
    name = wiki_title[5:] if wiki_title.startswith("File:") else wiki_title
    name = name.strip().replace(" ", "_")
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", name)
    name = re.sub(r"_+", "_", name).strip("._")
    return name or "audio_file.ogg"


def resolve_imageinfo(titles: list[str], delay: float) -> list[dict[str, Any]]:
    """Batch-resolve direct static.wikia.nocookie.net URLs via MediaWiki imageinfo."""
    resolved: list[dict[str, Any]] = []
    batch_size = 50
    for i in range(0, len(titles), batch_size):
        batch = titles[i : i + batch_size]
        data = api_query(
            {
                "action": "query",
                "titles": "|".join(batch),
                "prop": "imageinfo",
                "iiprop": "url|size|mime",
            },
            delay=delay,
        )
        pages = data.get("query", {}).get("pages", {})
        for page in pages.values():
            title = page.get("title", "")
            info_list = page.get("imageinfo") or []
            if not info_list:
                continue
            info = info_list[0]
            url = info.get("url")
            if not url:
                continue
            resolved.append(
                {
                    "title": title,
                    "url": url,
                    "size": info.get("size"),
                    "mime": info.get("mime"),
                }
            )
    resolved.sort(key=lambda item: item["title"].lower())
    return resolved


def verify_audio_magic(path: Path) -> tuple[bool, str]:
    """Quick header check to confirm downloaded file is non-empty playable audio."""
    if not path.exists():
        return False, "missing"
    size = path.stat().st_size
    if size == 0:
        return False, "empty (0 bytes)"
    with path.open("rb") as fh:
        head = fh.read(16)
    if head.startswith(b"OggS"):
        return True, f"OGG ({size} bytes)"
    if head.startswith(b"RIFF") and b"WAVE" in head[:12]:
        return True, f"WAV ({size} bytes)"
    if head.startswith(b"ID3") or (len(head) >= 2 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0):
        return True, f"MP3 ({size} bytes)"
    return False, f"unrecognized header {head[:8]!r} ({size} bytes)"


def load_manifest(manifest_path: Path) -> dict[str, dict[str, Any]]:
    if manifest_path.exists():
        try:
            data = json.loads(manifest_path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except json.JSONDecodeError:
            pass
    return {}


def main() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    default_dest = repo_root / "public" / "assets" / "audio" / "effect"

    parser = argparse.ArgumentParser(description="Fetch Hearthstone Wiki SFX audio files.")
    parser.add_argument("--dest", type=Path, default=default_dest, help="Destination directory for audio files")
    parser.add_argument("--category", default=DEFAULT_ROOT_CATEGORY, help="Root MediaWiki category")
    parser.add_argument("--delay", type=float, default=0.5, help="Polite delay in seconds between requests")
    parser.add_argument("--limit", type=int, default=0, help="Max files to download (0 = all)")
    parser.add_argument("--dry-run", action="store_true", help="Discover and print counts without downloading")
    parser.add_argument("--max-depth", type=int, default=2, help="Subcategory traversal depth")
    parser.add_argument("--include-voice-subcats", action="store_true", help="Also scan Soundmission/Soundotherminion subcats")
    parser.add_argument("--filter", default=None, help="Filter SFX filenames: 'attack', 'combat', or a custom regex")
    args = parser.parse_args()

    dest_dir: Path = args.dest.resolve()
    print(f"Destination directory: {dest_dir}")

    try:
        raw_titles = discover_categories_and_files_api(
            args.category,
            delay=args.delay,
            max_depth=args.max_depth,
            include_voice_subcats=args.include_voice_subcats,
        )
    except (urllib.error.URLError, urllib.error.HTTPError, json.JSONDecodeError) as exc:
        print(f"[warn] MediaWiki API discovery failed ({exc}); using HTML fallback...", file=sys.stderr)
        raw_titles = discover_files_html_fallback(args.category, delay=args.delay)

    sfx_titles = sorted(
        {t for t in raw_titles if is_sfx_title(t) and matches_sfx_filter(t, args.filter)},
        key=str.lower,
    )
    print(f"Total discovered files: {len(raw_titles)}")
    print(f"Matched sound effect files (excluding VO_ / 'VO ', filter={args.filter!r}): {len(sfx_titles)}")

    if args.dry_run:
        print("Dry run sample (first 10):")
        for t in sfx_titles[:10]:
            print(f"  - {t} -> {sanitize_filename(t)}")
        return 0

    if not sfx_titles:
        print("No sound effect files matched. Exiting.")
        return 1

    dest_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = dest_dir / "_manifest.json"
    manifest = load_manifest(manifest_path)

    target_titles = sfx_titles[: args.limit] if args.limit > 0 else sfx_titles
    print(f"Resolving direct media URLs for {len(target_titles)} file(s)...")
    items = resolve_imageinfo(target_titles, delay=args.delay)
    print(f"Resolved {len(items)} downloadable URL(s).")

    downloaded = 0
    skipped = 0
    failed = 0

    for idx, item in enumerate(items, start=1):
        local_name = sanitize_filename(item["title"])
        out_path = dest_dir / local_name

        if out_path.exists() and out_path.stat().st_size > 0:
            skipped += 1
            manifest[local_name] = {
                "title": item["title"],
                "url": item["url"],
                "size": out_path.stat().st_size,
                "mime": item.get("mime"),
            }
            print(f"[{idx}/{len(items)}] SKIP (exists): {local_name}")
            continue

        try:
            payload = http_get(item["url"], delay=args.delay)
            out_path.write_bytes(payload)
            ok, detail = verify_audio_magic(out_path)
            status = "OK" if ok else "WARN"
            print(f"[{idx}/{len(items)}] {status}: {local_name} ({detail})")
            downloaded += 1
            manifest[local_name] = {
                "title": item["title"],
                "url": item["url"],
                "size": out_path.stat().st_size,
                "mime": item.get("mime"),
            }
            if downloaded % 25 == 0:
                manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
        except Exception as exc:  # noqa: BLE001
            failed += 1
            print(f"[{idx}/{len(items)}] FAIL: {local_name} ({exc})", file=sys.stderr)

    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"\nSummary: downloaded={downloaded}, skipped={skipped}, failed={failed}, manifest={manifest_path}")
    return 0 if failed == 0 else 2


if __name__ == "__main__":
    raise SystemExit(main())
