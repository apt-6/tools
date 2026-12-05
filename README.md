<div align="center">
  <img src="docs/assets/icon-512.png" alt="Onionvuln-Ai icon" width="120" height="120">
</div>

# Onionvuln-Ai Tools

**Browser-based privacy utilities. No uploads, no accounts, no tracking.**

Open the live site: **https://apt-6.github.io/tools/**

Direct links: **[masklog](https://apt-6.github.io/tools/#masklog)** ·
**[linkclean](https://apt-6.github.io/tools/#linkclean)**

## Tools

| Tool | What it does |
| --- | --- |
| **masklog** | Detects and masks secrets and personal data in pasted logs. |
| **linkclean** | Removes tracking parameters and redacts secrets from URLs. |

Both tools run entirely in the browser using plain JavaScript. The page makes no
network requests, stores nothing, and includes no analytics. `scripts/check_site.py`
enforces that in CI by rejecting `fetch`, `XMLHttpRequest`, `localStorage` and
similar APIs in the client code.

## Icons

The logo, favicons and social card are hand-authored: the vector mark lives in
`docs/assets/logo.svg`, and `scripts/make_icons.py` redraws the same geometry
with Pillow to produce every PNG. No generative model or stock artwork is
involved.

```bash
python3 -m pip install pillow
make icons        # writes docs/assets/*.png
```

- `docs/assets/icon-512.png` — organization avatar / store icon
- `docs/assets/icon-192.png` — PWA icon
- `docs/assets/apple-touch-icon.png` — iOS home screen
- `docs/assets/og.png` — 1200x630 social preview

## Run locally

The site is fully static:

```bash
make serve
# http://localhost:8000
```

## Check

```bash
make check        # site check ok: 8 local assets, 3 manifest icons, 2 svg files
make test         # 27 tests passed
```

The browser logic lives in `docs/assets/core.js` (no DOM, no network) and is
unit tested in Node; `docs/assets/app.js` only wires the DOM to it.

## Projects

- [masklog](https://github.com/apt-6/masklog) — Python CLI
- [linkclean](https://github.com/apt-6/linkclean) — Python CLI

## License

[MIT](LICENSE)
