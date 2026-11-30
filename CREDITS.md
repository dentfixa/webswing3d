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

The models are from tevy (https://tevy.dev, GitHub iruizsalinas/tevy). Its README says "Models: CC0 1.0. Website code: MIT."
`tools/veh_build.mjs` rebakes them:
- materials are baked into vertex colour, roughness and a material code; ambient occlusion is decoded from the KTX2 textures;
- the result is meshopt-compressed, with three LODs;
- wheels are split out so they can spin and steer;
- dimensions and the roof-height profile used by the hero colliders are measured from each mesh.

Liveries are original approximations: a yellow taxi, a white car with a blue band for police, and an MTA-style white bus with a blue band or an all-blue bus. They carry no logos, text or trademarks. The ambulance's emergency livery, beacons and light bars are removed in the bake, so it serves as a plain white box truck.

| Type | Model | Author | Licence | URL | SHA-256 of the source |
|---|---|---|---|---|---|
| sedan | tevy "family-sedan" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/family-sedan/v1/lod{0,1,2}.glb | lod0 `0f5f333d67d76db1d4d39d3e19a21313206a32b81573691d378fb5698cfb7671`<br>lod1 `888340c9d14c2076639f40a339c4fe10913bd6afa5897538cdb6f6d58c314681`<br>lod2 `5bc150a22f9363ab1551c773282bd5da286cad2534304e2b24f12fbbca1e9d38` |
| wagon | tevy "estate-car" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/estate-car/v1/lod{0,1,2}.glb | lod0 `38be587aa4fdebbabefa0cf290c2ac4bae14bbf08b65940dde8baea1b27d1f9e`<br>lod1 `d6ed2916ac9b4cbeff9876a5d1f94401a21a9f37f096372ae88b505260fe3fb2`<br>lod2 `dcbad162328214b8939061e020aaf3dac35b3100724e18e360155450b84514c2` |
| hatch | tevy "hatchback" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/hatchback/v1/lod{0,1,2}.glb | lod0 `cda4c23764d292b6feb2e33e386da1cfdff3e2dee831eebb071d7b5c9f1f4009`<br>lod1 `51816627382232b5d7f0582e2aaff6c5f63c482bd6c859e05022fa129ebdfce0`<br>lod2 `a313acc6600f7b0085875695ee477c39bbf8fa78c9c2d5127759a5ffc3252600` |
| taxi | tevy "yellow-taxi" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/yellow-taxi/v1/lod{0,1,2}.glb | lod0 `6d114a2a0ea32bd8334336012c6f436a3b4f88665f4112779049166172c28377`<br>lod1 `23518a861cc6f2ca6e69aa1cff0141061f2eca29b64f09aa9383b2b7f73b07ad`<br>lod2 `8bed0ac4b1d3abd1da21c00209e054b09a383a70c6af15bc44b82fd9263d6dfb` |
| suv | tevy "suv" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/suv/v1/lod{0,1,2}.glb | lod0 `f18997c19ba8220f0870456eda66c788b48db29b221113ee75fc57dc56771e41`<br>lod1 `25b58b42925eb7b97cfdd6189b364573c6b951d35caed5ed925c7c02979ccbbc`<br>lod2 `58e1dd78021bd9d10c21980ae447b686d8a79cf9b01a0735bac79a8354b395e4` |
| police | tevy "police-car" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/police-car/v1/lod{0,1,2}.glb | lod0 `4d238793deac5bd4ba86b192412b60210d49635e68fcb66a510f4cd934898346`<br>lod1 `7ce4ff0759908a1eb8a6b26121c5e90e2070aa280e404c56eb7d99a23314a833`<br>lod2 `0721bf7d0869159d2014742b8df077b2c096a36fec8dbea57b0ea6e01138c3cb` |
| van | tevy "delivery-van" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/delivery-van/v1/lod{0,1,2}.glb | lod0 `1d76ab54664f2762964e80972229297078a1a3756e3d202e6b7cc020af08afab`<br>lod1 `5629d3762a3c91f007bcc592ee362e1ec77788714777a59449748aa0e73327b0`<br>lod2 `4c6d165e7ed863c8aabba89af2b8e38ac4ec9f0529e4ee0c362161e6bc6c7d79` |
| bus | tevy "city-bus" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/city-bus/v1/lod{0,1,2}.glb | lod0 `179db489f1b35c6413f08a676385f86d37478ae4089f204ece1c3fbfd009841c`<br>lod1 `b77c1ef7774139f916c35126565b2e91e8d99553b0090bdf01079bf9ed844bae`<br>lod2 `39a41f717064f7f98f7d06572ccde86bd83e349373057e88b8c80968690a827a` |
| truck (box truck, built from the ambulance with its livery removed) | tevy "ambulance" | tevy.dev / iruizsalinas | CC0 1.0 | https://tevy.dev/models/ambulance/v1/lod{0,1,2}.glb | lod0 `5d4ad6f2300a97c7cb16492880eb131096b91551911d6e20c4a12051214ff429`<br>lod1 `f9df82b28127c3cd6706b47eba1e6170b88f81075fce713c5224628843f751c0`<br>lod2 `3fca91597a683876e1944b80873a9ba506ba63000d73d055e64bbea32530128e` |

### Reference photos (colour sampling only; they are not shipped)

Paint colours were sampled from these photos, using the median pixel inside a hue mask: taxi #ebaa40, NYPD-style blue #1d3f72, MTA band #213858, MTA white #e0e9eb, all-blue bus #284b79.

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
