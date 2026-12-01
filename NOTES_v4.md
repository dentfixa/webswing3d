# WEB RUNNER v4: HQ vehicles + people (resume file)
Started 2026-11-30 09:00 KST. Backup: src_v3_backup/. Request: replace procedural cars and mannequin NPCs with HQ free-licence models; keep all v3 gameplay.
Rules: licences CC0/CC-BY only (record author/licence/url/sha256 in CREDITS.md); no logos; lite stays safe (v3 lite: 4.44 MB, ~100 MB scene); 16-attribute limit; one headless Chrome at a time (tag --webswing-probe); use a new image filename for each check.
## Plan
- [ ] A source vehicles (7 types) -> assets_src/veh/, licences
- [ ] B source people (clothed, rig-compatible or retarget to UAL) -> assets_src/ppl/
- [ ] C pipeline: gltf-transform (meshopt, resize textures, LOD) -> src/assets/veh_*.glb, ppl_*.glb
- [ ] D npc.js: use GLB vehicles (5-material batches -> per-type instanced submeshes), wheels, colliders from bbox/top profile
- [ ] E peds/crowd: new meshes + bake
- [ ] F colour match vs reference photos
- [ ] G WIP publish; shots; mp4; iPhone mem; final publish
## Log
- check renders go in chk/ws4_vNNN.jpg (shared /tmp collides with other agents)
- veh_build.mjs done: 9 types x 3 LODs in src/assets/veh (+veh_meta.json). lights: COLOR_0 normalized, _MAT=(intensity/3, flash/2)
- GOTCHA: R.setupMat (CSM) REPLACES onBeforeCompile: call it BEFORE addPatch
- colours sampled (refs/, Commons CC-BY/BY-SA, refs/refs.json): taxi #ebaa40 -> paint #eda634; NYPD blue #1d3f72; MTA band #213858, body #e0e9eb, blue livery #284b79 (40% of buses)
- vehicles in game working (vehmodels.js + npc.js pools); dbg/veh.html = contact sheet page (types=,lod=,yaw=,cam=)
- truck now = tevy ambulance rebaked (livery desat, beacons/screen dropped, lampMaxY 2.15, snapN) — box-truck_3da no longer shipped
- ride test tools/scen/v4ride.json OK (truck 19 m, sedan 9.6 m carried; parked block ok). NB scenario needs APP.sim warmup (first update re-streams all vehicles) + hero vel = car vel
- CREDITS v4 vehicle + refs section written (tevy models CC0 1.0 per README)
- PUBLISHED WIP gh b7b275a (deploy: rm site/assets_src symlinks; cp site/{assets,js,dbg,vendor,index.html}, src (minus assets), tools, md)
- NEXT: people (retarget tevy ppl -> UAL skeleton), then shots/mp4/mem, here.now
- DEPLOY GOTCHA: site/assets_src symlinks recreated for dbg; deploy copies only assets,js,dbg,vendor,index.html
- PEOPLE DONE: tools/ppl_build.mjs (pose src rig to UAL T-pose, UAL skeleton w/ src proportions, weight remap by name). 10 variants: tevy casual/dogwalk/hiker + Grab3D woman/oldwoman/business/oldman/hoodie/man/doctor (female-athlete download kept failing)
  files src/assets/ppl/<id>.glb (textured; grab3d ~30k tris since UV seams block simplify), <id>_mid.glb (6k vc, lite peds), <id>_lod.glb (2.2k vc, crowd), <id>_{d,n}_{1024,512}.jpg, ppl_meta.json
  rig.js loads A['p_'+id] (+Lod); peds.js rewritten head: garment recolour shader (TINT_FRAG, palette k-means of crowd photos), crowd per variant bake. Hero keeps male.glb. female/hair/lod assets no longer loaded
  scen: v4p.json (close/side/mid), v4pc.json (close peds), v4hits.json (hit reactions OK)
- [x] lite mem (people+veh, before fixes): chk/mem_lite1.log: download 4.69 MB, ready 3.4 s, geo 20 MB, tex 7.7 MB (ETC1 est 9.6), heap 78.7 MB, no crash (v3: 4.44/20.5/14.3/65.7)
- 09:50 user review: fix list = (1) T-pose first frame (2) wall-glue pose looks T-pose; contact sheet 7 reactions (3) businessman black slab? (4) woman UV check mid/lod/1024 (5) truck = ambulance leftovers -> real box truck (6) vehicles vs refs
- 10:00-10:30 fixes: [x] T-pose first frame (initial weight=1 + mixer.update(0); v4tpose.json: 0 armUp at frame1, after promote x8, after restream) [x] 7 reactions posed (shots/v4/react_sheet.jpg) [x] slab = scene storefront pier/lamp pole (not model) [x] woman UVs clean (simplifyWithAttributes) [x] truck = tow-truck cab + procedural cargo box [x] taxi checker node dropped (blur smudge)
- 10:26 USER: "사람과 차를 좀더 고화질로" -> v4b HQ pass
  PEOPLE v4b: Microsoft Rocketbox (MIT, github microsoft/Microsoft-Rocketbox), 16 realistic adults (8F 8M: Business_F01-03, Female_Adult_01/04/11/13, Sports_F02, Business_M02/04/06, Delivery_M01, Male_Adult_04/06/08/12)
    tools/rb_get.py (download fbx+tga -> 3072x2048 atlas d/n/r/a, deletes tga) -> /tmp/fbx/FBX2glTF -> tools/rb_prep.mjs (1 prim, atlas uv; joints already Y-up +Z fwd: NO root rotation) -> ppl_build (Bip01 map, armDown 9deg)
    ids bf1 bf2 bf3 f01 f04 f11 f13 sf2 bm2 bm4 bm6 dm1 m04 m06 m08 m12; old v4a outputs moved to assets_src/ppl_v4a_built/ (not shipped)
    runtime: ultra d_2048(2304x1536)+n_1024, high d_1024+n_512, r_512 roughness, a_512 alphaTest DoubleSide; lite: 10 ids (LITE_IDS in rig.js), _mid vc
  VEH v4b: police = tevy suv + livery shader + procedural light bar/push bar (opts.police); sedan lod0 = family-sedan lod0 (134k tris); taxi checker dropped
  build.sh now copies src/dbg -> site/dbg (old site/dbg was stale!); favicon data: link added (the 404s were favicon + stale dbg page n_2048)
- 11:17 INTERRUPT: tools/scen/v4vid.json is ~96 frames at 20–340s/frame on SwiftShader. Killed PIDs 3668196/3668197. Do NOT record long videos. Stills only, then optional 8–12 frame mp4 AFTER publish.
- 11:17 review: Rocketbox people look much better (shots/v4/ppl4b_*). Still broken: rb_close1.jpg hands/arms through the back; react4b_chest_wall.jpg still T-pose arms-up; cars still stylized tevy (b2_taxi checker blur still visible, police SUV boxy). ppl NOT in deploy-repo. Next: fix people rig, upgrade cars, publish WIP with ppl, lite mem. No long Chrome awaits.

## 11:20–11:45 KST: wall-run removed, Shift climb, gravity, aim, mouse look, modern cars
- **Wall-run removed** (hero.js; backup /tmp/hero_prewall.js): no enterWall/stepWall/wall pose/wall jump, no sprint-into-wall or air-impact stick. Facade hits only bounce or slide ('wallhit' event, impact >6 m/s).
- **Shift climb** (mode 'climb'): only while Shift is held AND moving into a wall that rises more than 1.4 m above the feet. Body upright, facing the wall at .42 m, alternating hand/foot IK on the wall plane, up 1.7 m/s, sideways 1.1 m/s. Releasing Shift or moving away lets go (2.2 m/s off the wall), jump pushes off (n*7, y 6.5), mantles at the roof top. HUD shows '벽 오르기' only while climbing; '벽달리기' is gone. Zip that can't reach a roof (>70 m) gives 'noanchor', with no perch.
  - verified (tools/scen/v4climb.json, chk/climb2.log): Shift+W into a facade gives mode=climb, y 1.1 → 17.7 m. Stills chk/ws4_climb_side1.jpg and ws4_climb_back1.jpg (upright, hands on the wall; the feet hang a little rather than pressing in). No Shift + W into the wall: mode ground, dy 0.00 (chk/ws4_noshift1.jpg). Air impact at 16 m/s without Shift: modes air,ground only. Modes seen over the whole run: ground,climb,air,swing. 'wall' never appeared.
- **Gravity** g=9.81 by default on all tiers (?g= kept), drag .0018·v² (terminal ≈74 m/s). Jump v0 8.7/7.5 and zip launch vy 8.3, so jump/launch heights are close to before. The fall pose blends air→fall with -vy (k=(-vy-2)/12) and the fall clip speeds up with speed.
  - logged fits (vy slope; dy vs v0·t−g·t²/2):
    - let go of the Shift climb at 17.7 m: g_fit 9.614 over 1.77 s (−2.0%, drag), dy −16.05 vs −16.18 (−0.8%); vy −0.16 → −6.03 (0.6 s) → −11.99 (1.22 s) → −17.63 (1.82 s)
    - web released at the swing apex (y 31.7): g_fit 9.655 over 1.93 s (−1.6%), dy −14.63 vs −14.72 (−0.6%)
    - plain jump: g_fit 9.808 over 1.45 s (0.0%); vy 7.33 → 2.41 → −2.50 → −7.38
    - long-fall still: chk/ws4_fall1.jpg (released at 20.6 m, still at vy −9.1)
  - rope K=175 is unchanged (the swing still attaches and arcs; the pendulum period is longer under the real g).
- **Web aim**: findAnchor aims 20–50° left or right of the camera forward, alternating sides (prefers -lastSide), elevation 26–66°, rejecting anchors less than 6 m ahead (never behind). attach() uses the camera direction, and the rope arm = anchor side (the forced flip on chained swings was removed). The aim is blended .25 toward velocity only when moving and aligned.
  - tools/scen/v4aim.json → chk/aim4.log: attach1 LEFT 43°, elev 34°, 29.8 m ahead, rope from the left hand (hand→anchor dot .73 chase, .97 FP). Stills chk/ws4_aim2_chase1.jpg (= aim4) and chk/ws4_aim2_fp1.jpg.
  - right side (tools/scen/v4aimR.json, chk/aimR2.log): RIGHT, elev 34–36°, rope from the right hand (FP dot .98). Stills chk/ws4_aim6_chaseR.jpg and chk/ws4_aim6_fpR.jpg. That attach measured 14–16°, from the old .25 rad fallback offset, which is now removed (offsets .35–.87 rad = 20–50°).
  - Side choice: after the first web, take the side other than the last one unless its best anchor scores more than 12 below the other side's (e.g. only short buildings on that side). A 6-web chain up the avenue went L,L,L (right side only low buildings, scores −21 vs +1), then L,R,L,R once higher.
  - findAnchor now copies the raycast hit per side (defensive; raycast already returns fresh objects).
  - In findAnchor the side bonus is replaced by a per-side best plus that 12-point rule. lastSide starts at 0 (the first web takes the best side).
- Lite: the vehicle loader drops minivan/ev/pickup/taxi2 on lite (keeps the iPhone download as in v4b).
- **Mouse look** (t26u): main.js had one mouse path shared by chase + FPS: `cam.yaw/pitch -= movementX/Y * .0022`. It is now `MOUSE_LOOK = .0022*2/3 = .0014667` rad/px, with the new `?look=<rad/px>` override. The touch-drag look (.0055, not mouse), keyboard and the auto-follow are unchanged.
- **Resize fix**: guarded `post` in the resize handler (the lite PAGEERROR 'setSize').
- **Cars, modern pass** (tools/veh_build.mjs, tevy CC0): the old Crown-Vic-style yellow-taxi is retired. taxi = family-sedan (Camry-class) + a procedural slim roof sign (white housing, steady lit panels, no lettering). taxi2 = suv (RAV4-class) + sign (30% of taxis). New types: ev (electric-gt), minivan (family-minivan), pickup (pickup-truck). sedan bucket = sedan/ev/hatch/wagon, suv bucket = suv/minivan/pickup. Density: high cars 260→420, parked 36→56; ultra 300→520 and 44→72; lite unchanged (64/14). The non-step-city-bus was not used: it is built for left-side kerbs (doors on the wrong side for NYC).
- **Lite mem 4c** (chk/mem_lite4c.log, iPhone UA, after the resize guard + car changes): download 4.62 MB, ready 3.5 s, JS heap 78.2 MB, geo 20 MB, tex 7.7 MB (ETC1 est. 9.6), renderer RSS peak 560 MB, no crash, no PAGEERROR.
- **Grip (t27u): left hand, right hand or both hands.** hero.grip = 1 (L) / -1 (R) / 2 (both); wBoth blends the pose over ~0.1 s.
  - One hand: as before, alternating with the anchor side; the rope leaves that hand (hero.hand = lead hand).
  - Both hands on the same line: the lead hand on top and the other hand 0.14 m below it on the rope, in front of the chest; the rope still starts at the top hand, so it is one line, not split.
  - Auto rule (with hysteresis, no flicker), switching to both on any of: a yank after a long attach (>45 m, while reeling), tension >5.3 g or stretch >30% (both ≈ p90 of a normal swing) held for .12 s, or holding W to pump/reel. It returns to one hand ~.6 s after the load eases. The first version (2.4 g / 20%, an uncapped timer) gave 90–95% both hands; tuned from measured percentiles (tension/g p50 1.57, p90 5.34; stretch p50 .10, p90 .30). Manual: hold C (or E on top of the mouse swing) for both hands. Test hook: hero.forceGrip = 1 / -1 / 2.
  - Physics: two hands make the rope spring K ×1.12 and damping ×1.15, and raise swing air control from 4 to 5.2. g stays 9.81 and the rope still only pulls (rubber band).
  - verified (tools/scen/v4grip.json, v4gripclose.json, v4gripstats.json):
    - auto run of 8 chained swings / 900 frames: L 29%, R 40%, BOTH 31%, 11 grip switches.
    - forced grips: two-hand puts the second hand .04–.06 m from the rope line (on the rope); one-hand leaves the free hand ~.9 m off (balancing).
    - stills: shots/v4/ws4_grip1_L_chase.jpg, ws4_grip1_R_chase.jpg, ws4_grip1_both_chase.jpg, ws4_grip2_L_close.jpg, ws4_grip2_both_close.jpg, ws4_grip2_both_fp.jpg (FP turned 29° toward the rope so both fists and the line show), ws4_grip2_R_close.jpg (front view; the rope runs toward the camera and is cut off, so see R_chase).
    - ws4_grip1_both_fp.jpg (FP looking straight ahead) shows no hands: the anchor is 54° to the side, outside the FOV.
- Modern car sheets: shots/v4/veh5_modern_a.jpg (taxi sedan, taxi crossover, sedan, EV) and veh5_modern_b.jpg (crossover, minivan, pickup, police). These are tevy CC0 geometry with stylized baked PBR, not photoreal; plates are blank.
- **Published** 61e7787 → https://dentfixa.github.io/webswing3d/ (with assets/ppl, 158 files, plus LICENSE-Rocketbox-MIT.txt; no symlinks; deploy4.sh now copies all tools/scen/*.json).

## 12:00–12:40 KST: Shift climb pose rebuilt (t24 review: v4b stills read as dangling)
- Problem in v4b: the climb IK re-aimed hands and feet from the shoulders and hips every frame, so nothing was planted. The limbs floated with the body (fists in the air, a straight dangling leg). animate() also turned the hero toward his velocity once sideways speed passed 1 m/s, and a small backward lean leaked in from the air branch.
- New `climbPose()` (hero.js), a hold-based free-climb gait:
  - Each limb owns a world-space hold on the facade plane (y + position along the wall) and stays planted while the body rises.
  - Diagonal pairs (L hand + R foot, then R hand + L foot) re-grip in turn, never both pairs at once, so two opposite contacts always carry him. A moving limb travels on a short arc ≤6 cm off the wall over .3 s.
  - Hold ranges relative to the pelvis: hands +.52 → +.88 (shoulder to overhead), feet −.64 → −.32 (knees always bent); lateral ±.24 for hands and ±.17 for feet.
  - Paused (Shift held, no move): after .25 s he re-grips one pair at a time into a balanced 4-point rest (hands +.80/+.70, feet −.54/−.50).
  - Pose: body vertical (lean 0, yaw locked facing the wall), pelvis .30 m from the facade (was .42), chest pitched .05 toward the wall, head up.
    - Elbows bend down and out. Fingers point up the wall with the hands opened (finger bones slerped .8 toward the bind/open pose).
    - Knees bend out and into the wall. Toes are aimed into the facade (foot→ball toward −n and slightly down).
    - Hand targets sit .07 and foot targets .12 off the plane (bone centres), so skin touches without clipping.
  - Ladder pace is 1.0 m/s (was 1.7), sideways 1.1 m/s. The ClimbUp_1m clip is only used for the roof mantle; the base pose under the IK is idle.
- Unchanged: Shift is required to stick; releasing Shift or moving away lets go (no upward hop) and he falls at g; Space pushes off; mantle at the roof; no stick without Shift; zip never enters climb or wall mode.
- Re-grab cooldown: after a Space push-off or a let-go, climbCD=.35 s blocks re-entering the climb. The hero sits inside his collision radius at .30 m, so before this fix Space + held Shift/W re-grabbed on the next substep and zeroed the push (found by the regression scenario).
- Verification (tools/scen/v4climb3.json → chk/climb6.log; stills shots/v4/ws4_climb6_{side,back,34,pause34,pauseside}.jpg, mid-climb at y≈11.9 m, pause at 14.1 m):
  - measured from bones, not IK targets: planted limbs' distance to the facade plane over 2 s of climbing: hands ≤1.4 cm, feet ≤2.7 cm; 53% of limb-frames planted (one diagonal pair on the wall while the other moves). Paused: all four planted (−.03…−.01 m). Pelvis .30 m; facing dot 1.00.
  - Earlier iterations kept for reference: ws4_climb3_* (feet straighter, fists, 6 cm clipping), ws4_climb4_* (foot dangling below the sill mid-step), ws4_climb5_* (frog-splayed knee in the pause).
  - regression (tools/scen/v4climbreg.json → chk/climbreg2.log):
    - release Shift at 9.3 m: vy −0.16 right after (no hop), g_fit 9.71, dy −0.2% vs free fall
    - Space push-off: 1.52 m off the wall after 10 frames, vel.n 5.8, vy 4.7
    - climbed to the 20.5 m roof and ended standing on it
    - zip modes zip,air,ground; no 'wall' mode anywhere
    - no Shift: ground dy 0 in chk/climbreg.log (the climbreg2 run of that line started on the roof after the mantle, so it walked off the edge; test artifact); air impact gives air,ground
- Remaining pose limits: window trims/sills protrude from the facade box but the holds use the flat box plane, so feet or knees can rest on or overlap a sill or lintel (it reads as perching, e.g. ws4_climb6_pause34). Hands are opened by blending to the bind pose (no real grip shapes). The moving limb's arc is a simple 6 cm lift.

## t28 — "black boxes in dense traffic" + web aim higher/forward (12:18–12:50 KST)

### Black boxes
- **Not reproduced visually.** Checked:
  - static ultra street cam at the densest cluster (22–25 cars in 25 m), 6 frames, scene scan: no stray meshes, ~100k instances, 0 bad matrices (chk/ws4_blk1_f0–f5.jpg);
  - moving chase cam, ultra golden hour, hero flying over a 22-car cluster, 8 frames + a dark-blob detector (luma<14): every dark blob traced to the hero suit, a bus rear window, or tyres (chk/ws4_blk5_f0–f6.jpg, chk/ws4_blk5_f6_zoom.jpg);
  - lod1 and lod2 model sheets for all 13 types: no black parts (chk/blk_lod1_all.jpg, chk/blk_lod2_all.jpg);
  - police light bar "off" state (×0.04): renders dim red/blue, not black (chk/blk_police_before2/3.jpg) — ruled out;
  - instance pools: counts clamped to cap, no stale slots.
- **Code-level cause found and fixed:**
  - far cars (lod2, >70 m) cast **no shadow at all**, while lod0/1 cars did, so a car's (box-shaped, long at golden hour) shadow popped on/off each time it crossed 70 m — the most plausible "black box appears then disappears";
  - fix: one InstancedMesh of body-sized boxes per frame for lod2 cars, on **render layer 1** (only the CSM/sun shadow cameras enable layer 1, so the boxes cast shadows but are never drawn on screen, in GTAO or in the wet mirror);
  - not on lite.
  - Before/after: shots/v4/ws4_blk4_before.jpg / ws4_blk4_after.jpg (identical on screen = proxies invisible; the shadows are faint in that light so the stills don't show the pop itself).
- If the user still sees boxes, ask for a screenshot + quality (?q=) + time of day.

### Web aim (findAnchor rewrite)
- Primary cone: yaw 5–20° alternating L/R from camera forward, elevation 40–69° (ideal 54°), hit ≥6 m above hero, ≥10 m rope, ≥8 m forward; fallback 24–33° yaw with penalty.
- Measured (q=high, tools/scen/v4aim7.json), 8 attaches:
  - yaw L20 R11 L20 R16 R20 R16 R12 R13°;
  - elevation from hero 40–55°;
  - +44…+56° above the camera look;
  - 40–93 m above head, 33–105 m forward;
  - ndc x −0.34…+0.23 (centre), ndc y 0.89–1.6 (top edge / just above the frame).
  - The rope leaves the hand and exits the top-centre of the screen.
- Stills: shots/v4/ws4_aim7_{L_chase,L_fp,R_chase,R_fp}.jpg

## t29 — Shift climb: stay on after releasing Shift (12:20 KST, overrides "release = drop")
- Shift + move into wall grabs; releasing Shift keeps mode=climb.
- W/S up/down 1.0 m/s, A/D sideways 1.1 m/s, no input = paused with 4 holds on the wall.
- Space = push off (v = 7 m/s out, 6.5 up) → air, 0.35 s re-grab cooldown.
- Climbing down to the street steps off to ground. Never grabs without Shift. Mantle at the roof edge.
- Log (tools/scen/v4climb7.json, chk/climb7.log):
  - attach y=1.64 → Shift released, W 5 s → mode=climb y=6.64;
  - S 2 s dy=−2.00;
  - D 1.5 s dlat=1.65 m;
  - pause: limbs −0.03…+0.03 m from wall;
  - Space → air, g_fit 9.77 (1.1%);
  - no Shift: mode=ground dy=0;
  - climb to top → ground on roof y=20.5.
- Stills: shots/v4/ws4_climb7_noshift_climbing.jpg, ws4_climb7_paused.jpg.
- Leftover: facade cornice bands stick out past the climb plane and cut through the legs (visible in the paused still).
- Help/README/HUD updated: "Shift로 잡기, Shift 떼도 매달림, WASD 이동, Space 떨어지기".

## t30 — the real black box (12:51 KST, user screenshot shots/v4/user_blackbox_qhigh.png, q=high and ultra, desktop only)
- The t28 "70 m far-car shadow" diagnosis was **wrong**. The screenshot shows a screen-aligned, stepped black rectangle (edges vertical/horizontal, lower step at exactly half the width). That is the footprint of a **NaN pixel smeared by UnrealBloom's mip chain** (1/2…1/32 res blurs), not a 3D object. Bloom is on for high and ultra only (not lite), which matches.
- **NaN source found:** the instanced **crowd** mesh (sidewalk people, peds.js; one variant, 1132 verts) had **37 vertices with zero normals**.
  - Skinning keeps a zero normal at zero; desktop GPUs return NaN for normalize(0), so those triangles shade NaN (and write NaN into GTAO's normal buffer).
  - The crowd stands right beside traffic.
  - SwiftShader returns 0 instead and flushes NaN on half-float writes, so the black block itself cannot be reproduced on the box. An injected NaN pixel also stayed invisible there.
- **Fixes:**
  1. Crowd zero normals are replaced with (0,1,0) at load, and the crowd vertex shader guards objectNormal (also covers zero skin weights). A scan of all scene geometries now finds 0 zero/NaN normals and 0 bad positions (high: 190 geos, ultra: 255; crowd 17,793 verts, 0 zero skin weights).
  2. A new post pass ("Sanitize", post.js) runs after RenderPass/GTAO, before shafts + bloom. It replaces NaN with 0 and ±Inf/over-range with ≤256, testing the raw float bits so drivers cannot optimise it away. Any future NaN can then only ever cost a single pixel, never a block. An injected Inf pixel without the guard gave a huge white flare (ws4_bb_*_before_inf.jpg); with the guard it was normal.
- The t28 shadow proxy stays. It is on layer 1, the main camera mask is the default (layer 0 only), the mirror camera copies that mask, and GTAO uses the main camera, so it is never in any colour buffer.
- Stills:
  - shots/v4/ws4_bb_high_after_street.jpg, ws4_bb_ultra_clean.jpg (street level next to bus/taxi, after the fix);
  - injection pairs ws4_bb_{high,ultra}_{before,after}_{inf,nan}.jpg.
- Lite was not investigated (user: desktop only).

## t31/t32 — web speed includes the hero's velocity
- The web is now a projectile: v_tip = u*220 m/s + v_hero (?webv= overrides 220). u is solved (intercept quadratic) so the tip lands on the chosen anchor. The swing attaches only when the tip arrives (0.24–0.5 s); before, physics attached instantly while the visual lerped from the moving hand.
- findAnchor's "ahead" test is now measured from where the hero will be 0.3 s later.
- Measured (q=high, tools/scen/v4web1.json + v4web2.json, hero at 25/32/40 m/s):
  - |v_tip| = 238 / 244 / 248 m/s;
  - hand→tip horizontal angle vs velocity 12–27° the whole flight, tip 2→48 m ahead of the hand along v;
  - at attach the anchor was 65.0 / 76.2 / 68.8 m ahead, 69–81 m up, 20–32 m to the side (elevation 44–47°).
- Stills at 35 m/s mid-flight: shots/v4/ws4_web1_chase_35.jpg, ws4_web1_fp_35.jpg.

## t36 — cars don't pass through cars, people don't pass through people (15:00 KST)

### Cause
- **Cars:**
  - only reacted to the single car ahead in their own lane list;
  - turning cars were removed from all lane lists (invisible to everyone for the whole turn);
  - crossing lanes at junctions ignored each other;
  - lane wrap-around and streaming respawns teleported cars without checking the spot;
  - braking was capped (follower overshoot);
  - hit cars slid sideways freely.
- **People:** sidewalk walkers follow fixed rectangular loops (random inset, random direction) with no awareness of each other. Also, standing skinned peds were never positioned and sat stacked at the world origin.

### Changes (npc.js, peds.js)
- **Vehicles:**
  1. Forward sensor: every moving/turning car brakes for any vehicle footprint in a corridor ahead (width W/2+0.35 m, length up to braking distance, ≤30 m), any lane/turning/crossing; parked cars are off-path and ignored. It is staggered every other frame.
  2. Hard pass after all motion: any pair of oriented L×W boxes overlapping >2 cm is resolved by rolling the mover back to its previous frame state. Pre-existing overlaps are pushed apart persistently (lane cars along their lane, turning cars back along their curve).
  3. Free-spot checks before spawn, lane wrap and streaming respawn.
  4. "Don't block the box": no entering a junction on green without room past it.
  5. Turns only when the exit spot is free (otherwise straight on).
  6. Mutual standoff tie-break.
  7. Gridlock relief: a car stuck >12 s that the player cannot see (>60 m away or behind the camera) is re-streamed to a free off-screen spot (~4–5 per second on high).
- **People:** every walker keeps a small offset from its loop.
  - Anticipation: sidestep anyone within 2.2 m ahead (oncoming → same-hand pass), slow down behind slower walkers and standing people, ease back to the loop when clear (offset ≤1.2 m).
  - Hard separation keeps every pair ≥0.6 m apart (standing/reacting people are heavy obstacles).
  - Covers the GPU crowd and the skinned peds; standing skinned peds are now placed on their path.

### Measured (q=high unless noted, 1-second samples, independent OBB / distance checks)
- **Before** (live 3d04a7e): overlapping car pairs avg 45, max 85 per sample, worst penetration 6.87 m (a turning bus through a bus); over 120 s overlaps climbed to 330 pairs. People: 24 pairs <0.5 m, min distance 0.00 m, plus 66 skinned peds stacked at the origin.
- **After:**
  - 0 car pairs >5 cm in 130 s (high and ultra); exact all-pairs check in a jam: 0 pairs >2 cm, max 0.020 m (contact tolerance).
  - People: 0 pairs <0.5 m, min centre distance 0.60 m (560 high / 760 ultra).
- **Flow** (share of driving cars moving, mean speed):
  - before 54–76%, ~5 m/s (cars drove through each other);
  - after 35–58%, ~2–2.9 m/s, stable over 120 s; 3 (high) / 12 (ultra) cars stuck >30 s at 120 s, all near the camera where relief is off.
  - A first version without junction rules/relief gridlocked to 0% within 90 s.
- **CPU sim cost:** 1.52 → 3.18 ms/frame (high), 1.85 → 4.02 ms (ultra), headless on the box.
- **Stills:**
  - before: shots/v4/ws4_coll_before_veh.jpg (bus through bus), ws4_coll_before_ped2.jpg (two people merged);
  - after: ws4_coll_after2_jam_high.jpg, ws4_coll_after_jam_high.jpg, ws4_coll_after_jam_ultra.jpg, ws4_coll_after_crowd_high.jpg, ws4_coll_after_crowd_ultra.jpg.
- **Smoke:** web attach 25/32/40 m/s unchanged (65/76/69 m ahead); climb log unchanged (Shift attach, stays on, W/S/D, Space g_fit 9.77, no-Shift no grab, mantle 20.5).

## t37 — web hit point = on-screen crosshair (2026-11-30 KST)
- **Before:** `findAnchor(aim,.3)` searched a cone 5–20° yaw / 40–69° up around a point ahead of the hero's predicted position, so the web landed beside or above the crosshair, not on it.
- **Now:** `hero.crossHit()` is called when the web fires.
  - It casts the camera's centre ray, which is exactly where the `#cross` div sits at 50%/50%. main.js passes `camera.getWorldPosition/Direction` into `hero.aimO/aimD` every frame.
  - The ray starts at the hero's depth along the ray, so it never hits the hero's own body or anything between the camera and the hero.
  - It takes the first building hit within 180 m. Hits closer than 2.5 m to the hero don't count.
  - The tip flies on the t31 intercept (220 m/s plus hero velocity) to that exact point; the swing attaches there with `attach(...,preset)`. The hand and side still follow the hero's right vector.
- **Miss:** with no building in range there is no attach. A visual web flies 60 m along the ray, the 'webmiss' event fires, and a toast shows "크로스헤어를 건물에 맞춰 웹을 쏘세요". There is no side or behind fallback, because a fallback would contradict "the crosshair decides".
- **Crosshair** turns red (`lock`) only when crossHit() is valid (checked every 3rd frame).
- **Fixed at fire time (not tracking):** the point is locked when you fire. Buildings are static, so the tip lands where the crosshair was when fired. Tracking would make the anchor slide across the facade during the 0.2–0.5 s flight.
- **Measured** (chk/cross1.log, q=high 800×500):
  - The web target matched the crosshair hit at 0.000 m in every case.
  - The anchor at land was 0.050 m from the hit, which is the deliberate normal offset.
  - Screen offset of the anchor at land, from the crosshair: chase standing 0,−4 px; chase 25 m/s −2,11; chase 40 m/s 2,9; FPS (moving ~49 m/s) 0,16; FPS 25 m/s −1,9.
  - This screen offset comes from the camera moving during the flight; at fire time the offset is ≤0.002 ndc.
  - 0–1° off the camera heading, always in front.
- **Miss test:** hero 420 m up, aiming level: ray hit none → webFly false, events ["webmiss"], crosshair not red (chk/cross_miss.log).
- **Stills:** shots/v4/ws4_cross_{chase_stand,chase_25,chase_40,fp_stand,fp_25}_{0aim,1mid,2land}.jpg. The `_xh.jpg` copies have the crosshair drawn at screen centre, because the DOM crosshair is not in the canvas grab. `_sheet.jpg` puts all three side by side.
- **Smoke:** no ped overlap >5 cm in 25 samples (chk/t37_coll.log); climb unchanged (g_fit 9.766, mantle 20.5; chk/t37_climb.log, shots ws4_t37smoke_climb_*); cars 0 overlapping pairs in 30 samples (max 0.02 m), people min 0.60 m apart (chk/t37_vcoll.log).
- **Known feel issues:**
  - In chase view the camera centres the hero just under the crosshair, so his body can cover the crosshair as the swing starts.
  - Aiming low gives a low anchor and a short swing.
  - Far hits (100+ m) take ~0.5 s to land.

## t40–t43 — web GRAB on people and vehicles + 패대기 (slam), mass matters (2026-11-30 KST)
- **Problem:** since t37 the crosshair only counted buildings, so a web aimed at a person or car just flew out ("웹만 나가는").
- **Crosshair ray:** `hero.crossHit()` now also asks `npcs.pick(..., cone 0)` (skinned peds, GPU crowd, every vehicle incl. parked/bus/taxi/wrecks; cheap reject before the per-car matrix inverse).
  - Whatever the ray meets first wins. A building is a swing exactly as t37. A person or car is a **grab**.
  - The crosshair is red on a building, red + orange ring on a person/car (`#cross.grab`). It's a miss only when nothing is in range.
- **Web flight:** same launch as t31/t37 (220 m/s + hero velocity, from the active hand), then it homes on the moving body point.
  - Measured: bound after 3–5 frames at 9–14 m; bind point 0–3 px from the crosshair at 800×500.
- **Controls:**
  - Hold LMB / E / 스윙 on a person or car: bound, and it stays bound while held. Release = let go; the target keeps its velocity (a throw).
  - While held, the web pulls the target toward a hold point on the crosshair line (reels in to 5 m for a person, 3.5 m + half length for a car). Look around = whip it on the line.
  - RMB / F / 웹 while held = **slam (패대기)**: 0.4 s lift over the hero, then 0.6 s down into the ground in front.
  - One web at a time: no building swing while something is bound. Release first.
- **Force model (src/js/grab.js):** one web-strength limit for everything.
  - SHIPPED (t44, grab8): tension ≤ F = **10 kN** standing; ×1.5 during a slam (15 kN). Airborne ×(1 + min(0.8, |v|/25)), never above Fmax = 22 kN. (The intermediate 6 kN version below was never published: it couldn't beat tyre friction, so cars didn't move.)
  - Cars feel the web like a rope: tension only along the line toward the hand (slack inside reel length), plus 30% of the sideways component (whip). A standing hero can't lift a car over his head; no standing yank flips one.
  - People are limited by arm speed (60 m/s², no extra push past 14 m/s), so they never get more than ~4–5 kN. The person slam is identical to the 6 kN grab6 run.
  - Arm-speed limit 60 m/s² for very light bodies (slam too), and the web stops adding speed to a body already above 14 m/s (vMax). Without vMax an open-air FPS person slam reached 33.8 m/s, lift 6.4 m, ground hit 31.6 m/s; that was too brutal.
  - So a = F/m. Masses (kg): hatch 1250, sedan 1500, taxi 1550, taxi2 1650, wagon 1600, ev 1800, police 1900, suv 2000, minivan 2100, pickup 2300, van 3000, truck 7500, bus 13000; person 75·scale³ (~70–90).
- **Vehicles:** rigid boxes (inertia from L/W/H) with 8 corner contacts on the ground.
  - Tyre friction is low along the car (0.35) and high sideways (0.85); body sliding is 0.55.
  - 55% of the web torque acts at the bind point and 45% goes through the centre of mass (the line wraps the body).
  - Collisions: buildings (push out, bounce). Other cars: mass-weighted separation + momentum exchange; a car that gets hit leaves traffic and skids. People under or in front are shoved out and knocked over.
  - Settled → 'wreck' (an obstacle for traffic). Wrecks go back to their parking spot or into traffic after 30 s once off-screen.
  - Nose/tail balancing is tipped over. `resolveVehicles` makes the non-physics car yield.
- **People:** point mass + body axis.
  - Poses: stand (tugged, leaning), drag (lying, pulled head-first), fly (dangling on the line, arms/legs flailing via IK), down (lying 2–4.5 s), getup (rises), then flee and walk back to the sidewalk loop (p.rx/p.rz decay).
  - They collide with buildings and car boxes (push out or land on the roof) and never end up inside a car.
  - An airborne body doesn't shove walkers below (peds.separate skip). On the ground, peds.separate keeps the 0.6 m minimum.
- **Fix after the first version (user t43):** the first version capped force at 30 kN (48 kN slam) but limited people by arm speed.
  - Result: a slammed taxi flew 11.8 m and somersaulted (tilt 180°) while a person moved 3.5 m. That's wrong.
  - Now there is a single 6 kN cap for every target. Comparable yank = 0.8 s hold, then a 1 s slam, standing hero (chk/grab4.log before, chk/grab5.log after; Δv toward hero / peak speed / lift / displacement / tilt):

| target | mass | BEFORE (30/48 kN) | AFTER (6/9.6 kN) |
|---|---|---|---|
| person | 72–83 kg | 10.9 m/s, lift 1.35 m*, 3.5 m, hits ground 8.6 m/s, down then up | open air (grab6): 11.0–12.1 m/s, peak 14.1 m/s (vMax), lift 3.3–3.8 m, 6.9–8.2 m, hits ground 15.8–15.9 m/s, down → getup |
| taxi2 (grab6) | 1650 kg | — | 1.8–2.2 m/s, lift 0, 0.2 m, tilt 0° |
| SUV (grab6) | 2000 kg | — | 0.6 m/s, lift 0, 0.3 m, tilt 0° |
| taxi | 1550 kg | 14.1 m/s, lift 2.81 m, 11.8 m, tilt 180° TUMBLE | 1.5 m/s, lift 0, 1.1 m skid, tilt 0° |
| SUV | 2000–2300 kg | 11.6 m/s, lift 1.75 m, 10.7 m, tilt 54° | 0.7 m/s, lift 0, 0.3 m, tilt 0° |
| van | 3000 kg | 8.2 m/s, lift 0.43 m, 6.9 m | 0.3 m/s, 0.1 m |
| box truck | 7500 kg | (moving target, not comparable) | 0 m/s, 0.0 m |
| bus | 13000 kg | 0.3 m/s, 0.1 m | 0 m/s (rocks on suspension), 0.0 m |

  - *BEFORE person lift was capped by a shop awning over that spot. grab6 (chk/grab6.log) is the open-air rerun after vMax. Pickup 2300 kg sits between SUV and van (same F, a = F/m; 6 kN/2300 kg = 2.6 m/s² < tyre friction, so it barely creeps).
  - Stills: shots/v4/ws4_grab6_{person,taxi,suv}_* (+ _sheet), bus: ws4_grab5_bus_*. Don't use ws4_grab4_* (taxi tumble = pre-fix).
  - Fast swing (hero leaving at 30 m/s, airborne): taxi 2.1 m/s / 2.1 m skid, no lift; the hero is slowed 30 → 15 m/s by the line.
- **Overlap during/after slams:** car pairs >5 cm: 0 in every sample; people inside cars: 0; ped minimum centre distance 0.58–0.60 m (separation radius 0.6, same as before t40).

### t44 — shipped grab tuning (F 10 kN / slam 15 kN / Fmax 22 kN, cars on a rope) (2026-11-30 KST)
- Why: at 6 kN a 1.5 t taxi can't beat tyre friction (μg ≈ 3.4 m/s² along the car), so cars barely moved (0.1–0.3 m). 30 kN (grab4) flung a taxi 11.8 m with a somersault. 10 kN is the middle ground; a = F/m with friction makes heavy cars much harder.
- Standing comparable yank (0.8 s hold + 1 s slam), chk/grab8a/8b/8.log:

| target | mass | grab4 (30/48 kN) | grab5/6/7 (6/9.6 kN) | SHIPPED grab8 (10/15 kN) |
|---|---|---|---|---|
| person | 69–83 kg | 10.9 m/s, lift 1.35 m (awning) | lift 3.8 m, ground hit 15.9 m/s, down → getup | same: lift 3.79 m, peak 15.9 m/s, ground hit 15.8 m/s, down, then getup |
| hatch | 1250 kg | — | — | 7.4 m skid, Δv 7.5, lift 0, tilt 1° |
| taxi2 (rolling 1.6 m/s away in traffic) | 1650 kg | 14.1 m/s, 11.8 m, tilt 180° TUMBLE | 0.2 m | 1.7–1.8 m (stopped, then pulled back), Δv 4.0, lift 0.06 m, tilt 2° |
| taxi | 1550 kg | — | 1.1 m | 5.0 m at 13/18 kN test; not re-run standing at 10 kN |
| SUV | 2000 kg | 10.7 m, tilt 54° (2300 kg) | 0.3 m | 3.3–3.4 m, Δv 3.3, lift 0 |
| pickup | 2300 kg | — | 0.2 m | 2.2 m, lift 0 |
| van | 3000 kg | 6.9 m | 0.1 m | 0.8 m |
| box truck | 7500 kg | — | 0 | 0.1 m |
| bus | 13000 kg | 0.1 m | 0 | 0.1–0.3 m (the 0.3 m bus was already rolling; web adds ~0) |

- Air yank (hero leaving at 30 m/s): taxi 1550 kg 8.2 m skid, Δv 8.4, no lift, no tumble; SUV 4.7 m; bus 0.1 m. Hero slowed 30 → 13–14 m/s.
- Overlap: car pairs >5 cm 0, people inside cars 0, ped minimum centre distance 0.59–0.72 m in every sample.
- Smoke (chk/grab8_cross.log, grab8_climb.log): building crosshair swing anchor 0.05 m from the crosshair hit, 4–16 px on screen (same as t37/t40). Climb g_fit 9.766, mantle to roof 20.5.
- Stills: shots/v4/ws4_grab8_person_{0aim,1hold_side,2lift_side,3slam_side,4down_side}, ws4_grab8_taxi_{0aim,1hold_side,2yank_side,4after_side}, ws4_grab8_suv_*, ws4_grab8_bus_*, smoke ws4_grab8smoke_*.
- Caveat: the standing taxi still/measure was a taxi2 already driving away, so it moved only ~2 m (less than the parked SUV). A parked light car skids 5–7 m.


### t45 — car pull-in + heave throw (user t44u: "차를 주욱 끌고와서 모션을 통해 6-10m 던지고 싶어") (2026-12-01 KST)
- Pull-in: while held, a car is reeled toward the hero at up to 5 m/s (speed-controlled, eases off near the hero; the line can also brake it so it stops in front). Web pull cap for cars is Fpull = 16 kN (×air bonus, ≤22 kN). The grabbed car's tyres scrub (μ 0.30 along / 0.60 sideways) while dragged. The whip part is horizontal only now.
- Throw (RMB / F / 웹 on a car): 0.3 s wind-up (the hero checks the car's slide), then a 0.35 s heave through the centre of mass along the camera's horizontal aim, 15° up, F = 36 kN × sqrt(m/1650) (×up to 1.3 when the hero moves fast in the air), capped at 11 m/s; then the web lets go. The force grows with √m (he braces harder), so Δv ~ m^-0.5 minus tyre friction: heavier is much shorter. People keep the old lift-and-smash slam.
- Hero motion: faces the target on the ground; while holding: braced stance (lead foot forward), leans back, both hands hauling on the line. Wind-up: twists away, hands to the far hip. Heave: twists through, lunges forward, both arms whip out and up. Camera shake on release.
- Measured (chk/grab9a2.log; 1.2 s pull, then throw, settle 2.5 s): taxi2 1650 kg pull-in 1.6 m (it was rolling away) → throw 8.2 m (6.9 m/s, lift 0.02 m, tilt 0°); hatch 1250 kg pull-in 4.9 m → 10.5 m (7.9 m/s); SUV 2000 kg 4.3 m → 5.5 m; pickup 2300 kg 3.8 m → 4.3 m. Car overlaps >5 cm 0, people inside cars 0, ped minimum distance 0.60–0.70 m.
- Not measured in this pass (shipped on request): van, truck, bus, person slam. Expected from the formula: van ~3 m, truck ~1 m, bus ~0.5 m. No new stills.

### t46 — 5x map: apartment districts + big park with web-swingable trees; X = slam/throw key (2026-12-01 KST)
- **Map size:** high/ultra 22 avenues x 48 streets = 3590 m x 3677 m = 13.20 km² (was 10 x 22 = 1550 m x 1649 m = 2.56 km²) → **5.16x**. Lite 12 x 26 = 1890 m x 1961 m (was 870 m x 869 m) → 4.9x. The grid is laid out so the old map keeps exactly its coordinates: the old blocks are the downtown core (index offset +6/+13 high, +3/+7 lite). The traffic/crowd core and spawn are unchanged.
- **Apartment districts:** every block outside the old map and the park (766 blocks, ~7 100 buildings on high), using their own RNG so downtown is byte-identical. Three block styles: brick/pre-war walk-up rows (5–12 floors) with fire-escape/cornice detail; courtyard mid-rise rings (8–14 floors, open court); 2–3 modern towers (16–31 floors) on a plaza, with balcony bands every 2 floors. Warm palettes: brick, terracotta, beige, sandstone, concrete. Water towers on 30% of eligible roofs.
- **Big park** (high: blocks i 9–13, j 4–12 = x −240…410, z −1511…−907, i.e. ~650 m x 600 m, ~0.9 km north of spawn; lite: x −240…240, z −809…−517): one lawn slab over its inner streets (groundY 0.32), loop + cross paths and a north–south mall, a pond with stone rim, a plaza with fountain, an open meadow, 186 benches, 97 lamps. Signals inside it are parked off-map (npc signal indexing unchanged). No traffic inside. Pedestrians do not walk in it yet.
- **Park trees:** 670 (lite 148), 18 m minimum spacing, their own geometry (13.5 m trunk, 9 leaf clusters + 220 leaf cards, ~20–27 m tall). Each tree adds a trunk collider and a canopy-core collider (≈8.4–11.4 m wide, ~12–21 m up) to city.boxes. So hero.crossHit / the swing web treat trees like buildings: the crosshair is red on them, and the anchor is exactly the crosshair hit.
- **Verified (chk/map5.log, map5b.log):** tree swing from the lawn, crosshair→anchor 0.07 m, in swing after 12 frames, 26.9 m/s at the bottom; release, then tree-to-tree from the air, 0.40 m, 5 frames; landing on the lawn (groundY 0.32). Downtown building swing 0.05 m. Sedan pull-in 4.7 m + throw 8.6 m (another run: 6.4 m). Car overlaps >5 cm 0. People inside cars 0 after settling (1 counted in the frame right after a throw). Ped minimum distance 0.56–0.75 m.
- **Performance (SwiftShader, so only relative):** buildings/props split into 400 m chunks (200 meshes) for frustum + shadow-cascade culling. Street trees capped at 2400 (sorted nearest-the-core first), lamps 2600. Triangles/frame incl. shadow passes: overview 46.5 M, apartment street 45.8 M, park 49.7 M (77 M before chunking). Build 2.05 s (was ~1.0 s). City verts 5.2 M (was 1.4 M). Lite: build 0.99 s, 1.33 M verts.
- **Keys (t46u "f가 너무 겹쳐서"):** before, F/right-click meant both "web shot" and "slam", and a press while the grab web was still flying became a web shot. Now: **F = web shot only** (ignored while something is held or the grab web is in flight). **X = slam/throw only** (buffered 0.5 s, so a press before the bind fires on bind). Right-click / 웹 button = slam while holding or while the grab web flies, otherwise a web shot. Verified: X pressed with the grab web in flight → throw started 3 frames after bind; F during the grab fired no stray web.
- Stills: shots/v4/ws4_map5_1_overview.jpg, ws4_map5_2_apartments.jpg, ws4_map5_3_park.jpg, ws4_map5_4_treeswing.jpg (+ _xh with the crosshair drawn at screen centre).


## t48 — car 패대기 = lift + hurl (KST 2026-12-01)
- grab.js `throwForce`: LIFT phase (G.wind 0.5 s) springs the car toward its start point + up to 1.2 m toward the hero + hL = clamp(3.0·(1650/m)^2.2, 0, 3.5) m. ω = 8, damping 1.8ω, gravity compensated. Force capped at 36 kN·(m/1650)^0.5 and applied through the COM (no flip torque).
  HURL phase (G.heave 0.3 s): velocity target = horizontal camera aim at hurl start × 10·(1650/m)^0.9, vy −1. Force capped at 1.4·Fc. Auto-release at 0.8 s.
- Scripted attitude during the throw (nose up while lifting, nose down while hurling); extra spin damping on airborne thrown cars, so no endless tumbling.
- Vehicle ground-impact event (airT > 0.12 s, vy < −2.5) → camera shake.
- hero.js: vehicle grab pose holds the car overhead, then snaps down-forward.
- Measured (standing, after a 1 s pull):

| Target | Peak lift | Throw | Other |
|---|---|---|---|
| Sedan 1500 kg | 2.33 m | 7.5 m | dir +1.00, rests 0° |
| Hatch 1250 kg, camera turned 180° | 2.67 m | 16.1 m from its lift point | dir −1.00, goes over the hero, rests 5° |
| SUV 2000 kg | 1.44 m | 5.8 m | |
| Van 3000 kg | 0.69 m | 2.3 m | |
| Bus 13000 kg | 0.32 m | 0.8 m | |

  Overlap >5 cm: 0. Person slam untouched.

## t50 — rooftop black glitch
- Not reproducible on SwiftShader: 0–0.5% near-black pixels on downtown tall/mid and apartment roofs, AO on or off, camera turned.
- Hardening:
  (1) chase camera keeps 0.5 m clearance from city boxes (bulkheads, water towers and parapets could fill the view with dark slabs);
  (2) camera.near 0.25 in chase view (0.1 in first person) to improve depth precision for GTAO and shadows at far = 4800;
  (3) tar and glass-tower roof albedo raised from ~0.05–0.13 to 0.16–0.28.
