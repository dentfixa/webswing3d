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
- Vehicles are fully procedural (`src/js/vehgeo.js`), built from public dimensions:
  - Toyota Camry-class sedan: 4.88 × 1.84 m, wheelbase 2.82 m
  - NYC taxi, Camry-hybrid style
  - Ford Explorer-class SUV and NYPD interceptor: 5.05 × 2.0 m
  - Mercedes Sprinter high-roof van
  - Isuzu NPR-class cab-over box truck
  - New Flyer XD40-class MTA bus: 12.2 × 2.6 m
- Liveries are original approximations. There are no logos or trademarks.
- The hero "웹러너 / WEB RUNNER" is an original character. It has no Spider-Man name, logo or red/blue suit.
- Everything else (city, props, shaders, physics) is original code in this repository.
