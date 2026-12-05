#!/usr/bin/env python3
"""Validate the static site before it is published.

Checks that every local asset referenced by ``docs/index.html`` exists, that the
manifest and SVGs parse, and that the client code contains no network or storage
APIs. The last check is what backs the "nothing leaves this page" claim.

Exit code is 0 when everything passes, 1 otherwise.
"""

from __future__ import annotations

import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from urllib.parse import urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
DOCS = os.path.join(ROOT, "docs")
INDEX = os.path.join(DOCS, "index.html")

ASSET_RE = re.compile(r'(?:src|href)="([^"]+)"')
FORBIDDEN = (
    "fetch(",
    "XMLHttpRequest",
    "sendBeacon",
    "WebSocket",
    "EventSource",
    "localStorage",
    "sessionStorage",
    "document.cookie",
    "navigator.sendBeacon",
)

errors: list[str] = []


def fail(message: str) -> None:
    errors.append(message)


def check_assets() -> int:
    with open(INDEX, encoding="utf-8") as handle:
        html = handle.read()

    count = 0
    for ref in ASSET_RE.findall(html):
        if ref.startswith(("http://", "https://", "mailto:", "#", "data:")):
            continue
        if ref in (".", "./", "..", "../") or ref.endswith("/"):
            continue
        target = os.path.normpath(os.path.join(DOCS, urlsplit(ref).path))
        if not target.startswith(DOCS):
            fail(f"asset escapes docs/: {ref}")
        elif not os.path.isfile(target):
            fail(f"missing asset: {ref}")
        else:
            count += 1
    return count


def check_manifest() -> int:
    path = os.path.join(DOCS, "manifest.webmanifest")
    try:
        with open(path, encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, json.JSONDecodeError) as exc:
        fail(f"manifest: {exc}")
        return 0

    for field in ("name", "short_name", "start_url", "display", "icons"):
        if field not in data:
            fail(f"manifest missing field: {field}")

    for icon in data.get("icons", []):
        src = icon.get("src", "")
        target = os.path.normpath(os.path.join(DOCS, src))
        if not os.path.isfile(target):
            fail(f"manifest icon missing: {src}")
    return len(data.get("icons", []))


def check_svgs() -> int:
    count = 0
    assets = os.path.join(DOCS, "assets")
    for name in sorted(os.listdir(assets)):
        if not name.endswith(".svg"):
            continue
        try:
            ET.parse(os.path.join(assets, name))
            count += 1
        except ET.ParseError as exc:
            fail(f"invalid svg {name}: {exc}")
    return count


def check_offline() -> None:
    for name in ("core.js", "app.js"):
        path = os.path.join(DOCS, "assets", name)
        with open(path, encoding="utf-8") as handle:
            script = handle.read()
        for token in FORBIDDEN:
            if token in script:
                fail(f"{name} contains network/storage API: {token}")

    with open(INDEX, encoding="utf-8") as handle:
        html = handle.read()
    core_at = html.find('src="assets/core.js"')
    app_at = html.find('src="assets/app.js"')
    if core_at == -1 or app_at == -1:
        fail("index.html must load both core.js and app.js")
    elif core_at > app_at:
        fail("index.html must load core.js before app.js")


def main() -> int:
    assets = check_assets()
    icons = check_manifest()
    svgs = check_svgs()
    check_offline()

    if errors:
        print("site check FAILED")
        for error in errors:
            print(f"  - {error}")
        return 1

    print(f"site check ok: {assets} local assets, {icons} manifest icons, {svgs} svg files")
    return 0


if __name__ == "__main__":
    sys.exit(main())
