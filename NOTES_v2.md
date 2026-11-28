# WEB RUNNER v2 progress notes (resume file)
Updated: 2026-11-28 16:55 KST

## DONE (in src/, built to site/ via ./build.sh)
- hero.js: spring-damper rubber rope (K/L, zeta, maxS hard stop w/ restitution, pre-stretch attach yank, reel, pump W/S),
  slingshot release (elastic energy -> boost), tuck somersault, chained swings (hold swing + tap jump, alternating hands),
  tension-driven body pose (lean, legs trail, knee tuck, rope-arm elbow pull), ground-clearance rope limit. events attach/bounce/snap/release.
- web.js: rope thins with stretch, transverse vibration standing waves, whip-back on release.
- main.js: quality tiers lite/high/ultra (GPU auto-detect, ?q=, G key, bQ button + localStorage), P.rope URL tunables,
  spring camera lag, shake, FOV punch, APP.sim() (no-render step), fog binding, wet render, shafts update. Ultra default time=golden.
- npc.js: instanced crowd w/ GPU gait (crowdVariants low-poly), promote crowd->skinned reserve ped on hit, flee,
  instanced vehicles per type x material, turning at intersections (Bezier), streaming of crowd/peds/cars around player.
  Counts: lite 14 peds+12 pool,160 crowd,64 cars+14 parked; high 40+30,520,260+36; ultra 40+30,720,300+44.
- fog.js (height fog + HG sun inscatter, global chunks), reflect.js (wet streets planar mirror), post.js (shafts, SMAA, grain, CA).
- vendor: SMAAPass.js + SMAAShader.js copied into site/vendor/three/addons.
- index.html: 화질 G button, help text updated. README.md rewritten for v2.
- Verified headless: physics log OK (stretch .2-.38, slack/catch, release boost ~16 m/s, chain attach), ultra renders (shots/u_test*.jpg), v2_street*.jpg.
- NOTE: APP.step(dt,1,false) still renders the last frame (slow ~3s+). Use APP.sim for no-render.

## IN PROGRESS
- swing video frames: tools/vid.py -> shots/swing_frames/f%04d.jpg (120 frames @24fps, 640x360, high). ~13s/frame.
  then: ffmpeg -> shots/swing_v2.mp4 + gif.

## TODO
- iPhone emu (lite) shot + memory/download (tools/mem.py tag --webswing-mem-probe), crowd street view, ultra wide shots, contact sheet v2.
- remove BIGQ console.warn? (harmless guard in city.js query)
- publish: copy site + src + README + .nojekyll into deploy-repo, git commit/push (dentfixa/webswing3d, Pages already enabled main /),
  here.now: publish.sh site with --slug silver-ponder-msz4 --claim-token from .herenow/state.json (or new anonymous publish).
- report.
- camera feed-forward fix applied 17:05; video restarted
- 17:35 added swing wall-avoidance assist (P.rope.assist=38, ?assist=); previewing /tmp/vprev; then full video
- 17:45 added lateral pull cancel (P.rope.lat=.6)
- 18:00 fixed lateral cancel to use swingDir (attach fwd), lat=.9; anchor scoring prefers along-street. Full video run started -> shots/swing_frames (then ffmpeg)
- 18:50 PUBLISHED v2: GitHub push b29b407 + here.now update silver-ponder-msz4
- 19:00 stills done: v2_ultra_street_wet, v2_ultra_wide_golden, v2_ultra_wide_high, v2_crowd_hit (crowd promote OK), v2_crowd_street
- 19:10 iPhone emu (lite): download 1.63 MB / 33 req, ready 2.8 s, no crash, geo 16.7 MB, tex ~6-8 MB, JS heap 50.7 MB, canvas 780x1688; swiftshader RSS renderer ~505 MB, gpu ~307 MB (software emulation). shots v2_iphone_ground/swing.jpg
- 19:12 contact_sheet_v2.jpg done; video bg run: 72f 18fps 540x304 -> shots/swing_frames (log /tmp/vid.log)
- 19:45 video done: shots/swing_v2.mp4, swing_v2.gif, swing_v2_strip.jpg
