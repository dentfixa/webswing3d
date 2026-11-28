# WEB RUNNER v3 notes (resume file)
Start 2026-11-29 01:55 KST. Backup of v2 source: src_v2_backup/
Plan / status:
- [ ] 4 vehicle OBB colliders: stand/ride on cars, no pass-through
- [ ] 3 vertical traversal: roof-edge anchors, tall props (cranes, billboards, el-rail), web-zip (Q), wall-run/climb, launch boost
- [ ] 2 NPC hit reactions: head/chest/arm/legs/back + direction; crowd promote reliable
- [ ] 1 hero: Quaternius UAL CC0 rig + anims (assets_src/), suit shader, swing pose layer, IK rope hand
- [ ] 5 NPC/cars realism: UAL mannequin NPCs w/ clothing shader + VAT crowd; procedural cars w/ real proportions, rotating wheels, chrome; NYPD, MTA bus, box truck
- [ ] shots/mp4, iPhone mem, publish (GitHub + here.now), CREDITS
Assets: WaviestSun/atelier-packs mirror (CC0, sha256 pinned): UAL1_Standard.glb, UAL2 zip, Universal Base Characters zip -> assets_src/

## Status 2026-11-29 (session 2)
- [x] 1 hero: rig + clips + swing IK layer (verified: renders, physics intact, tuck flip visible in shots/v3/a1.jpg)
- [x] 5 vehicles: vehgeo.js rewritten. Fixed sidePlate winding (sign>0 flip), and windshields now use profStrip, offset past the extrude bevel. Checked with src/dbg/cars.html (?types=&yaw=&cam=&dg=1 shows glass magenta).
- [x] crowd shader: was at 17 attributes (over the 16 limit). Colours are now packed into iCol (24-bit per float) and the hair flag folded into aPart==6.
- [ ] tests running: tools/scen/hr.json (contact sheet, shots/v3/hr) then tools/scen/trav.json (car ride/zip/swing heights)
- [x] CREDITS.md + README v3 section written (deploy-repo too)
- Gotcha: the Read tool caches images by path, so use a new filename for each check render.
- Gotcha: printing from shot.py under nohup is buffered, so use python3 -u.
- 02:45 published WIP: gh 0768236 + here.now silver-ponder-msz4 updated
- 03:15 verified: hr contact sheet (7 types, crowd ray hits promote), car ride truck/sedan (carried 18.7 m), parked SUV blocks (1.34 m), zip to 116 m with roof launch, swing anchor 111 m, video shots/v3/hero_motion_v3.mp4, iPhone lite: 4.44 MB download, ready 3.1 s, geo 20.5 MB, tex 14.3 MB, heap 65.7 MB.
- [x] items 1-5 done; final publish below
