"""Resolve published Bandcamp links to official player URLs."""
import csv
import io
import json
import re
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

FEED = "https://docs.google.com/spreadsheets/d/e/2PACX-1vSp-K7dEzkbFd8mCRpZt8v153iZ9snuVK-HP_d25ze-8MMWoDb8H-Z02ygoZhPGUjFCOfS6ipR-U10i/pub?gid=545011535&single=true&output=csv"
OUTPUT = Path("assets/bandcamp-players.json")


def release_url(value):
    try:
        url = urllib.parse.urlsplit(value)
        if (url.scheme == "https" and not url.username and not url.password
                and url.port in (None, 443)
                and re.fullmatch(r"[a-z0-9-]+\.bandcamp\.com", url.hostname or "")
                and re.fullmatch(r"/(?:album|track)/[^/]+/?", url.path)):
            return urllib.parse.urlunsplit(("https", url.hostname, url.path, "", ""))
    except ValueError:
        pass
    return ""


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not release_url(newurl):
            raise ValueError("Unexpected Bandcamp redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class PlayerMeta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.player = ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag != "meta" or (a.get("name") or a.get("property")) != "twitter:player":
            return
        src = a.get("content", "")
        u = urllib.parse.urlsplit(src)
        if (u.scheme == "https" and u.hostname == "bandcamp.com" and not u.username
                and u.port in (None, 443)
                and re.match(r"^/EmbeddedPlayer/(?:v=\d+/)?(?:album|track)=\d+(?:/|$)", u.path)):
            self.player = src


def main():
    with urllib.request.urlopen(FEED, timeout=30) as response:
        rows = list(csv.DictReader(io.StringIO(response.read(10_000_000).decode("utf-8-sig"))))
    if rows and "Sample music link" not in rows[0]:
        raise ValueError("Missing sample music link column")
    urls = {release_url(row.get("Sample music link", "").strip()) for row in rows} - {""}
    old = json.loads(OUTPUT.read_text()) if OUTPUT.exists() else {}
    players = {url: old[url] for url in urls if url in old}
    opener = urllib.request.build_opener(SafeRedirect())
    for url in sorted(urls - players.keys()):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "TautitoGigGuide/1.0"})
            with opener.open(request, timeout=25) as response:
                parser = PlayerMeta()
                parser.feed(response.read(5_000_000).decode("utf-8", errors="replace"))
            if parser.player:
                players[url] = parser.player
        except (OSError, ValueError):
            continue
    OUTPUT.write_text(json.dumps(players, indent=2, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
