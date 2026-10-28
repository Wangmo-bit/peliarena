# Peliarena redesign · prototype brief v2.1

User addendum: pelicans must visibly cycle with animated SVG wheel rotation, pedaling and body movement. The website is a playful game first, not an analytics dashboard. Defeat must be theatrical and funny; combine short physical action with playful copy, pause enough to read the loser identity, honor reduced-motion. Prompt expanded consistently below. Each variant uses its own localStorage key (v1/v2/v3); code example v1 is not a shared key.

## Product
A game-like, unofficial AI pelican SVG leaderboard. Not SaaS, not dashboard. User shuffles, starts with two anonymous birds, picks favorite; loser gets theatrical elimination AND model reveal; winner stays anonymous, faces next unused challenger; 8 demo birds / 7 matches; final champion reveal then ranking unlock. Production target 40 birds /39 matches is not implemented. Never show a knockout bracket or 20 disjoint pairs. No uploads, login, fake live numbers or fabricated real-model results.

All artworks are illustrative SVG demo fixtures, NOT attributed to actual AI models. Local-only scores. Both Chinese and English. Rules say intended real test uses one OpenCode provider/platform/harness, one exact prompt, publish model/provider/version/date/duration, unedited SVG. Demo details must explicitly indicate not yet generated. Original prompt unchanged when switching locale: 请用 SVG 绘制一只正在骑自行车的鹈鹕，并通过 SVG 动画表现蹬踏和车轮转动。

## Sources consulted
- https://teemo.dev/game-design/balatro/systems/ux-ui-and-accessibility/ : primary action stays on screen, quick card feedback, reduced-motion and legibility (secondary analysis).
- https://pokemonshowdown.com/ : decisive battle stage and immediate choice (not copying Pokemon assets).
- https://ixd-studio.space/library.html : curated playful interaction references, including Neal.fun's one-sharp-idea browser games.
No third-party graphics or trademarks are copied.

## Three designs (not recolors)
A / v1 / PAPER RIOT: collectible fight-card table; saffron #ffd648, ink #25243a, off-white #fffdf6, tomato #ee4e43, cobalt #344de8. Bold compact display / readable system Chinese / monospace tiny data. Main stage: oversized deck fan at landing and two tall physical cards while voting; sticker stamps, thick print edges, offset shadows, rare halftone. Loss: card tears/flies off table + red OUT stamp, then readable identity pause. Warm outrageous toy, not beige editorial template.
B / v2 / NIGHT CIRCUIT: electric violet #6d46f7, midnight plum #161329, glacier #b9f9f2, orange #ff9950, white #f9f7ff. Condensed athletic typography / clean Chinese / mono HUD. Shared arena with lighting halo and floor perspective; side-scoring rails, challenger queue at bottom; not two generic dashboard cards. Loss: shockwave, fracture shards, knockout banner; stop effects before readable identity. Premium esports broadcast, not generic black/green neon dashboard.
C / v3 / PELICAN CLUB: airy sky #dff3ff, denim #1955bd, paper #fff, peach #ffbc9d, pink #ed5e99, ink #163b62. Rounded playful display / clean body / small mono score. Distinct board-game/tiny Nintendo-like toy landscape, two sculptural plinths and pelican artwork, chunky pill controls, clouds and cycling track path rather than dashboard. Loss: bird launch/swirl/smoke puff and funny RIP ticket. Joyful spatial scene, no 3D dependencies. Avoid same A card layout.

## Shared engine contract (window.Peli)
Load ../shared/peli.js before inline variant scripts. No build step, no npm runtime dependencies.
Peli.birds: eight {id, model, provider, nameZh, nameEn, svg}. `model` is fictional Demo Model A..H. svg is a full self-contained SVG string, visually diverse.
Peli.prompt: exact Chinese shared prompt.
new Peli.Game({storageKey:'peliarena-demo-v1'})
game.subscribe(fn): receives snapshot immediately and on changes; returns unsubscribe.
game.start(): shuffle; starts battle and clears THIS round history, not accumulated demo scores.
game.vote(0|1): only acts during battle; scores winner +1 and loser -1 exactly once; sets reveal; automatic game.advance() after 1500 ms.
game.advance(): immediately skip current reveal, next pairing or complete; clears timer; safe no-op outside reveal.
game.snapshot(): {phase:'idle'|'battle'|'reveal'|'complete', pair:[bird,bird], round:1..7, total:7, remaining:number, votes:number, loserSide:0|1|null, loser:bird|null, winner:bird|null, champion:bird|null, streak:number, history:[{winnerId,loserId}], scores:[{bird,score,wins,losses,matches}]}. `pair` includes demo birds even idle. round counts current battle/reveal, equals 7 at complete. remaining = deck not yet drawn. streak consecutive wins by current winner.
game.dispose(): clears timer/listeners.
Peli.copy(text): promise resolving boolean, clipboard plus non-secure-context textarea fallback. Peli.saveSvg(bird): download illustrative SVG optional.

## Required frontend contract for QA
body[data-phase] updates to engine phase. Main start/replay controls use data-action="start". Bird vote controls use data-vote="0" and "1"; disable outside battle. data-action="language" switch zh/en. Ranking DOM rows use data-rank, only rendered/displayed after complete. At least one data-action="details" opens a native dialog after unlock. data-action="copy" within dialog. Native dialog closes by X/Escape. Optional data-action="skip" for reveal. Store choice language locally optional.

## Scope / ownership
Lead owns root index.html, shared/, README.md, DESIGN-BRIEF.md and QA files. Each worker owns only assigned v1/, v2/, or v3/ directory (index.html, CSS, JS as desired). No git commits or server changes by workers. Do not edit shared files. Use read/edit/write; no dependencies. Provide complete polished responsive original frontend, not a wireframe. Must load on existing http://100.126.155.102:18765/vN/ . Add navigation to ../ and sibling variants. All local assets referenced relatively.

## Quality floor
Desktop 1440x900 and mobile 390x844, no overflow. SVG art dominates, readable and undistorted. Visible primary action, optional rules modal/section. Models hidden from accessible text, titles and tags until loser reveal or final unlock; no tooltip leaks. Reveal explains losing model, win +1 lose -1. Champion and full local ranking, details/copy prompt, replay. Distinct complete phase, not only landing screenshot. Defeat transition 1.5s max; slow ambient/cycling loops may continue during play; fast skip; honor prefers-reduced-motion for all loops and transitions. No unsafe constant intense flashing. Buttons have keyboard focus, good contrast, taps >=44px. Do not require sound; optional sound default off. No fake scores or real model attribution. Prototype notice quiet but unmissable.
