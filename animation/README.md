# Strata · Altitude decompression

The nine-chapter atlas follows dissolved nitrogen from the microcirculation into tissue, venous return, the pulmonary circulation and conditional arterial routes. The final chapter compares two exposed whole-blood samples as chamber pressure falls to 6.20864 kPa. The left viewport shows the specimens and the right panel tracks pressure, temperature and the vapor-pressure margin. Earlier chapters pair anatomy with the repository's exposure model and supported group forecasts.

**[Watch the paired Armstrong-line comparison (MP4, 18 s)](public/films/armstrong-thermal.mp4)** · [English captions](public/films/armstrong-thermal.vtt) · [Editable Blender scene](blender/armstrong-blood.blend) · [Physics and assumptions](evidence/armstrong-blood.md)

**[Watch The Armstrong Line (MP4, 1 min 48 s)](public/films/armstrong-line.mp4)** · [English captions](public/films/armstrong-line.vtt) · [Film sources and production](video/) · [Film attribution](public/films/CREDITS.txt)

**[Watch Pulmonary Transit (MP4, 48 s)](public/films/pulmonary-transit.mp4)** · [English captions](public/films/pulmonary-transit.vtt) · [Editable alveolar Blender scene](blender/alveolar.blend) · [Pulmonary model and assumptions](evidence/pulmonary-physics.md)

![Several intravascular gas interfaces in the alveolar capillary network, with one interface magnified beside a 10 µm ruler](qa/pulmonary-view.webp)

![The venous chapter and its independent, published serial Doppler study](qa/doppler-replay.webp)

## Run locally

Use Node.js 24 and npm. From the repository root:

```powershell
cd animation
npm ci
npm run dev
```

Open the local URL printed by Vite. For the production bundle use `npm run build` and `npm run preview`. Fonts, images, model data and meshes ship locally. External links open only when selected. A WebGL2-capable browser supports 3D inspection. The plate sequence, model panel and controls also work when 3D is unavailable.

## Playback and observation clocks

The **tour clock** controls the teaching sequence. Each of its nine chapters occupies 24 timeline seconds. Playback starts at 2×. The film renders the same exposure mapping into nine 12-second chapters, with a new narration recorded for the shorter cut. A standard media player plays the 108-second film at normal speed. The **exposure clock** controls the simulated pressure, inspired gas and tissue tension. During the guided sequence it compresses preparation, ascent and plateau into different intervals. Moving the exposure slider holds that model time while the anatomy tour continues. The extreme profile also includes an altitude control with one-foot steps, and its chart expands the final minute of pressure change. **Relink** restores the guided mapping. The clinical scenes show possible manifestations under illustrative timing.

Use **Plate** for the generated anatomical illustration and **3D** for geometry, motion, orbit and zoom. In the cardiac chapter, begin with the pulmonary filter intact, then choose a PFO or possible transpulmonary route to inspect arterialized gas. The pulmonary chapter shows filtration as well as an example of a high vascular bubble load. The CNS chapter identifies cerebral and spinal involvement. Tissue gas and venous gas can occur without clinical symptoms.

In **Pulmonary bed**, the camera moves from the thorax to an adult alveolar septum. **Inspect the capillary bed** opens the cutaway directly. Use the pathway selector to compare ordinary capillary flow, faster flow through the same channels and a wider intrapulmonary connection. Red discs are erythrocytes. Cyan gas interfaces travel or lodge inside blood vessels. Violet pairs illustrate net molecular nitrogen transfer at the blood–air barrier. Amber identifies free gas on the pulmonary venous side. The eight-second local model holds pressure at one exposure instant while the camera advances. Moving the exposure slider selects a different pressure for the pass. The pulse schedule and resulting exits are illustrative. [Reference reconstruction](https://pmc.ncbi.nlm.nih.gov/articles/PMC12122371/#Fig6) · [Solubility and transport equations](evidence/pulmonary-physics.md)

![Prior edition of the atlas showing the original nine views, including the preserved oral chapter](qa/3d-views.webp)

The organ views use adapted BodyParts3D anatomy. [Attribution and licenses for the meshes and rendered views](public/meshes/CREDITS.txt)

The venous chapter has a third, independent clock. Choose a rest condition and visit to replay Dervay et al.’s 15-minute Doppler surveillance. At 120 minutes, VGE had been detected in 10/20 participants with immediate decompression after exercise, 8/20 after one hour of rest and 6/20 after two hours. Each group contains the same 20 crossover completers. The sample time, first-positive grades and cumulative counts come from the published study. The spatial tracers illustrate the route a bubble could take. [Serial observations and denominators](evidence/doppler-and-group-outcomes.md)

**Expand** beside **Exposure trace** opens the full-screen data explorer. Switch profiles and inspect the pressure history, gas laws, tracked nucleus, group outcomes, Doppler visits and pulmonary transport. The tables retain each study or simulation clock. **Return to simulator** restores the atlas. Open `?chapter=armstrong` for the final 3D comparison at 63,000 ft. [Data explorer preview](qa/data-explorer.webp) · [Final chapter preview](qa/armstrong-preview.webp)

The final chapter places two matched blood samples on the same ascent. **Replay comparison** starts a dedicated 18-second sequence at sea level. Its three six-second phases cover the ascent to 61,000 ft, the final approach to 63,000 ft and the physical one-second pressure hold. Pause or scrub the comparison, then use **Return to tour** to restore the main timeline. The right sample cools from 37.00 to 36.75 °C on a prescribed one-second trace. The former oral scene remains in the [preserved film](public/films/oral-edition/armstrong-line.mp4) from 01:36. [Thermal comparison film](public/films/armstrong-thermal.mp4) · [Editable Blender scene](blender/armstrong-blood.blend) · [Thermodynamic assumptions](evidence/armstrong-blood.md)

## Quantitative models

| Profile | Preparation and ascent | Plateau and output |
| --- | --- | --- |
| NASA chamber reference | 60 min oxygen prebreathe followed by a 15 min ascent on oxygen | 240 min at 6.0 psia. The complete-exposure repository estimates are 19.13% symptomatic DCS, 58.75% any Doppler VGE and 33.44% Grade IV VGE. |
| NASA Table 5 | 115 min surface oxygen and a 30 min oxygen ascent to 6.5 psia | Four-hour group forecast of 3.10% symptomatic DCS. Doppler endpoints are outside the supported pressure protocols. |
| NASA resting oxygen chamber | 225 min surface oxygen and a 15 min oxygen ascent to 4.3 psia | Four-hour group forecasts of 22.72% symptomatic DCS, 61.18% any Doppler VGE and 35.98% Grade IV VGE. |
| Aviation training example | 30 min oxygen prebreathe followed by a 15 min ascent on air | 10 min at 25,000 ft pressure altitude. Pressure and nitrogen kinetics are available. Clinical and VGE probabilities are unavailable. The panel separately identifies one symptomatic DCS case in 148 JSC refresher student-exposures under a different protocol. |
| Extreme pressure illustration (default) | 30 min oxygen preparation followed by a 59 s linear drop in absolute pressure on air | 1 s terminal interval at 63,000 ft. At 6.209 kPa, exposed pure water at 37 °C can form vapor. Group DCS, Doppler VGE and AGE probabilities are unavailable. |

The extreme profile represents an unprotected surface at body-experienced ambient pressure. The NIST value of 6.2823 kPa crosses the repository’s standard-atmosphere curve at about 62,755 ft. With the assumed blood water activity of 0.995, the flat exposed sample reaches equilibrium near 62,859 ft. An illustrative vessel at ambient +1.000 kPa retains liquid at 63,000 ft. Temperature, composition, evaporative cooling and local pressure affect these values. The model’s pressure excess can permit an illustrative nitrogen-gas pathway. Its magnitude does not specify when a bubble forms, how many bubbles reach an organ or whether symptoms occur. [NIST, saturated water table](https://www.nist.gov/system/files/documents/srd/NISTIR5078-Tab1.pdf) · [NASA handbook, extreme decompression](https://www.nasa.gov/wp-content/uploads/2021/06/spaceflight-mishap-handbook_tagged.pdf#page=38)

The **At profile end** readout is a forecast conditional on completing the selected exposure. **At clock time** selects only supported horizons. Opening **Gas-law readout** gives relative dissolved nitrogen at fixed solubility, the volume and radius of a fixed-content isothermal reference bubble, the signed tissue-N₂ excess over ambient pressure and dry inspired nitrogen pressure. For the tracked tissue nucleus an additional finite-reservoir gas-exchange model accounts for diffusion, curvature pressure and isothermal expansion. Inspect the modeled radius, phase and radial speeds in the gas-law panel. Seed size, tissue properties and the exchange volume are assumed. Counts and sizes in individual organs remain unmeasured. [Single-nucleus equations and limitations](evidence/bubble-kinetics.md) · [Model derivation and reproduction](model/README.md) · [Source and claim ledger](evidence/README.md)

## Editable sources

| Path | Contents |
| --- | --- |
| [src](src/) | TypeScript viewer, controls, stage definitions, procedural microscopic geometry, deterministic motion and orbitable anatomical views. |
| [model](model/) | Python exporter for the repository models, source hashes, reference profiles and the TypeScript state evaluator. |
| [blender](blender/) | Seven editable Blender masters, including an animated [alveolar septum](blender/alveolar.md), UV and material preparation, texture baking and export. |
| [public/meshes](public/meshes/) | GLBs, atlas landmarks and metric capillary routes for the body, thorax, septum, knee, CNS and archived oral cutaway, plus the new pressure-chamber blood demonstration. [Mesh attribution and licenses](public/meshes/CREDITS.txt) |
| [public/plates](public/plates/) | The new thermal chapter uses matched native Blender renders and live sections of the liquid mesh. The earlier [ImageGen blood plates](public/plates/prompts-armstrong.json) are preserved. The pulmonary close-up uses an openly licensed adult lung reconstruction and a public-domain diagram. [Pulmonary prompt](public/plates/prompts-pulmonary.json). Four further illustrations use archived public-domain references. [Revised CNS prompt and sources](public/plates/prompts-cns.json) · [Anatomy review](evidence/anatomy-review.md). [Original prompts](public/plates/prompts.json) · [Extension prompts](public/plates/prompts-extension.json) · [Anatomy references and rights](evidence/anatomy-references/README.md). Numerical predictions derive from the exposure models. |
| [evidence](evidence/) and [qa](qa/) | Scientific sources, visual provenance, review status, Blender quality reports and multi-angle review sheets. |

## Checks

```powershell
npm test
npm run build
npm run test:browser
```

The browser suite launches installed Chrome by default. Set `CHROME_PATH` to a Chromium executable to choose another. It serves the production bundle at a nested URL and checks pressure-gated plates, six active GLBs, five profiles, measured Doppler visit counts, gas-nucleus growth and dissolution, the playable film, the exposed-water threshold, outcome horizons, independent clocks, playback, arterial route selection, references and a narrow viewport. Screenshots are written under `.artifacts/browser/`. For isolated WebGL checks and deterministic seek comparisons run `node qa/renderer-check.mjs local <chromium-executable>`.

For source reproducibility and the Python regression suite, use the commands in the [model guide](model/README.md). For research release status and the independent reviews still required, see the [evidence guide](evidence/README.md). Pressure, compartment integration and exported endpoints have software checks. Spatial bubble burden, anatomical routes, clinical timing and individual risk have separate evidence requirements.
