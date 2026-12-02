# Atlas meshes

Five editable Blender scenes and their browser exports share the adult male BodyParts3D reference frame. BodyParts3D is an MRI-derived anatomical reference refined with anatomical illustrations. The geometry describes that reference subject. Tissue appearance, bubble sites, flow interpolation and timing belong to the educational scenario. [Sources and licenses](../public/meshes/CREDITS.txt)

| Scene | Atlas anatomy | Authored illustrations |
| --- | --- | --- |
| Body | Skin, five lung lobes, great vessels, pulmonary outflow and four cardiac chamber lumen casts | Venous transit from the left external iliac vein to the right atrium |
| Thorax | Lung lobes, conducting airways, chamber casts, pulmonary arterial and venous trees, aortic arch and proximal left common carotid | Pulmonary trapping, an optional interatrial route and a separate hypothetical passage through the pulmonary circulation. The distal microvasculature is below the atlas resolution. |
| Knee | Left distal femur, proximal tibia and fibula, patella, distal vastus medialis and gastrocnemius heads | Menisci, patellar ligament and periarticular bubble sites |
| CNS | Cerebral hemispheres, cerebellum, brainstem and a segment of left carotid/cerebral inflow | Reconstructed cord registered within the bony canal, a representative lumbar conus and an intraluminal cerebral tracer derived from left ICA–ACA geometry |
| Oral cavity | Dorsal tongue, lower gingiva, fourteen mandibular teeth and a cutaway of the mandibular body | One surface-fitted wet patch, dorsal papillary texture and five teaching sites for water vapor at exposed saliva |

The atlas axes are anatomical left, posterior and cranial in millimetres. Each scene subtracts its origin and converts to metres. glTF uses +X anatomical left, +Y cranial and +Z anterior. The index stores the bounds, schematic flow paths, landmarks and contributing atlas elements. Each native scene opens on its cutaway. [Coordinate definitions](structures.py) · [Scene index](../public/meshes/anatomy.json)

## Rebuild

Run from the repository root in PowerShell with Python 3.11+ and Blender 5.2.1 LTS. Set the Blender executable and asset-QA skill path for your installation.

~~~powershell
$blenderExe = (Get-Command blender -ErrorAction Stop).Source
$skillsRoot = Join-Path $env:USERPROFILE '.codex/skills'
python animation/blender/fetch_sources.py
& $blenderExe -b --factory-startup --python-exit-code 1 -P animation/blender/bake_roughness.py
& $blenderExe -b --factory-startup --python-exit-code 1 -P animation/blender/bake_oral.py
& $blenderExe -b --factory-startup --python-exit-code 1 -P animation/blender/build_atlas.py -- --sources animation/blender/.cache/atlas
foreach ($sceneName in 'body','thorax','knee','cns','oral') {
    & $blenderExe -b --factory-startup --python-exit-code 1 -P animation/blender/review.py -- --skills $skillsRoot --stage $sceneName
}
python animation/blender/verify_spinal_canal.py
python animation/blender/verify_exports.py
& $blenderExe -b --factory-startup --python-exit-code 1 -P animation/blender/render_oral.py
~~~

The fetcher verifies nine SHA-256 digests covering the official 4.0 archive and eight pinned 3.0 STL files. The build verifies the same bytes before extraction. The official archive's LATEST endpoint may change over time. Retaining the verified source cache preserves reproducibility if the provider updates that endpoint.

The oral cutaway uses FJ2761, FJ1253 and FJ3289 from the v4 PART-OF archive. The fourteen dental elements come from the v4 IS-A archive. Their original OBJ bytes and attribution are bundled in a separately checksummed archive. Supplied versions of the dentition and gingiva share the v4 reference coordinates. The isolated assembly exposes the dorsum by omitting the upper arch and cropping the posterior mandibular rami. Dorsal albedo, tangent normals and roughness use a second UV set aligned to the atlas axes. The physical reference for the ebullism teaching scene is a historical report of oral saliva bubbling during a near-vacuum exposure. [Dental source elements](oral-dentition.zip) · [NASA Johnson Space Center oral history, p. 17](https://historycollection.jsc.nasa.gov/JSCHistoryPortal/history/oral_histories/McMannHJ/McMannHJ_1-25-02.pdf#page=17)

Atlas surfaces are cropped for the teaching view, repaired at open boundaries, smoothed and reduced to triangulated static meshes. Smart-projected UV charts carry a subtle tileable dielectric roughness field baked with Cycles. Each native scene packs its textures. The display cannot resolve individual lesions or microvascular flow. The spatial density of markers and the trajectory timing are schematic.

## Verification

The Blender 5.2.1 LTS glTF export fixture reproduced a known asymmetric block and marker. Each atlas export was checked against the scene index, named part metadata, native triangle counts, binary vertex coordinates, scene bounds, embedded textures, normals and UVs. The game-profile assembly checks used 0.025 mm coplanarity and 3 mm contact tolerances. Material, component-color and wireframe sheets show front and oblique views. [Export checks and hashes](../qa/blender/exports.json)

| Cutaway | Meshes | Triangles | Distinct materials | Width × height × depth (mm) |
| --- | ---: | ---: | ---: | --- |
| Body | 16 | 35,864 | 6 | 666 × 1,720 × 292 |
| Thorax | 16 | 46,062 | 6 | 253 × 264 × 181 |
| Knee | 10 | 19,590 | 4 | 97 × 154 × 128 |
| CNS | 6 | 31,914 | 5 | 139 × 590 × 180 |
| Oral | 18 | 40,142 | 6 | 88 × 48 × 68 |

The review corrected porous cut ends in the trachea and fibula, overlapping pulmonary artery junctions, an overlapping muscle/bone cut plane and frontal cortex transparency artifacts. Retained contact-face warnings identify apposed lung fissures, adjacent gastrocnemius heads and the cerebellum/brainstem interface. Keeping those surfaces preserves the individual structure boundaries. Three pulmonary venous branches are enclosed by lung lobes. Ground-plane warnings occur because each cutaway is centered in the viewer. The reports retain per-part metrics and all warnings.

The oral review identified a tooth-registration discrepancy in an early draft that mixed atlas releases. Replacing the teeth with v4 source surfaces aligned them with the gingiva and mandibular sockets. The final report flags opposing surfaces where incisor neighbors meet and where the right second premolar touches the lateral tongue. The five marker sites were verified against the GLB triangle surfaces. Their 0.302–0.400 mm offsets above the underlying tongue are an illustrative film thickness chosen for visibility. The curvature, size and distribution of animated bubbles have no experimental calibration against this subject.

- Body [mesh checks](../qa/blender/body.json) · [material views](../qa/blender/body-material.png) · [wireframe](../qa/blender/body-wire.png)
- Thorax [mesh checks](../qa/blender/thorax.json) · [material views](../qa/blender/thorax-material.png) · [wireframe](../qa/blender/thorax-wire.png)
- Knee [mesh checks](../qa/blender/knee.json) · [material views](../qa/blender/knee-material.png) · [wireframe](../qa/blender/knee-wire.png)
- CNS [spinal canal section checks](../qa/blender/spinal-canal.json) · [anatomy review and reproduction](../evidence/anatomy-review.md) · [mesh checks](../qa/blender/cns.json) · [material views](../qa/blender/cns-material.png) · [wireframe](../qa/blender/cns-wire.png)
- Oral [mesh checks](../qa/blender/oral.json) · [PBR reference render](../qa/blender/oral-reference.png) · [material views](../qa/blender/oral-material.png) · [wireframe](../qa/blender/oral-wire.png)
