# WEB RUNNER (웹러너) — 뉴욕 웹스윙 (three.js)

Original web-swinging hero game in a procedural Manhattan-style city. Not affiliated with any existing character.

* Play: `index.html`. Quality tiers: **lite** (phones, auto), **high** (desktop), **ultra** (desktop, auto when a capable GPU is detected — toggle with **G** or the 화질 button; `?q=high|ultra` to force)
* Options: `?time=0..3` (한낮/오후/골든아워/노을; ultra defaults to 골든아워), `?g=9.81` (gravity, default 15.7 m/s²), `?csm=0`, `?dpr=1`, `?wet=0`, `?hfog=.003`, `?crowd=N`, `?cars=N`
* Source: `src/` (ES modules) → `build.sh` copies into `site/`. Everything (city, hero, people, vehicles, textures) is generated in code. three.js r170 (MIT) vendored in `vendor/three`.

## Controls
Desktop: WASD move, Shift sprint, mouse look (click to lock), hold left mouse / E = swing web, Space = jump / slingshot release (+ somersault), keep the swing button held and tap Space = **chained swings, alternating hands**, W/S while swinging = reel in / pay out, right mouse / F = shoot web at NPC, V = 1st/3rd person, T = time of day, G = quality, R = reset, H = help.
Mobile: left joystick, drag to look, 스윙(hold) / 웹 / 점프 buttons (hold 스윙 + tap 점프 = chained swings).

## Rubber-web swing physics (v2)
Point mass, gravity + quadratic drag, 4 sub-steps. The web is a **Hooke spring–damper that only pulls**: `a = (K/L)·stretch + c·v_r`, stiffness scales 1/L like a real elastic cord (EA/L), damping ratio ζ≈0.11, hard stop at +42 % stretch with a restitution bounce. The cord sticks pre-stretched (~17 %) so attaching yanks; it stretches ~25–35 % at the bottom of the arc and recoils the body upward; on release the stored elastic energy ½k·s² is handed back as a slingshot boost (plus a tuck somersault). Rope renders thinner as it stretches and rings with transverse standing waves excited by load changes; it whips back on release. Body leans into the arc, legs trail, knees absorb load, rope arm flexes; camera follows on an under-damped spring with shake at peak tension and FOV punch.
Tunables: `?k=175&zeta=.11&maxs=.42&pre=.17&fling=.9&boost=17&relup=2.5&vmax=50&pump=3.5&chain=.28&shake=1&punch=1&camlag=1`.

## Crowds & traffic (v2)
Hundreds of instanced pedestrians (desktop 520 / ultra 720 / lite 160) animated by a GPU gait in the vertex shader; a webbed crowd member is swapped for a fully skinned ped from a reserve pool so every hit reaction still plays. Vehicles are instanced per type × material (desktop 260+36 parked / ultra 300+44 / lite 64+14), follow signals and each other, change lanes and **turn at intersections** on Bezier arcs. People and traffic stream around the player so the neighbourhood stays busy.

## Rendering
HDR RGBA16F pipeline (4× MSAA desktop), Preetham sky, sun colour from atmospheric transmittance, PMREM env, cascaded shadows (ultra: 4 × 4096), GTAO + bloom, exponential **height fog with Henyey–Greenstein sun in-scattering** (all tiers), Khronos PBR Neutral tonemapping, grading, vignette, dithering.
Ultra adds: **wet streets** (planar mirror reflection with puddles, ripple distortion, roughness blur, fresnel), **screen-space sun shafts**, SMAA, film grain, subtle chromatic aberration, stronger contrast, golden-hour default.

## Media (v2)
![contact sheet](shots/contact_sheet_v2.jpg)

![swing](shots/swing_v2.gif) — [mp4](shots/swing_v2.mp4)
