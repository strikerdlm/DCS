# Alveolar septum cutaway

This editable, animated section shows several neighboring airspaces, selectively retained interalveolar walls, a connected capillary plexus, its feeding pulmonary arteriole and collecting venule. Twenty-seven biconcave erythrocytes move through the plexus. The model is an authored teaching specimen. No lung specimen was segmented to produce its vertices. [Native Blender scene](alveolar.blend) · [Browser GLB](../public/meshes/alveolar.glb) · [Dimensional index](../public/meshes/alveolar.json) · [Rendered cutaway](../qa/blender/alveolar-material.png)

## Anatomical references

The connected capillary loops, branching and reconvergence follow the topology seen in adult serial section reconstructions. Figure 6e shows the luminal network from the face of the septum. Its irregular mesh has many short connections. Five longitudinal channels and staggered anastomoses approximate such a local patch. Three indexed transport routes share the same physical feeding and collecting lumina. Neighboring recessed airspaces and the location of the microvascular bed against a curved septum follow the orientation in the LadyofHats alveolar illustration. [Adult serial sections, Figure 6](https://doi.org/10.1038/s41390-024-03572-y) · [Archived reference](../evidence/anatomy-references/adult-alveolar-capillaries-fig6.jpg) · [LadyofHats anatomical diagram](https://commons.wikimedia.org/wiki/File:Alveolus_diagram.svg)

The minimum capillary calibres are within the scale of a single red cell. In wider regions the model red cell is 7.3 µm across. The smaller-calibre animation elongates it and reduces its transverse width so it fits the lumen. The local thin-side barrier represents endothelium, shared basal lamina and type I epithelium, in that order, from blood to alveolar air. Their respective model layers are 0.14, 0.09 and 0.17 µm. This 0.40 µm example represents an illustrative thin-side site; barrier thickness varies spatially and by the morphometric definition used. The small pale patches expose these layers at each indexed exchange site. Surface texture and specific cell positions are illustrative. [Pulmonary barrier morphometry](https://pmc.ncbi.nlm.nih.gov/articles/PMC2106384/) · [Human lung stereology](https://pmc.ncbi.nlm.nih.gov/articles/PMC7311688/)

| Registered route | Length | Minimum radius | Fraction of the centerline at the minimum |
| --- | ---: | ---: | ---: |
| Upper | 384.14 µm | 3.25 µm | 0.4483 |
| Middle | 378.81 µm | 2.85 µm | 0.5157 |
| Lower | 405.37 µm | 3.60 µm | 0.5491 |

The 27 µm-radius optional conduit is a **separate hypothetical route** through an adjacent vascular channel. It runs apart from the capillary sheet. Its caliber, timing and placement are scenario assumptions. The specific path followed by left-heart bubbles in an altitude exposure may be unknown. The Blender master hides this comparison object in its opening view. The web renderer controls its visibility through `conditional_AV_conduit`. [Altitude observations of left-heart gas](https://pubmed.ncbi.nlm.nih.gov/8908349/)

## Geometry, animation and units

- In the native scene one Blender unit represents 100 µm. In the exported glTF the uniform subject-parent transform produces world-space metres. The positive X axis points across the teaching view from feeding arteriole toward collecting venule. Positive Y is up in the local section. Positive Z points toward the viewer. The origin lies in the local field of view. The axes have no patient coordinate registration.
- The JSON stores three densely sampled centerlines and their nominal lumen radii in micrometres. Centerlines and landmarks use glTF world-space metres. The radius array runs in the same order as the path. Each principal route's `outflowStartFraction` is the beginning of the shared terminal venule. The longer visible proximal arterial stump extends before station zero.
- Each `exchange_*` sequence has six coordinates in order from the lumen center through luminal endothelium, endothelial base, epithelial base and air-facing epithelium into adjacent air. The physical orientation follows the local vessel tangent and surface normal. The barriers are thin enough that the three colors are best inspected in the Blender master.
- An editable Blender action moves, turns and deforms each red cell along its assigned physical centerline. All actions export together in the 0.8-second `Septal perfusion` clip. The native scene uses 120 frames/s and frames 0–96. All cells share one biconcave mesh. Cell-node extras identify the channel and phase. Entry and removal occur while the cell is hidden at the sampled boundaries of the open field. The transport speed, phase spacing and deformation are display assumptions.
- The vascular surface is the remeshed, closed union of the individual branches. This removes internal tube walls at anastomoses. Mesh reduction preserves the smooth luminal boundary. Separate UV islands carry Cycles-baked color and roughness. The release contains both maps and embedded texture bytes. The cool-to-warm blood color orients the reader across the network.

## Rebuild and inspect

Run these commands in PowerShell at the repository root with Blender 5.2.1 LTS on the path.

```powershell
blender --background --factory-startup --python-exit-code 1 -P animation/blender/bake_alveolar.py
blender --background --factory-startup --python-exit-code 1 -P animation/blender/build_alveolar.py
blender --background --factory-startup --python-exit-code 1 -P animation/blender/verify_alveolar.py
blender --background --factory-startup --python-exit-code 1 -P animation/blender/review_alveolar.py
```

The build saves the native camera, lights, original materials, texture maps and editable animation actions. The verifier reads binary GLB vertex/index buffers and animation tracks, measures the geometric bottlenecks and compares the red-cell surfaces with the remeshed lumen. The verification step also updates the exact measured GLB bounds in the browser index. The last command uses the installed Blender asset QA scripts and creates an oblique material render. The widths, native and exported hashes and finite sampling limits are recorded alongside the preview. [Geometry and motion checks](../qa/blender/alveolar.json) · [Native component checks](../qa/blender/alveolar-native.json) · [Capillary detail](../qa/blender/alveolar-detail.png)

The native scene, generated export, texture maps and original geometry are licensed under [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). Attribute the original model to the Strata altitude physiology atlas contributors. The serial-section figure and original anatomical diagram retain their own source terms. They were used as visual references and have no embedded image pixels in this GLB.
