# Peliarena · asset provenance and licences

This file covers only the web assets added for the hand-drawn implementation.
It does not license the historical v1/v2/v3 prototypes or the review renders.

## Brand art extracted from approved project renders

The four brand art files were cropped from the project-owned approved review
renders in the main checkout (read-only source, not copied into this repo):

- Source directory: `/srv/data/projects/pelican-battle/docs/design/review-assets/handdrawn-full-v2/`
- `desktop/01-首页-紧凑按钮.png` → `web/assets/hand/logo.webp`, `title.webp`, `hero.webp`
- `desktop/03-趣味加载.png` → `web/assets/hand/loading.webp`

Only the wordmark, the hand-lettered title lockup, and two independent
illustrations were extracted. No full page, button, table, or interactive UI
was cropped and used as an image. The extraction boxes and WebP settings are in
`scripts/extract-assets.py`; the review PNGs remain outside this worktree.

### Bounded P3 brush-title assets (PLAN v1.2/v1.4)

These six files are independent brush-lettering crops from the same approved
project-owned renders. Each crop contains only a title / brush underline / small
sparks; no table, button, number, full page or full pelican illustration is
cropped. The flat render paper is removed to transparency so the title can sit
on the live DOM page. All names, stats, prompts, buttons and English headline
text remain real DOM/canvas content.

| File | Source render | Crop (left, top, right, bottom) | Use |
|---|---|---|---|
| `result-title.webp` | `desktop/07-完赛结果.png` | 450, 78, 1140, 190 | result page H1 |
| `ranking-title.webp` | `desktop/09-鹈鹕榜单.png` | 75, 90, 560, 208 | leaderboard H1 + trophy |
| `share-title.webp` | `desktop/08-分享预览.png` | 850, 105, 1535, 375 | desktop share H1 |
| `phone-share-title.webp` | `phone/06-手机分享保存.png` | 140, 155, 740, 445 | phone share H1 |
| `detail-title.webp` | `desktop/10-鹈鹕详情.png` | 320, 165, 665, 275 | entry dialog H2 |
| `prompt-title.webp` | `desktop/11-统一提示词.png` | 310, 170, 1215, 335 | prompt dialog H2 |

The visible H1/H2 always keeps an accessible text alternative (the real title
copy); as of v1.8, English uses readable body text rather than the bundled hand
font or an extra generated image.

### v1.8 complete pelican mark, favicon and rule-4 numeral

These three assets are project-owned derivations; the original review render and
`logo.webp` are never modified.

- `brand-mark.png` (236 × 124, RGBA, transparent) is a crop of the existing
  `web/assets/hand/logo.webp` (302 × 90). Source crop: left 182, top 4,
  right 302, bottom 70 — the complete pelican head, beak and the three yellow
  dashes, **without** the Peliarena wordmark. The flat paper background
  (`#f6fafd`) was colour-keyed to alpha against the two ink colours already in
  the logo (dark blue and yellow), then the clean mark was supersampled 4× and
  reduced to 236 × 124 with Lanczos. This is the same complete mark used in
  the footer; it is not redrawn or stretched.
- `favicon.png` (64 × 64, RGBA, transparent) places the same extracted mark at
  58 px wide, centred on a transparent square so the whole head + yellow dashes
  remains visible at browser-tab sizes. The `<link rel="icon">` carries a fixed
  `?v=feedmark-v18` cache-buster; `logo.webp` stays untouched and is still the
  header wordmark.
  - `brand-mark.png` SHA-256: `88300a63ad5e98405b50277681ed4e31a5518c593121ff0697648686cb807206`
  - `favicon.png` SHA-256: `a9a1de1f651480b9e85f6912edcf34b9126c0ecb5771f818f8ea5b77d1e96577`
- `feedback-4.png` (160 × 160, RGBA, transparent) is the fourth rule numeral,
  composed locally for this implementation to continue the hand-drawn 1/2/3
  set: an ink brush “4” in Ma Shan Zheng (the bundled OFL font above) with a
  yellow offset, a pale-blue circular wash and small blue/yellow dashes. The
  composition was rendered through CSSOM in the local Chromium used for QA and
  captured as a transparent PNG; it contains no third-party icon, no generated
  AI image and no new runtime dependency. It is decorative (`alt=""`,
  `aria-hidden="true"`); the rule text remains real DOM copy.
  - `feedback-4.png` SHA-256: `7fbfa9ef293328d7d8b3e6112f315615a1ed88f26c8b076cd25c4fdfc2906205`


## AI-generated feedback icons (v1.7)

The six rule/vote/result icons are independent crops of a single generated
source sheet supplied by the project Lead on 2026-10-29. The source sheet was
created with an AI image-generation tool; the generating model/service and
prompt are not recorded in the supplied file, so no specific model claim is
made here. The crops were produced with the local Pillow development tool; the
runtime does not depend on Python or Pillow.

- Source sheet: `/srv/data/projects/pelican-battle/.qa/feedback-icon-sheet.png`
  (1312 × 1199, RGBA, transparent background, kept outside this repo)
- Source SHA-256: `60c9afe5eb9e1367c9015b210d8cc305b3221d8fad54baa3a09fd0d26587ca3a`
- Processing: alpha-trim each icon cell, add 6% transparent padding, fit on a
  square transparent canvas, resize to 160 × 160, encode as lossless WebP.
  The original generated sheet is never shipped or displayed as a single image.
- Licence status: recorded as AI-generated project artwork for this internal
  preview. No third-party licence and **no CC0 claim** is made for these icons;
  they are not copied from an external icon set.

| Output | Source cell (x0, y0, x1, y1) | Output SHA-256 |
|---|---|---|
| `feedback-1.webp` | 240, 62, 618, 403 | `eb9b10174dc8e3fe5148f7cb2e8c7c8bca129fc33466e8347071bd069ded9cfb` |
| `feedback-2.webp` | 240, 425, 618, 781 | `721a9636eb06f4c2c17598badfd9da7cead850d25fdedf558e882052047c9279` |
| `feedback-3.webp` | 240, 820, 618, 1145 | `fe29a03408e0187265e37ff75b36bbf6777d82db8d0da2a705d2d7ff0ef39598` |
| `feedback-prompt.webp` | 689, 62, 1115, 403 | `045e32a9ac77e29d488d40041e916a16afb0146a10542489564c0f78db7ba81f` |
| `feedback-hand.webp` | 689, 425, 1115, 781 | `f4a164bd203ad4738c6ced965239644461a7e4fe7780cdb082b3d510cd0272cf` |
| `feedback-trophy.webp` | 689, 820, 1115, 1145 | `e87e7a485171185d4efba77ab350d77e0ebf0846a4cd57d9631628ca266d530d` |

These images are decorative only. List order is conveyed by the native ordered
list (`ol`/`li`) structure; the `1/2/3` images are ornamental. The rule sentences,
buttons, headings and accessible labels remain real DOM text. Every one of the
six images carries empty `alt`/`aria-hidden` and is never used as clickable UI or
data.

## Font

- Family: Ma Shan Zheng
- Version/material: `@fontsource/ma-shan-zheng@5.3.1`
- File: `web/assets/fonts/ma-shan-zheng/ma-shan-zheng-chinese-simplified-400-normal.woff2`
- SHA-256: `5b31c15b66b61a62ce0ee2d12da1c667ef589272cbfdad1e5bbc930ddf01dabb`
- Licence: SIL Open Font License 1.1, copied verbatim to
  `web/assets/fonts/ma-shan-zheng/LICENSE`
- Only the 400-normal self-hosted woff2 is shipped. `node_modules` is never
  exposed by the HTTP server.

## Demo SVG works

`data/svg/demo-a.svg` … `demo-h.svg` are project-owned illustrative fixtures,
adapted from the repo's earlier technical samples with transparent canvases and
palette variants for the demo round. They are self-drawn demo examples, **not**
outputs of any named AI model or provider. They contain no scripts, external
resources, full-canvas backgrounds, or real generation metadata. The catalogue
records `provider`, `harness`, `harnessVersion`, `generatedAt` and `durationMs`
as `null` instead of inventing values.

## Icon sprite and minimal scene

`web/assets/hand/icons.svg` and `scene.svg` are original hand-drawn SVG artwork
created for this implementation. They are project-owned, contain no external
references, and are not extracted from a third-party icon set.

## Music

- Track: “Wacky Wobblings”
- Author: Fupi
- Licence: CC0
- Source: https://opengameart.org/content/wacky-wobblings
- Direct file: https://opengameart.org/sites/default/files/wackywobblings.ogg
- Downloaded: 2026-10-28
- File: `web/assets/audio/wacky-wobblings.ogg`
- SHA-256: `e33833cfe5276e58deb60aa705846112e1c5ab11d0e2bf4a534082c5e9f476fc`
- Runtime use: bundled local audio, default off, explicit click to start.


## Dependencies

- `qrcode-generator@2.0.4` — MIT, Kazuhiko Arase. Browser module served only
  through the explicit `/web/vendor/qrcode.mjs` mapping.
- `@fontsource/ma-shan-zheng@5.3.1` — source packaging for the OFL font noted
  above.
- Test-only: `jsqr@1.4.0` (Apache-2.0) and `pngjs@7.0.0` (MIT); neither is
  served at runtime.
