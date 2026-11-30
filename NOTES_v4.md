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
