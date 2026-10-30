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
copy). As of v1.8 English dialog and running copy used readable body text rather
than the bundled hand font; v1.9 replaces only the four English page-title
lockups (home, leaderboard, result, share) with the independent generated
lettering described below. Dialog titles in English remain readable DOM text.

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


### v1.13 transparent share-card wordmark

`logo-transparent-v19.webp` (302 × 90, RGBA, transparent) is a production
transparency of the existing project-owned wordmark, not a redraw. It keeps the
complete existing mark in its original order and proportions: the “Peliarena”
lettering, the pelican head and the three yellow dashes. The original
`web/assets/hand/logo.webp` is unchanged and still used by the site header.

- Source: `web/assets/hand/logo.webp` (302 × 90, paper background), SHA-256
  `ea5c8febdf39f32b429cea7d882fc3f4091e57e5932b05193b8880d686ac8acd`
- Output: `web/assets/hand/logo-transparent-v19.webp` (302 × 90), SHA-256
  `3e62753a96f76fcec7be2ccaea64c8b448a760da0c60754daf6bcc161c356704`
- Processing: the paper background was estimated from the corner median
  (246, 250, 253); each pixel was projected onto the two existing ink colours
  (navy `22,48,88` and yellow `253,198,70`) against that background to recover a
  soft alpha and the pure ink colour, then isolated faint compression specks
  with no stroke neighbour within 2px were cleared. The full 302 × 90 canvas is
  kept, no crop, no resampling, no redraw and no colour replacement; the
  transparent file is lossless WebP. Visible content remains at the source
  alpha bounds (24, 6, 302, 68).
- Use: the share-card branch draws this one real logo with `contain` on the
  ticket. It is not a new brand mark and not a substitute for the header logo.

### v1.9 generated English page titles and fourth-rule icons

These eight files are production derivations of artwork generated with the
Codex image tool for this project on 2026-10-30 from the user's approved
references. The effective image model was not recorded alongside the supplied
PNGs, so no specific model claim is inferred here; the original prompts remain
traceable in the session and blueprint records. The source PNGs stay outside
this repo in `/srv/data/projects/pelican-battle/.qa/r3-generated/`; only the
cropped, optimised WebP files below are shipped. Licence status: AI-generated
project-owned artwork for the internal preview. No third-party licence and
**no CC0 claim** is made.

Processing (all files): alpha-trim to the first pixel with alpha > 8 (so no
painted stroke is cut), add 1.5% transparent padding, downscale with Lanczos to
the production width, convert to lossy WebP quality 92 with alpha (method 6).
The icons use the same 6%-padded 160 × 160 square treatment as the v1.7 icon
set. Text is checked at real display sizes; the images contain only lettering,
crown/brush marks and, for the fourth rule, the numeral and bulb. They contain
no work artwork, model name, rank, win count, date or other data.

| Output | Source (SHA-256 of source) | Alpha trim box (x0, y0, x1, y1) | Output size | Output SHA-256 | Use |
|---|---|---|---|---|---|
| `title-en-v19.webp` | `home-en.png` (`6c88b7c27eaf14a0edcdee068bfd9e1b0b8cffdc634e1a8c485ea452dc2acd82`) | 35, 64, 2144, 680 | 1600 × 500 | `2d7ce92d1082469ded5b436b50032d8dc5cc8169f6f3c52cdf934ed25af6321e` | home H1 in English |
| `share-title-en-v19.webp` | `share-en-v2.png` (`8d3eb05873e5d4e3989b72beb8ad6f805a1e1270f9ad3b2b2d34d0ea3d63254d`) | 105, 117, 1903, 709 | 1600 × 557 | `d4f8abe013f2e33b23bed2a61da885ea0c3535dc7271d902823e65a43c9f0501` | share H1 in English (desktop and phone) |
| `ranking-title-en-v19.webp` | `board-en.png` (`d95ac8c2a90a8d601ba758afc36e0efa4df78082c575b0a2b00d23200b424fec`) | 41, 153, 2149, 573 | 1600 × 355 | `c6e867264eb3461c7543fc0879acf18925da000fc2b1708aad26a842c9d5e530` | leaderboard H1 in English |
| `result-title-en-v19.webp` | `result-en.png` (`345c24609ca661d9ab41b8d32618693791548dafbc37aae47e93d71144d9b6cd`) | 30, 248, 2151, 572 | 1600 × 283 | `57c597d53bb9519be8320ed9c6b9c27d04bfb1d07a67eb5924541ed467431836` | result H1 in English; picture text “Champion revealed!” |
| `card-title-zh-v19.webp` | `card-title-zh.png` (`75210c37847f8a286518afede4c3c4edae3cf9cd595c4735e0469d7f073c423a`) | 60, 90, 1722, 824 | 1200 × 549 | `667ac2bcaa35b6d810ab30e0fa57b738d6599d0fbb8a705249df83f07c6fc0a1` | static “我的擂主” lettering for the share ticket |
| `card-title-en-v19.webp` | `card-title-en.png` (`63e69dddbcc33c1f5d961061a6c5a982abd866ccea390fa9d4f6fbb892e7b60f`) | 67, 68, 2123, 687 | 1600 × 513 | `c3f6befb6e8b51784dbb5a258ece6f67261bd840b83ade863ff248f633deaffa` | static “MY CHAMPION” lettering for the share ticket; matching `share.cardTitle` English key |
| `feedback-4-v19.webp` | `rule4-icons.png` (`bd6ca72bd3ff868119ad018b442673efd646241c246071abd98e65007923294b`), left icon crop 191, 83, 910, 732 then trim 10, 10, 709, 639 | 201, 93, 899, 721 | 160 × 160 | `fa6540f53863ba7e74786d85bcd89d6af5923588be994ac03d2ce68a683ea853` | fourth-rule numeral (replaces the locally composed `feedback-4.png` in the live rule list) |
| `feedback-bulb-v19.webp` | `rule4-icons.png`, right icon crop 1121, 36, 1800, 736 then trim 10, 10, 669, 690 | 1131, 46, 1789, 725 | 160 × 160 | `e627ab2a41110cf7306c095af2cab1b102b380953aa873349563135794fd102e` | fourth-rule bulb (replaces the thin SVG bulb in the live rule list) |

The fourth-rule source sheet contains two independent icons. They were split
before trimming so each becomes its own transparent square; no source icon is
cut or re-drawn, and the first three rule icons/prompt/hand/trophy assets are
unchanged. The numeral is kept visually distinct from “9” by the open top-left
and the separate cross-stroke, and both icons use the same ink blue, royal blue,
yellow and pale-blue wash family as the v1.7 set.

The four page-title images are decorative lettering for real headings: each
`<img>` has an alt string matching its visible words (the matching English copy
keys are `home.titleEn`, `leaderboard.title`, `result.title` and
`share.titleDesktop`). The supplied board artwork reads **“Pelican leaderboard”**
with a lower-case l; the project Lead accepted that source spelling as the
image/alt copy on 2026-10-30 rather than retouching the generated lettering.
`web/title-fallback.mjs` watches these four images. A healthy image keeps its
alt as the only H1 accessible name while the DOM fallback stays hidden; a
failed request hides the broken image and reveals the real DOM text instead
(the home has its own fallback span, the other three reuse `.art-title__text`).
The English dialog titles and all running copy stay real DOM text. The two ticket
title files are static lettering only and are drawn into the dynamic share
canvas by the share-code branch, which must keep a readable text fallback if
they cannot be loaded; they are never screenshots of a whole share card and
carry no pelican, model name, win count or other data.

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
