# Base meshes: sources

Every file here is converted by `dev/basemesh.js` from a source whose licence was read on the source itself. Only
CC0 / public-domain sources are used. The archives are not in the repository.

## human_m.bin

* What: "Body Male - Realistic" (object `GEO-body_male_realistic`, multires level 0, with its eyes) from the Blender
  Studio "Human Base Meshes" asset bundle, version 1.4.1.
* Author: Dan Ulrich (Blender Studio), as recorded in the asset's own metadata.
* Licence: CC0 1.0 (public domain dedication). Stated per asset inside the `.blend` file (`asset_data.license =
  "CC0"`), and by Blender Studio's announcement of the bundle as CC0.
* Download: https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip
  (50.6 MB, no account).
* Source: 10,582 vertices, 21,160 triangles at multires level 0, UV mapped, A-pose, not rigged.
* Converted: `node dev/basemesh.js build human_m` (the OBJ exported from the `.blend` by `dev/blend_export.py` in
  Blender 5.2 with `--factory-startup --disable-autoexec`). Bone-heat weights to the humanoid rig (preset
  `rifleman`), reposed to the rig's rest, garment zones cut on the full mesh, eyeballs dropped (their centres kept as
  landmarks), three LODs (2,600 / 640 / 90 triangles), the full mesh's normals kept.

## human_m_hero.bin, human_f.bin

* The same bundle and licence as human_m. human_m_hero: the male body again, the head kept at the sculpt's full
  density (about 3,900 triangles), for close-ups only. human_f: "Body Female - Realistic" (object
  `GEO-body_female_realistic`, multires level 0, with its eyes), author Dan Ulrich (Blender Studio); same topology as
  the male, so its joints are carried over from human_m's.

## human_body.bin (one-skin figures, view3d/parts/skin_figure.js)

* What: the same "Body Male - Realistic" as human_m.bin, head and body together (its eyeballs
  dropped), simplified to 2,200 / 560 / 170 triangles with the triangles spent on the outline rather than the face
  (dev/basemesh_sources.js, `human_body`). No UVs of the source are used: skin_figure.js unwraps it itself.
* Author and licence: as human_m.bin (Dan Ulrich, Blender Studio, CC0 1.0).

## human_body_f.bin (one-skin figures, the Court's women: view3d/parts/skin_figure.js figure({ build: 'f' }))

The same source as human_f.bin (Blender Studio's "Body Female - Realistic", CC0; see human_f.bin), simplified as one
skin like human_body.bin (dev/basemesh_sources.js, `human_body_f`): 2,200 / 560 / 198 triangles, the male's joints
carried over. No UVs of the source are used.
## head_field.json (the one-skin figures' heads, view3d/parts/skin_figure.js withHead)

* The same sources and licence as human_body.bin and human_body_f.bin (Blender Studio's "Body Male - Realistic" and
  "Body Female - Realistic", Dan Ulrich, CC0 1.0): each full sculpt at rest, its eyeballs kept, measured as its head's
  distance from a point inside the skull in every direction (128 x 96 directions, the farthest crossing, so the
  lips' slit, the nostrils and the eyes are closed over; then a closing and a slight blur), with the head bone's
  share of the skin weight. Made by `node dev/headfield.js`.

## human_head.bin (the Concord infantry's head, view3d/parts/base_head.js)

* The same bundle, licence and object as human_m (the male body): only its head and neck kept (the body's zones and
  the neck's foot under the collar dropped before simplifying), LODs 640 / 100. Its UVs are the model's own (a
  projection round the head), so the source's are not stored. A third level of 48 triangles is the crew figure's
  head (view3d/parts/concord_figures.js). Converted: `node dev/basemesh.js build human_head`.

## human_head_f.bin (the Court's women, view3d/parts/base_head.js)

* The same bundle and licence as human_f (the female body, Dan Ulrich, Blender Studio): its head and neck alone, cut
  and simplified as human_head, LODs 640 / 117 / 117. Converted: `node dev/basemesh.js build human_head_f`.

## wolf.bin (models/wolf.js)

* What: "Wolf" from Quaternius's Ultimate Animated Animals, as published on Poly Pizza.
* Author: Quaternius.
* Licence: CC0 1.0. The model's page, https://poly.pizza/m/P1gU3Qkr9r, states "Public Domain (CC0)"; Quaternius's
  own pack pages (quaternius.com) state "License CC0" with a link to the Creative Commons public domain dedication.
* Download: https://static.poly.pizza/f1d12388-e39b-4157-b32a-646a1d089fc4.glb (no account).
* Source: 1,962 triangles, rigged (its armature's rest joints are read for ours), four colour materials, no UVs used.
* Converted: `node dev/basemesh.js build wolf` (quadruped rig, preset 'wolf'), LODs 1,946 / 900 / 340.

## eagle.bin (roc_b)

* What: "Eagle" from Quaternius's Animal Pack Vol. 2 (object 'Eagle' of `Blends/Eagle.blend`).
* Author: Quaternius.
* Licence: CC0 1.0. The OpenGameArt page https://opengameart.org/content/animated-animales-low-poly states
  "License(s): CC0".
* Download: https://opengameart.org/sites/default/files/Animal%20Pack%20Vol.2%20by%20%40Quaternius.zip (no account).
* Source: 784 quads (1,532 triangles), subdivided once on export (6,200 triangles) by `dev/blend_export.py ... 1
  Eagle mtl bones`, rigged (its armature's rest joints are read for ours), four colour materials, no UVs.
* Converted: `node dev/basemesh.js build eagle` (winged rig, preset 'roc' with its own hip 0.32 and legs 0.1: the header's rig.over, which roc_b.js passes to the rig too), LODs 3,000 / 1,200 / 450.

## owlhead.bin (duskowl)

* What: "Barn owl" (Tyto alba), a photogrammetry scan of a mounted specimen in the Muzeum Przyrodnicze im. Krystyny i
  Włodzimierza Tomków w Ciężkowicach (The Krystyna and Włodzimierz Tomek Natural Science Museum in Ciężkowice),
  inventory number MP 148, published by Wirtualne Muzea Małopolski (Virtual Museums of Małopolska). Only its head is used.
* Author: Wirtualne Muzea Małopolski (Sketchfab user WirtualneMuzeaMalopolski).
* Licence: CC0. The model's page, https://sketchfab.com/3d-models/0e65de5934db4f0eae02835ba7227dcc, states "CC0 Public
  Domain". The museum's own record of the object, https://muzea.malopolska.pl/en/objects-list/2394 (its data at
  api.muzea.malopolska.pl, object 2394), gives the object's copyright as "domena publiczna" (Public Domain Mark 1.0);
  the same record's description text is CC BY 4.0, which covers the text, not the scan, and none of it is used.
* Download: the USDZ from the Sketchfab page (Barn_owl.usdz, 29 MB: scene.usdc and five textures), downloaded by the
  owner (Sketchfab needs an account to download). The archive is not kept in the repository.
* Source: 261,966 triangles in twelve overlapping patches, perched on a branch on a stand, textured (the textures are
  not used: the model paints its own page). Exported by `blender -b --factory-startup --python dev/usd_export.py --
  scene.usdc owl_head.obj remesh=0.002 rotz=154 zmin=0.43 plane=0,-0.05,0.46,0,0.55,0.835 largest=1 tris=8000`: voxel
  remeshed into one skin, turned to face Blender's +y, cut below the chin and behind the nape (the cut filled), the
  perch's twig dropped, decimated to 8,000 triangles.
* Converted: `BASEMESH_SRC=<folder of owl_head.obj> node dev/basemesh.js build owlhead` (winged rig, preset
  'duskowl', the head bone only: rigid), LODs 420 / 220 / 110.
