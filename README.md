<div align="center">
  <img src="docs/assets/icon-512.png" alt="Onionvuln-Ai icon" width="120" height="120">
</div>

# Onionvuln-Ai Tools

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

## License

[MIT](LICENSE)
