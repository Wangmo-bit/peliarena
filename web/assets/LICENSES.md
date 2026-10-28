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
copy); English uses the bundled hand font, not an extra generated image.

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
