# WEB RUNNER (웹러너) — 뉴욕 웹스윙 (three.js)

Original web-swinging hero game in a procedural Manhattan-style city. Not affiliated with any existing character.

* Play: `index.html` (desktop = high quality, iPhone/Android auto = lite profile; `?lite=1` / `?full=1` to force)
* Options: `?time=0..3` (한낮/오후/골든아워/노을), `?g=9.81` (gravity, default 15.7 m/s² = 1.6 g game tuning), `?csm=0`, `?dpr=1`
* Source: `src/` (ES modules) → `build.sh` copies into `site/`.
* Everything (city, hero, people, vehicles, textures) is generated in code. three.js r170 (MIT) vendored in `vendor/three`.

## Controls
Desktop: WASD move, Shift sprint, mouse look (click to lock), Space jump (during a swing: release + up-kick), hold left mouse / E = swing web, right mouse / F = shoot web at NPC, W while swinging = reel in (angular momentum ⇒ faster), V = 1st/3rd person, T = time of day, R = reset, H = help.
Mobile: left joystick, drag to look, 스윙(hold) / 웹 / 점프 buttons, 시점 / 시간 buttons.

## Tech
HDR RGBA16F pipeline (4× MSAA desktop), Preetham sky (Rayleigh + Mie), sun colour from atmospheric transmittance (Kasten–Young air mass), PMREM env with city silhouettes, cascaded shadow maps (desktop) / texel-snapped fitted shadow (mobile), GTAO + bloom (desktop), Khronos PBR Neutral tonemapping, grading, vignette, dithering. Procedural facade shader (brick courses, window grids with interior mapping, curtain-wall glass, storefronts) plus instanced geometry for window surrounds, curtain-wall fins, cornices, belt courses, fire escapes, water towers, street furniture and leaf-card trees.
Swing physics: point mass with gravity + quadratic drag, inextensible rope constraint (projection + removal of outward radial velocity), 4 sub-steps per frame, rope rendered as a 24-point Verlet chain that sags when slack.
