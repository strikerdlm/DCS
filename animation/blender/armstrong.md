# Whole blood at the Armstrong line

The editable chamber scene shows two identical, open, nominally 22 mm dishes under the same pressure. Both liquid surfaces start at 37 °C. Their relief grows together over the final ascent. On arrival at 63,000 pressure feet the left sample stays at 37 °C. The prescribed right-sample temperature falls linearly to 36.75 °C over one physical second. The intact-vessel cutaway between them shows the separate, locally pressurized compartment. [Editable Blender scene](armstrong-blood.blend) · [Web geometry](../public/meshes/armstrong-blood.glb) · [Scene coordinates and meridians](../public/meshes/armstrong-blood.json)

## Pressure and temperature

The local saturation-pressure interpolation passes through the NIST water values at 36, 37 and 38 °C. Multiplication by the illustrative blood water activity of 0.995 gives 6.25089 kPa for the warm flat-interface reference. Against 6.20864 kPa ambient, the terminal warm margin is +0.04225 kPa. At 36.75 °C the cooled-sample margin is −0.04244 kPa. The 37 °C intact-vessel comparator carries an illustrative +1.000 kPa gauge pressure. These comparisons concern exposed fluid and local thermodynamic eligibility. The prescribed cooling is a temperature-sensitivity experiment. No heat-transfer, nucleation, vapor-production or optical-property measurements are available for these specimens. [NISTIR 5078, table 1](https://www.nist.gov/system/files/documents/srd/NISTIR5078-Tab1.pdf) · [Implemented pressure/temperature model](../model/armstrong.ts)

## Matched geometry and optics

Each sample is a single closed liquid volume. A 1 mm-deep central pool rises smoothly to a 0.195 mm contact line at its 10.92 mm liquid radius. One continuous deformation leaves the lower face and perimeter fixed. The two broad illustrative regions have support radii of 4.50 and 3.25 mm, with maximum vertical rises of 0.40 and 0.17 mm respectively. The displacement factor is the positive exposed pressure margin divided by the terminal 37 °C margin and clamped to one. The chosen heights, locations and surface shapes represent a pre-existing heterogeneous interface. They do not predict the morphology of a blood specimen. The model assigns no bulk vapor fraction or vaporization kinetics.

Both specimens share the same liquid geometry, one PBR material and the same UV-mapped Cycles bakes. A native orthographic camera and fixed studio lights provide a matched view. The dark-red albedo, roughness, glass transparency and cutaway-cell visibility are illustrative. Absorption, scattering and spectral reflectance have no specimen calibration. The physically scaled 3D surfaces are shown above two registered meridians through local z = 0. The native graph amplifies height fivefold to resolve the 0.4 mm rise. The section spans 15 mm horizontally and carries numeric millimetre axes. Its 101 stations coincide with mesh vertices.

The separate 76× vessel cutaway has a 7.6 µm lumen radius and a 103 µm length. The eight static biconcave erythrocytes have 7.3 µm disc diameters. The cutaway preserves the circumferential wall and opens both section ends. Its magnification and optical transparency permit cell inspection. [Matched baseline](../public/plates/armstrong-thermal-baseline.webp) · [Jointly raised arrival](../qa/blender/armstrong-arrival.png) · [Matched endpoint](../public/plates/armstrong-thermal-endpoint.webp)

## Coordinates and timing

The native Blender unit represents 10 mm. The glTF subject root converts the export to world metres. In glTF, positive X points right, positive Y rises from the sample and positive Z faces the viewer. The two dish centers are at X = −0.0124 and +0.0124 m. Each named liquid mesh, `warm_free_surface` or `cool_free_surface`, has one editable `Pressure relief` shape key at index 0. Both also export changing surface normals.

The native scene, glTF clip and meridian profiles use the shared model clock. At 24 fps, native frames 0–287 cover 12 seconds of presentation. Frame 0 begins the 61,000-ft detail, frame 144 is the 63,000-ft arrival with both surfaces fully raised, and frame 287 is the end of prescribed cooling. The final frame starts at 287/24 seconds. The standalone film prepends the source's sea-level ascent overview using the identical below-threshold baseline. Camera, materials, specimen walls, RBC positions and scale markers are static, so frames with identical paired weights have identical physical poses. [Shared frame generator](../video/armstrong-frames.mjs)

## Reproduce

Run from the repository root with Blender 5.2.1 LTS, Node and Python with NumPy and Pillow. Native component checks use the Blender asset QA scripts. The default matched camera is 1280 × 720, Cycles, 12 samples and denoising. The builder writes a baseline, arrival and endpoint PNG in addition to the editable scene and browser asset. The verifier packages the two matched WebP stills.

```powershell
blender --background --factory-startup --python-exit-code 1 -P animation/blender/bake_armstrong.py
blender --background --factory-startup --python-exit-code 1 -P animation/blender/build_armstrong.py
blender --background --factory-startup --python-exit-code 1 -P animation/blender/review_armstrong.py
python animation/blender/verify_armstrong.py
blender --background animation/blender/armstrong-blood.blend -o //../.artifacts/armstrong-film/native-#### -s 0 -e 287 -a
```

Topology checks weld glTF UV-seam duplicates, test closed-shell connectivity and compare the two specimens' neutral and deformed vertex sets. The export checks evaluate every keyed frame against the shared model, test the sampled meridian on the actual mesh and verify the delivered file hashes. Native checks also measure UV coverage, normal consistency and manifoldness in the component's physical units. [Export checks](../qa/blender/armstrong.json) · [Native component checks](../qa/blender/armstrong-native.json)

Original models, baked materials and animation by the Strata altitude physiology atlas contributors. [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)
