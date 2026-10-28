# Prototype verification · 2026-10-28

## Scope

Three static, local-only interactive prototypes; eight illustrative animated SVG fixtures; seven king-of-the-hill votes. Not a deployed product, not real model results, not a secure voting backend.

## Lead verification on the current preview

URL: http://100.126.155.102:18765/ (existing Tailscale-only static server)
Browser: Chromium through Playwright CLI. Desktop 1440×1000; mobile 390×844.

### Automated engine tests

`node --test tests/game.test.cjs`: 5 tests passing.

- Eight unique fixtures; canonical cycling prompt.
- Thirty randomized runs: seven votes each, exactly seven distinct eliminated birds, no challenger repeats, one final survivor, zero-sum points, 14 counted participations.
- Duplicate voting blocked during reveal; replay cancels timers and resets round history while keeping local totals.
- Malformed storage ignored.
- Insecure-HTTP clipboard fallback creates its textarea INSIDE an open modal, not in inert background content; selects the exact prompt and restores button focus.

### Full browser flow — all three variants

`tests/browser-check.js` run against frozen source after fixes:

- Start → seven real votes → champion → eight visible ranking rows.
- Ranking hidden before finish and relocked on replay/reload.
- Model names absent from initial visible page and first blind battle.
- Vote controls disabled during reveal; skip and automatic advance work.
- Native detail dialog opens, Escape closes.
- Copy event selects the exact canonical animated-cycling prompt, not merely a visual success label. Does not inspect the user's OS clipboard.
- Chinese/English switch, prompt unchanged.
- Mobile replay usable, no settled horizontal overflow in tested states.
- No JavaScript page errors in final run.

### Motion — actual runtime, not just source presence

`tests/motion-check.js` run in normal motion:

- Wheel computed transform changes over 260 ms inside real battle artwork on all three versions.
- Pelican leg computed SVG path changes over 260 ms on all three versions.
- Separate all-eight-fixture probe verifies every fixture's leg path changes.
- Screenshot each distinct defeat sequence during reveal; loser identity readable, winner name hidden; automatic next challenger.
- Reduced-motion stops all tested cycling loops.

## Issues caught and fixed

1. Multiple inline SVG styles overrode other birds' leg animation. Narrowed bob selector to exclude leg paths; all eight now morph.
2. Canonical prompt changed when user requested cycling animation; synchronized docs, tests, fallback/HTML, main view and details; rule dialog now reads canonical value too.
3. Night Circuit exposed historical record before a blind vote. Replaced with sealed placeholders; reveal only shows this vote's +1/−1, totals remain behind completion.
4. HTTP copy button reported success in a modal while its textarea was appended outside the modal's focus boundary. Corrected host and added regression test plus browser copy-event assertion.
5. Paper Riot mobile explanatory/interaction type too small. Increased readable labels; current visible start/language/nav controls were measured >=44px on mobile by Lead.
6. Club champion total statistics relabeled as local cumulative stats, distinct from this round's survivor.

Independent cold review closed its prompt and premature-record issues after narrow reread. Independent verifier ran all three flows and flagged an older Paper Riot mobile snapshot; a narrow independent recheck on the frozen build subsequently measured start 363×80, language 78×44, no visible undersized controls, zero settled horizontal overflow and a successful vote hit-test at 390×844. That earlier mobile failure was withdrawn based on new evidence, not waived. Lead reran the full flow and exact copy check on all three final variants after the source fixes.

## Explicit limits

- Chromium verified. Safari and Firefox not run; SVG CSS path interpolation requires cross-browser verification before production.
- No formal axe, contrast-number audit, macOS browser manual test or frame-rate benchmark.
- No secure-context Clipboard API/real OS clipboard readback verification; HTTP copy event path tested.
- No shared backend, real OpenCode generation, anti-bot protection, public deployment or true multi-user score aggregation.
- Visual humor and preference still require the human's review. Passing technical tests does not establish that a design is the desired one.

Screenshots and browser tooling output are in ignored `output/` and `.playwright-cli/`; not shipped in Git.
