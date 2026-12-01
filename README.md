# WEB RUNNER (웹러너) — 뉴욕 웹스윙 (three.js)

Original web-swinging hero game in a procedural Manhattan-style city. Not affiliated with any existing character.

* Play: `index.html`. Quality tiers: **lite** (phones, auto), **high** (desktop), **ultra** (desktop, auto when a capable GPU is detected — toggle with **G** or the 화질 button; `?q=high|ultra` to force)
* Options: `?time=0..3` (한낮/오후/골든아워/노을; ultra defaults to 골든아워), `?g=…` (gravity override; default 9.81 m/s²), `?look=…` (mouse-look rad/px, default 0.0014667), `?csm=0`, `?dpr=1`, `?wet=0`, `?hfog=.003`, `?crowd=N`, `?cars=N`
* Source: `src/` (ES modules) → `build.sh` copies into `site/`. Everything (city, hero, people, vehicles, textures) is generated in code. three.js r170 (MIT) vendored in `vendor/three`.

## v4: higher-quality free-licence people and vehicles
### People
Pedestrians and the crowd are **16 Microsoft Rocketbox adults** (MIT licence: 8 women and 8 men, including business, casual, sports and delivery). They replace the v3 mannequins and the stylised v4a set.
- **Rig:** each one is retargeted onto the UAL skeleton, so all v3 walks, idles, location hit reactions and wall-glue IK still work.
- **Textures:** ultra uses a 2304x1536 atlas plus normal, roughness and alpha maps. High uses 1152x768.
- **Crowd:** a 2.2k-tri vertex-colour LOD in a GPU-skinned crowd.
- **iPhone lite:** 10 of the 16 bodies, as 6k-tri vertex-colour meshes with no textures.

### Vehicles
All vehicles are tevy CC0 models (3 LODs, baked vertex-colour PBR with clearcoat):
- sedan (150k-tri LOD0 on desktop)
- wagon, hatchback and SUV
- taxis: Camry-class sedan and RAV4-class crossover with a procedural roof sign (no lettering)
- EV coupe, minivan, pickup
- NYPD-style **Explorer-class SUV interceptor**: original white/blue livery, procedural light bar and push bumper, no text or logos
- delivery van
- MTA-style bus
- **closed-cab box truck**: the tow-truck cab with an original aluminium cargo box

### Limits
These are realistic game-quality assets, not photogrammetry:
- Rocketbox bodies are about 7–9k tris, with no facial animation.
- Vehicle interiors are simple.
- Sources and hashes are in CREDITS.md.
- The pipeline is in tools/ (rb_get.py, rb_prep.mjs, ppl_build.mjs, veh_build.mjs).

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
  - if the roof edge is within reach (70 m), you are pulled up to it and launched with a flip;
  - otherwise there is no anchor.
- (v4b) The old vertical wall-run is **removed**: the hero never runs along or stands on a facade. Hitting a wall without Shift bounces or slides you off.
- **Web:** the web tip flies at 220 m/s plus your own velocity and the swing starts when it lands (`?webv=` to change).
- **Traffic and crowds are solid:** cars never drive through each other (they brake for anything in their path, queue, keep junctions clear and only turn when the exit is free); people on the sidewalks sidestep and slow down for each other instead of walking through. Hero vs car/person behaviour is unchanged.
- **Shift climb:** Shift + move into a wall grabs it (UI: 벽 잡기). Once on, he stays on the wall after you release Shift. W/S (↑/↓) climb up/down, A/D (←/→) move sideways, no input = paused with hands and feet on the wall. Space pushes off and drops him (falls at g; short re-grab cooldown). At the roof edge he mantles over. Without Shift a wall never grabs him.
- Gravity is a real 9.81 m/s² with weak air drag (terminal ≈74 m/s); the fall pose follows fall speed.
- **Crosshair aim:** the web hits exactly the building point under the on-screen crosshair (first facade along the camera's centre ray, 2.5–180 m from the hero, in chase and first-person). The point is fixed when you fire; the tip flies there and the swing starts on it. The crosshair turns red only when a building is in range; if it isn't, the web misses (no swing) and a hint appears. The rope still leaves the active hand.
- **5x map (t46):** 3590 m x 3677 m (was 1550 m x 1649 m, 5.16x the area). The old map is the downtown core in the middle (spawn there). Around it are apartment districts (brick/pre-war walk-up rows, courtyard mid-rise rings, modern towers with balcony bands, warm brick/terracotta/beige palettes). A large park (~650 m x 600 m) sits ~0.9 km north of spawn, with lawn, paths, a pond, a plaza + fountain, benches, lamps and ~670 tall (~20–27 m) park trees. **Park trees take webs**: the crosshair turns red on a trunk or canopy and the web sticks where it points, so you can swing tree to tree.
- **Web grab (person / car):** the crosshair ray also hits people and vehicles (whatever it meets first). The web flies there (220 m/s + your velocity, homing on the moving body), binds and stays bound while the button is held. The web pulls with at most the hero's web strength, the same limit for every target: 10 kN standing, ×1.5 during a slam, up to ×1.8 when swinging fast, never above 22 kN. So acceleration = force/mass, and tyre friction (~3.4 m/s²) eats into it. Arm speed is limited too (≤60 m/s², and no extra push past 14 m/s), so a person never gets the full force. People (~70–90 kg) get lifted ~3–4 m, slammed into the ground, lie down, then get up. A car is pulled like on a rope (along the line, plus a weak sideways whip): a hatch/sedan/taxi is yanked and skids several metres; an SUV/pickup moves less (2–3 m); a van only a bit; a box truck or a bus barely rocks. A fast swing does more, still scaled by mass. No standing yank flips a car. Thrown cars collide with buildings and other cars (hit cars skid to a stop); thrown people never end up inside cars or other people. The crosshair is red on a building and red with an orange ring on a person or car.
- Desktop traffic is denser (high 420 moving + 56 parked, ultra 520 + 72); lite unchanged.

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
Desktop: WASD move, **Q = web-zip** (to a roof edge, then launch), Shift sprint / **Shift + into a wall = climb**, mouse look (click to lock), hold left mouse / E = swing web, Space = jump / slingshot, **F = web shot only** (never a slam), **X = slam / throw only**, right-click = web shot when nothing is held / slam when holding
**Web grab (t40):** put the crosshair on a person or a vehicle and hold left mouse / E. The web binds it and keeps it bound while held. Move the mouse to whip it around on the line; a held car is reeled in toward you. **X** (dedicated key; or right-click / 웹 button while holding) = **slam / throw (패대기)**, buffered 0.5 s so it fires the moment the web binds: a person is lifted and smashed down; a car is 패대기'd (t48): the hero hauls it overhead, 2–3 m up for light cars (SUV ~1.4 m, van ~0.7 m, bus ~0.3 m), then slams it down and forward along the camera aim. Turn the camera around during the lift and it goes over your head to the opposite side. Measured: sedan 7.5 m, SUV 5.8 m, van 2.3 m, bus 0.8 m lurch. On impact the camera shakes and the car bounces, skids and settles, then the web lets go, release = throw. One web at a time: a building under the crosshair is still a swing. release (+ somersault), keep the swing button held and tap Space = **chained swings, alternating hands**, W/S while swinging = reel in / pay out, right mouse / F = shoot web at NPC, V = 1st/3rd person, T = time of day, G = quality, R = reset, H = help.
Mobile: left joystick, drag to look, 스윙(hold) / 웹 / 점프 buttons (hold 스윙 + tap 점프 = chained swings). Aim 스윙 at a person or car to bind it; 웹 while holding = slam.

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
