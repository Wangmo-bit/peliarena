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

No music file is shipped in P1. The planned CC0 Fupi track is a later-phase
asset and must be recorded here with its source, author, licence, download date
and hash before it is added.
