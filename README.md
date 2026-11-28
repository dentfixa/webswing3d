# WEB RUNNER (웹러너) — 뉴욕 웹스윙 (three.js)

Original web-swinging hero game in a procedural Manhattan-style city. Not affiliated with any existing character.

* Play: `index.html`. Quality tiers: **lite** (phones, auto), **high** (desktop), **ultra** (desktop, auto when a capable GPU is detected — toggle with **G** or the 화질 button; `?q=high|ultra` to force)
* Options: `?time=0..3` (한낮/오후/골든아워/노을; ultra defaults to 골든아워), `?g=9.81` (gravity, default 15.7 m/s²), `?csm=0`, `?dpr=1`, `?wet=0`, `?hfog=.003`, `?crowd=N`, `?cars=N`
* Source: `src/` (ES modules) → `build.sh` copies into `site/`. Everything (city, hero, people, vehicles, textures) is generated in code. three.js r170 (MIT) vendored in `vendor/three`.

## v3: rigged hero, hit reactions by location, vertical traversal, rideable vehicles
### Hero
- A rigged humanoid with 65 bones, using Quaternius Universal Base Character and Universal Animation Library clips (CC0).
- Blend tree: idle / walk / jog / sprint (phase-locked to speed), jump, fall, hard-landing crouch, roll, ninja-air and climb.
- A procedural swing IK layer on top of the clips:
  - rope arm reaching up the web with pull-in under load, and a free arm for balance;
  - spine arcs with tension;
  - legs trail at speed, kick through the bottom of the arc and pike at the top;
  - tuck flips and twists on release;
  - wall-impact crunch, zip pose and an aimed shooting arm.
- The original suit (indigo-black, amber panels, gold piping, cyan lenses) is a procedural shader on the body.

### NPC hit reactions
These apply to every pedestrian. Instanced crowd members get promoted to full skinned peds when hit.

| Hit location | Reaction |
|---|---|
| Head | Snaps back, hands to face, web cocoon on the head |
| Chest | Knocked back along the shot; sticks to a wall if one is within 4.5 m, otherwise pinned to the ground |
| Arm | Arm webbed to the body, spins around |
| Legs | Trips forward when walking, or legs bound with a hopping fall |
| Back | Shoved forward onto the face |

The fall direction follows the shot direction.

### Vertical traversal
- Anchors include roof edges, tower cranes (masts up to 150 m), skybridges at 30–120 m, an elevated rail, rooftop billboards and flagpoles. Swing anchors are searched up to 150 m.
- **Q = web-zip** to the point you look at:
  - if it is on a roof edge, you get a perch-and-launch boost with a flip;
  - otherwise you go into a wall-run.
- Wall-run and climb: entered on impact or by sprinting into a wall. Vault over the roof edge, or jump off with a backflip.

### Vehicles
- Procedural models at real-world proportions:
  - Camry-class sedan and yellow taxi with a roof sign
  - Explorer-class SUV
  - NYPD interceptor with stripes, a flashing lightbar and a push bumper
  - Sprinter van
  - Cab-over box truck
  - MTA 40-ft bus with blue band, ribbon windows, LED sign and bike rack
- Rendering details: clearcoat paint, glass, chrome trim, and lights that feed the bloom. Wheels are instanced, roll with distance travelled and steer into turns.
- Every vehicle has an oriented-box collider with a roof height profile. The hero can't pass through cars, steps up onto them, and stands on and rides moving vehicles. Jumping off inherits the car's velocity.

### Licences
See [CREDITS.md](CREDITS.md). All assets are CC0 (Quaternius) or MIT (three.js); nothing comes from Mixamo or paid sources.

## Controls
Desktop: WASD move, **Q = web-zip** (to roof edge / wall), Shift sprint, mouse look (click to lock), hold left mouse / E = swing web, Space = jump / slingshot release (+ somersault), keep the swing button held and tap Space = **chained swings, alternating hands**, W/S while swinging = reel in / pay out, right mouse / F = shoot web at NPC, V = 1st/3rd person, T = time of day, G = quality, R = reset, H = help.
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
