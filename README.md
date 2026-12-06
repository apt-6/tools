<div align="center">
  <img src="docs/assets/icon-512.png" alt="Onionvuln-Ai icon" width="120" height="120">
</div>

# Onionvuln-Ai Tools

[![site](https://github.com/apt-6/tools/actions/workflows/site.yml/badge.svg)](https://github.com/apt-6/tools/actions/workflows/site.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-d9a441)](LICENSE)
[![site: live](https://img.shields.io/badge/site-live-54e3a1)](https://apt-6.github.io/tools/)
[![release](https://img.shields.io/github/v/release/apt-6/tools?color=d9a441)](https://github.com/apt-6/tools/releases)

**Browser-based privacy utilities that run directly on GitHub Pages. No install,
no sign-up, no uploads.**

### ▶ https://apt-6.github.io/tools/

Direct links: **[masklog](https://apt-6.github.io/tools/#masklog)** ·
**[linkclean](https://apt-6.github.io/tools/#linkclean)** ·
**[jsonfmt](https://apt-6.github.io/tools/#jsonfmt)** ·
**[passgen](https://apt-6.github.io/tools/#passgen)**

## Tools

| Tool | What it does |
| --- | --- |
| **masklog** | Detects and masks secrets and personal data in pasted logs. |
| **linkclean** | Removes tracking parameters and redacts secrets from URLs. |
| **jsonfmt** | Formats, validates and minifies JSON, with line/column errors. |
| **passgen** | Generates passwords with `crypto.getRandomValues` and shows entropy. |

Everything runs in the browser with plain JavaScript. The page loads as a static
site from the `main` branch's `docs/` folder, makes no network requests after
load, stores nothing, and includes no analytics, no cookies and no third-party
scripts.

`scripts/check_site.py` enforces that in CI by rejecting `fetch`,
`XMLHttpRequest`, `localStorage`, `document.cookie` and similar APIs in the
client code.

## How it is hosted

GitHub Pages serves `docs/` from `main`. There is no build step, no bundler and
no runtime dependency, so the deployed files are exactly the files in this
repository.

## Icons

The logo, favicons and social card are hand-authored. The vector mark lives in
`docs/assets/logo.svg`, and `scripts/make_icons.py` redraws the same shield
geometry with Pillow to produce every PNG. No generative model or stock artwork
is involved.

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
make check        # site check ok: 8 local assets, 3 manifest icons, 2 svg files, 43 ids wired
make test         # 39 tests passed
```

The browser logic lives in `docs/assets/core.js` (no DOM, no network) and is
unit tested in Node; `docs/assets/app.js` only wires the DOM to it.

## Projects

- [masklog](https://github.com/apt-6/masklog) — Python CLI
- [linkclean](https://github.com/apt-6/linkclean) — Python CLI

## Related

Part of [apt-6](https://github.com/apt-6), local-first tools for people who handle
sensitive data:

| Project | Reach for it when |
| --- | --- |
| [phishlens](https://github.com/apt-6/phishlens) | you need to know whether a URL is a phishing attempt |
| [atlas](https://github.com/apt-6/atlas) | you need a research resource rather than a utility |
| [masklog](https://github.com/apt-6/masklog) | you want the same masking from a terminal or in CI |
| [linkclean](https://github.com/apt-6/linkclean) | you want the same URL cleaning from a terminal or in CI |

### Keep it offline

The point of these tools is that nothing leaves the page. If that is worth
keeping true, a star makes the project easier to find than the hosted services
it replaces: **[★ star apt-6/tools](https://github.com/apt-6/tools)**.

## License

[MIT](LICENSE)
