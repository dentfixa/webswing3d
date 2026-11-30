# WEB RUNNER: credits and licences

Every third-party asset used here is CC0 or MIT. Nothing comes from Mixamo or any paid source.

| Asset | Author | Licence | Used for |
|---|---|---|---|
| Universal Animation Library (Standard), parts 1 and 2 | Quaternius (quaternius.com) | CC0 1.0 | All body clips: idle, walk, jog, sprint, jump, fall, land, roll, hits, knockback, death, climb, ninja jump, slide, talking/phone idles |
| Universal Base Characters (Superhero Male/Female full body, hair meshes) | Quaternius | CC0 1.0 | Hero body (with an original procedural suit shader) and all NPC bodies and hair |
| three.js r170 (core, GLTFLoader, SkeletonUtils, post-processing, CSM, RoomEnvironment) | three.js authors | MIT | Engine |

- Source of the Quaternius files: the WaviestSun/atelier-packs GitHub mirror (releases `characters-1` and `packs-2`), SHA-256 pinned in `tools/build_assets.mjs`. The originals are on quaternius.com and itch.io (CC0).
- The pipeline `tools/build_assets.mjs` (gltf-transform plus meshoptimizer) does five things:
  - resamples and prunes the clips;
  - strips scale and non-pelvis translation channels;
  - welds and simplifies the LOD bodies;
  - rebuilds the textures at 1024 and 512;
  - writes `site/assets/*.glb`.
- (v3, replaced in v4: see below) Vehicles were procedural (`src/js/vehgeo.js`), built from public dimensions:
  - Toyota Camry-class sedan: 4.88 × 1.84 m, wheelbase 2.82 m
  - NYC taxi, Camry-hybrid style
  - Ford Explorer-class SUV and NYPD interceptor: 5.05 × 2.0 m
  - Mercedes Sprinter high-roof van
  - Isuzu NPR-class cab-over box truck
  - New Flyer XD40-class MTA bus: 12.2 × 2.6 m
- Liveries are original approximations. There are no logos or trademarks.
- The hero "웹러너 / WEB RUNNER" is an original character. It has no Spider-Man name, logo or red/blue suit.
- Everything else (city, props, shaders, physics) is original code in this repository.


## v4 additions (2026-11-30)

### Vehicles (replacing the procedural cars of v3)

The vehicles ship as baked vertex-colour PBR. The best no-login CC0 source found was tevy; Sketchfab CC-BY cars need an account to download, so none are used.

The models are from tevy (https://tevy.dev, GitHub iruizsalinas/tevy). Its README says "Models: CC0 1.0. Website code: MIT."
`tools/veh_build.mjs` rebakes them:
- materials are baked into vertex colour, roughness and a material code; ambient occlusion is decoded from the KTX2 textures;
- the result is meshopt-compressed, with three LODs;
- wheels are split out so they can spin and steer;
- dimensions and the roof-height profile used by the hero colliders are measured from each mesh.

Liveries are original approximations: a yellow taxi, a white car with a blue band for police, and an MTA-style white bus with a blue band or an all-blue bus. They carry no logos, text or trademarks. The box truck is the tevy tow truck's closed cab and chassis plus an original procedural cargo box with ribs, a roll-up door and lights.

| Type | Model | Author | Licence | URL | SHA-256 of the source |
|---|---|---|---|---|---|
| sedan | tevy "family-sedan" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/family-sedan/v1/lod{0,1,2}.glb | lod0 `0f5f333d67d76db1d4d39d3e19a21313206a32b81573691d378fb5698cfb7671`<br>lod1 `888340c9d14c2076639f40a339c4fe10913bd6afa5897538cdb6f6d58c314681`<br>lod2 `5bc150a22f9363ab1551c773282bd5da286cad2534304e2b24f12fbbca1e9d38` |
| wagon | tevy "estate-car" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/estate-car/v1/lod{0,1,2}.glb | lod0 `38be587aa4fdebbabefa0cf290c2ac4bae14bbf08b65940dde8baea1b27d1f9e`<br>lod1 `d6ed2916ac9b4cbeff9876a5d1f94401a21a9f37f096372ae88b505260fe3fb2`<br>lod2 `dcbad162328214b8939061e020aaf3dac35b3100724e18e360155450b84514c2` |
| hatch | tevy "hatchback" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/hatchback/v1/lod{0,1,2}.glb | lod0 `cda4c23764d292b6feb2e33e386da1cfdff3e2dee831eebb071d7b5c9f1f4009`<br>lod1 `51816627382232b5d7f0582e2aaff6c5f63c482bd6c859e05022fa129ebdfce0`<br>lod2 `a313acc6600f7b0085875695ee477c39bbf8fa78c9c2d5127759a5ffc3252600` |
| taxi (Camry-class hybrid taxi: the family-sedan body painted taxi yellow plus a procedural slim roof sign with lit panels; no text or logos; replaces the v4a tevy "yellow-taxi") | tevy "family-sedan" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/family-sedan/v1/lod{0,1,2}.glb | lod0 `0f5f333d67d76db1d4d39d3e19a21313206a32b81573691d378fb5698cfb7671`<br>lod1 `888340c9d14c2076639f40a339c4fe10913bd6afa5897538cdb6f6d58c314681`<br>lod2 `5bc150a22f9363ab1551c773282bd5da286cad2534304e2b24f12fbbca1e9d38` |
| taxi2 (RAV4-class hybrid taxi: the suv body plus the same procedural roof sign) | tevy "suv" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/suv/v1/lod{0,1,2}.glb | lod0 `f18997c19ba8220f0870456eda66c788b48db29b221113ee75fc57dc56771e41`<br>lod1 `25b58b42925eb7b97cfdd6189b364573c6b951d35caed5ed925c7c02979ccbbc`<br>lod2 `58e1dd78021bd9d10c21980ae447b686d8a79cf9b01a0735bac79a8354b395e4` |
| suv | tevy "suv" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/suv/v1/lod{0,1,2}.glb | lod0 `f18997c19ba8220f0870456eda66c788b48db29b221113ee75fc57dc56771e41`<br>lod1 `25b58b42925eb7b97cfdd6189b364573c6b951d35caed5ed925c7c02979ccbbc`<br>lod2 `58e1dd78021bd9d10c21980ae447b686d8a79cf9b01a0735bac79a8354b395e4` |
| police (Explorer-class interceptor: the tevy "suv" body with an original white/blue livery shader, a procedural roof light bar and push bumper; no text or logos) | tevy "suv" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/suv/v1/lod{0,1,2}.glb | lod0 `f18997c19ba8220f0870456eda66c788b48db29b221113ee75fc57dc56771e41`<br>lod1 `25b58b42925eb7b97cfdd6189b364573c6b951d35caed5ed925c7c02979ccbbc`<br>lod2 `58e1dd78021bd9d10c21980ae447b686d8a79cf9b01a0735bac79a8354b395e4` |
| ev | tevy "electric-gt" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/electric-gt/v1/lod{0,1,2}.glb | lod0 `2e436afb1791544717627c2f2a2089292c2c804bacb494bddf5dd86f091533e8`<br>lod1 `3cc3e0028fb7fec0fd50f59715550a587cd67e609cb4b4fd9391734377aaec81`<br>lod2 `0a6ae1eb931161d7310bfaebaa1bab22948d28a3cdcdbb162e9917946440b837` |
| minivan | tevy "family-minivan" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/family-minivan/v1/lod{0,1,2}.glb | lod0 `8d53e73feee08b1f715190f0d957d2c28d74a9530f3309cd70fcc5eb53466400`<br>lod1 `843395a9f04a567d84936f64fec7f77658ebe99ec49ca2f4c18ddc32dda3e222`<br>lod2 `55861898a9d87666a904d6f039c0830b09fd355eddf151b38faa587d3a07df80` |
| pickup | tevy "pickup-truck" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/pickup-truck/v1/lod{0,1,2}.glb | lod0 `aad5d59ed3c8dc914a42957f7b40d031b04d69cf33921e41c7f24b6381024d89`<br>lod1 `d3d4a6692263e82a3a05beb10bde995849a488d8e14502a033567c493d912fb5`<br>lod2 `e7d540525cd730d5f92bd01298277823ae4e67a54cdaf2dffe7597649dc05fe0` |
| van | tevy "delivery-van" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/delivery-van/v1/lod{0,1,2}.glb | lod0 `1d76ab54664f2762964e80972229297078a1a3756e3d202e6b7cc020af08afab`<br>lod1 `5629d3762a3c91f007bcc592ee362e1ec77788714777a59449748aa0e73327b0`<br>lod2 `4c6d165e7ed863c8aabba89af2b8e38ac4ec9f0529e4ee0c362161e6bc6c7d79` |
| bus | tevy "city-bus" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/city-bus/v1/lod{0,1,2}.glb | lod0 `179db489f1b35c6413f08a676385f86d37478ae4089f204ece1c3fbfd009841c`<br>lod1 `b77c1ef7774139f916c35126565b2e91e8d99553b0090bdf01079bf9ed844bae`<br>lod2 `39a41f717064f7f98f7d06572ccde86bd83e349373057e88b8c80968690a827a` |
| truck (box truck: the tow truck's cab and chassis, with the wrecker bed, boom and beacons removed and a procedural aluminium cargo box added) | tevy "tow-truck" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/tow-truck/v1/lod{0,1,2}.glb | lod0 `31bd75f96144ca7cc96b380eaa4595a0fffdfd9fe926980f5cdb66efdc55732a`<br>lod1 `824f14b4c8be097e0338a5a4db058ec47f794862b503770ad469c66f34455e1b`<br>lod2 `19094c62dbaedae14ee86a9918267b1f278303dc9c32eea7fb3799a8ffd27f99` |

### People, v4b (shipped): Microsoft Rocketbox

These replace the stylised v4a set below. The source is https://github.com/microsoft/Microsoft-Rocketbox (MIT licence, "Copyright (c) 2020 Microsoft"). The full licence text ships next to the assets as `assets/ppl/LICENSE-Rocketbox-MIT.txt`.

They are realistic, rigged, clothed adults (3ds Max Biped rigs with 2048 px diffuse, normal and specular maps).

`tools/rb_get.py` downloads the FBX and TGA files from the repo and builds a 3072x2048 atlas: the body on the left, the head at the top right, and the hair/eyelash opacity cards at the bottom right.

FBX2glTF 0.9.7 (BSD) converts the FBX to glTF. `tools/rb_prep.mjs` merges the result into one skinned primitive.

`tools/ppl_build.mjs` then:
- maps Bip01 to the UAL bone names;
- retargets onto the UAL 65-bone skeleton;
- writes the textures: ultra diffuse 2304x1536 and normal 1152x768, high 1152x768 and 768x512, plus roughness (from specular) and alpha maps at 768x512;
- bakes the vertex-colour crowd and lite LODs, dropping the alpha cards.

Facial bones are folded into Head, so there are no facial animations. Hands use the UAL finger poses.

| Id | Model | Author | Licence | URL (FBX; textures in ../Textures/) | SHA-256 of the source FBX |
|---|---|---|---|---|---|
| bf1 | Microsoft Rocketbox "Business_Female_01" (Professions) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Female_01/Export/Business_Female_01.fbx | `7a13fa1e633d7718fe53bc5a26d96552fd271db7dd48a4fe3ab93f520df23fc2` |
| bf2 | Microsoft Rocketbox "Business_Female_02" (Professions) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Female_02/Export/Business_Female_02.fbx | `0819b017327f4293d522fea3f2dba94d1d8b2d408ec9253fb89f530523e24671` |
| bf3 | Microsoft Rocketbox "Business_Female_03" (Professions) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Female_03/Export/Business_Female_03.fbx | `5ed65d8591d7117adde33fb6896af98840a7cc52f21db298ae71a1e8ac0cd090` |
| f01 | Microsoft Rocketbox "Female_Adult_01" (Adults) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_01/Export/Female_Adult_01.fbx | `8cbaf86576004b96469bc80df123b97fef788f4a7bb3f3eaa616fcfaf55698a3` |
| f04 | Microsoft Rocketbox "Female_Adult_04" (Adults) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_04/Export/Female_Adult_04.fbx | `a1a0debc6851d0ffe2079b5743d3255ad115139ccd6f8c8fccfd52c49bef6dfd` |
| f11 | Microsoft Rocketbox "Female_Adult_11" (Adults) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_11/Export/Female_Adult_11.fbx | `713d79f1bf21e20e9c1e9ec4ed4d421c84c0466dfdeebf59d47af81b71b8ca88` |
| f13 | Microsoft Rocketbox "Female_Adult_13" (Adults) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Female_Adult_13/Export/Female_Adult_13.fbx | `cbfa41f09859179bba873d70bd075ce910d298fce8b2a74e4920049b33f0402b` |
| sf2 | Microsoft Rocketbox "Sports_Female_02" (Professions) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Sports_Female_02/Export/Sports_Female_02.fbx | `b96d9952e6e5d232ddd12e0ec844e371623d9922d03c73814299fd4dbc0a9710` |
| bm2 | Microsoft Rocketbox "Business_Male_02" (Professions) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_02/Export/Business_Male_02.fbx | `8f00396b5038034bfa69d2f48b33d473ac2a99c915c9e265cb34f4e1ecea3374` |
| bm4 | Microsoft Rocketbox "Business_Male_04" (Professions) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_04/Export/Business_Male_04.fbx | `eb550af41c5a3db4218a22fed0f0c2033387152fd526c86a2d7a5663703125df` |
| bm6 | Microsoft Rocketbox "Business_Male_06" (Professions) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Business_Male_06/Export/Business_Male_06.fbx | `f0892405f3193c09c85a8391efd5219d8a6bc45ff293e6356175efd457e67b0b` |
| dm1 | Microsoft Rocketbox "Delivery_Male_01" (Professions) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Professions/Delivery_Male_01/Export/Delivery_Male_01.fbx | `f45d05370f024308d577cb3a10586e775b8d2daf09249bb43fa9b316d7d5c20f` |
| m04 | Microsoft Rocketbox "Male_Adult_04" (Adults) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_04/Export/Male_Adult_04.fbx | `fe0d026bc59e7d7ea8f4049edf77ee8040e050224b44a10fb4727b9b3d6efba0` |
| m06 | Microsoft Rocketbox "Male_Adult_06" (Adults) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_06/Export/Male_Adult_06.fbx | `537284add0fb8bd3bf9dd9459cba2c6d4d34de50b86dfdfef09c2c57cbf1a878` |
| m08 | Microsoft Rocketbox "Male_Adult_08" (Adults) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_08/Export/Male_Adult_08.fbx | `e0d979315a5f11050945522f9f084932807af2edeefbdb380a2c9aa36c9f9bb3` |
| m12 | Microsoft Rocketbox "Male_Adult_12" (Adults) | Microsoft (Rocketbox Studios library) | MIT | https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/Adults/Male_Adult_12/Export/Male_Adult_12.fbx | `b44fa6011b934abd69954fd6c5025c1e2011e05c7892acb6bbc2e9cf70a84014` |

### People, v4a (superseded, no longer shipped or loaded; kept for the record)

(These were the first v4 replacement for the Quaternius mannequin NPCs; the hero still uses the Quaternius body.)

The source characters are CC0 1.0, from two places:
- tevy: README "Models: CC0 1.0".
- Grab3D: each model page says "CC0 1.0 · public domain, no attribution". The rigged GLB is downloaded from `https://grab3d.com/dl/<slug>-rigged/<slug>-rigged.glb`.

`tools/ppl_build.mjs` builds them in six steps:
1. Poses each source rig into the UAL T-pose.
2. Re-skins it onto the CC0 UAL 65-bone skeleton, so the Quaternius UAL clips and IK keep working, using bone-name weight remapping.
3. Decimates it with meshoptimizer.
4. Bakes vertex-colour LODs for the crowd and the iPhone-lite peds.
5. Writes the textures as 1024 and 512 JPGs.
6. Changes the clothing colours per instance with a shader, drawing from a palette sampled from the CC crowd photos below.

| Id | Model | Author | Licence | URL | SHA-256 of the source GLB |
|---|---|---|---|---|---|
| casual | tevy "casual-walker" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/casual-walker/v1/lod1.glb | `ed578eebe688843f684391719158a08bf454665fd63f16df6b4745a57cffda9f` |
| dogwalk | tevy "dog-walker" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/dog-walker/v1/lod1.glb | `a5408cf77434f9a74b112bc4924f07e1f86191edfac7f11eb4bb29b7d28b0ef4` |
| hiker | tevy "hiker" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/hiker/v1/lod1.glb | `bbf5f07bf23991a967cd29ef6c692d852047f1fc0d6860f689108e8e485b2f6e` |
| woman | Grab3D "Woman" (rigged) | Grab3D | CC0 1.0 | https://grab3d.com/models/characters/woman/ | `a9f2bcf774e3e9d19416c99c68a6d73041b17808def97fddf72c50d71a8b2b8c` |
| oldwoman | Grab3D "Elderly Woman" (rigged) | Grab3D | CC0 1.0 | https://grab3d.com/models/characters/elderly-woman/ | `62345960beb594398aaaf2cb970076e88796fd39da00eb8de92b98965e6e7843` |
| business | Grab3D "Businessman" (rigged) | Grab3D | CC0 1.0 | https://grab3d.com/models/characters/businessman/ | `f50a22d464f1a5a4d72422d5db5edd82b6f709c59d94789fc560e31c1bdff19b` |
| oldman | Grab3D "Elderly Man" (rigged) | Grab3D | CC0 1.0 | https://grab3d.com/models/characters/elderly-man/ | `b81dc0c7ca87e38fafdfaa1a0493b3ab0aa644f330652560bee59127e2bb9842` |
| hoodie | Grab3D "Hoodie Teen" (rigged) | Grab3D | CC0 1.0 | https://grab3d.com/models/characters/hoodie-teen/ | `19a4e86810479ce1586b8447b97f8de2186341534795b22305e904c70e2527f9` |
| man | Grab3D "Casual Man" (rigged) | Grab3D | CC0 1.0 | https://grab3d.com/models/characters/man/ | `c41f2bfc62b03a8dd8fbae37d201d4c73bba3806678984c6895f59a7cbf22c4f` |
| doctor | Grab3D "Doctor" (rigged) | Grab3D | CC0 1.0 | https://grab3d.com/models/characters/doctor/ | `6ace2a4a168f59a5018fefa26fb18971dad5384675897842659ce2b39c531a00` |

### Reference photos (colour sampling only; they are not shipped)

Paint colours were sampled from these photos, using the median pixel inside a hue mask. Clothing colours are a k-means of the clothing pixels in crowd1, crowd2 and street1. Paint: taxi #ebaa40, NYPD-style blue #1d3f72, MTA band #213858, MTA white #e0e9eb, all-blue bus #284b79.

| Key | Photo | Author | Licence |
|---|---|---|---|
| taxi2 | [(USA-New York) NYC Medallion Cab Toyota Camry NY-Taxi-1F28B 2024-06-19.jpg](https://commons.wikimedia.org/wiki/File:(USA-New_York)_NYC_Medallion_Cab_Toyota_Camry_NY-Taxi-1F28B_2024-06-19.jpg) | S5A-0043 | CC BY 4.0 |
| taxi1 | [(USA-New York) NYC Medallion Cab Toyota Camry NY-Taxi-8C59B 2024-06-14.jpg](https://commons.wikimedia.org/wiki/File:(USA-New_York)_NYC_Medallion_Cab_Toyota_Camry_NY-Taxi-8C59B_2024-06-14.jpg) | S5A-0043 | CC BY 4.0 |
| street1 | [Looking north on 8th Avenue at 12th Street in Manhattan.JPG](https://commons.wikimedia.org/wiki/File:Looking_north_on_8th_Avenue_at_12th_Street_in_Manhattan.JPG) | MusikAnimal | CC BY-SA 4.0 |
| bus1 | [MTA New Flyer XD40 7098.jpg](https://commons.wikimedia.org/wiki/File:MTA_New_Flyer_XD40_7098.jpg) | Kidfly182 | CC BY 4.0 |
| bus2 | [MTA New Flyer XD40 7833.jpg](https://commons.wikimedia.org/wiki/File:MTA_New_Flyer_XD40_7833.jpg) | Kidfly182 | CC BY 4.0 |
| nypd1 | [NYPD 114 Precinct New Ford Police Interceptor Utility (3652-23).jpg](https://commons.wikimedia.org/wiki/File:NYPD_114_Precinct_New_Ford_Police_Interceptor_Utility_(3652-23).jpg) | Jason Lawrence | CC BY 2.0 |
| nypd2 | [NYPD Midtown South Precinct Ford Police Interceptor Utility (3707-17).jpg](https://commons.wikimedia.org/wiki/File:NYPD_Midtown_South_Precinct_Ford_Police_Interceptor_Utility_(3707-17).jpg) | Jason Lawrence | CC BY 2.0 |
| crowd2 | [Times Square (32028994181).jpg](https://commons.wikimedia.org/wiki/File:Times_Square_(32028994181).jpg) | Michelle  Callahan from Reading, Ma, USA | CC BY 2.0 |
| crowd1 | [Times Square crowd - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Times_Square_crowd_-_panoramio.jpg) | Pablo Costa Tirado (… | CC BY-SA 3.0 |
