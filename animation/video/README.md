# The Armstrong Line

The standalone film covers 216 seconds of atlas teaching time in **108 seconds at normal player speed**. It contains nine 12-second chapters, 18 newly voiced six-second English captions, an English subtitle track and embedded chapter markers. The two-speed compression applies to the picture, model sampling and storyboard. The English narration was written for the shorter running time. [Play the film](../public/films/armstrong-line.mp4) · [English captions](../public/films/armstrong-line.vtt) · [Credits and license](../public/films/CREDITS.txt)

## Reading the film

The [48-second pulmonary close-up](../public/films/pulmonary-transit.mp4) has four chapters. The first locates the blood–air barrier. The next three replay one eight-second bolus at the same pressure, first with ordinary capillary flow, then with faster capillary flow, then with a wider vascular connection. Compare the seed radii and cumulative model exits at right. Each pass uses the same inlet schedule. An assumed humidified inspired-gas boundary supplies the alveolar nitrogen pressure. Local human pressure, gas composition, perfusion and bubble burden during a rapid decompression remain unmeasured. [English captions](../public/films/pulmonary-transit.vtt) · [Local model](../evidence/pulmonary-physics.md) · [Sources and rights](../evidence/anatomy-references/README.md)

The hypothetical case begins with 30 minutes on oxygen at 14.7 psia, then follows a 59-second pressure loss on air and one terminal second at 63,000 pressure feet. The clock in the header shows presentation minutes, seconds and frames. The exposure readout gives physical seconds. The story spends extra time around the exposed-water threshold. The theoretical nitrogen compartment extrapolates to extreme altitude. Clinical odds for this history remain unscored. [Model methods](../model/README.md) · [Scientific evidence](../evidence/README.md)

| Film time | What the viewer can read |
| --- | --- |
| 00:00–00:24 | Henry equilibrium, a separate fixed-mass Boyle illustration and nitrogen washout in a venule. |
| 00:24–00:36 | At first the panel follows the extreme ascent, showing a single assumed 10 µm seed, its modeled radius, local nitrogen tension, Laplace pressure and diffusion gradient. A fixed-scale detail beside the tissue cutaway shows the ascent seed with a 20 µm bar. At 00:30 the right panel switches to a separate 240-minute oxygen hold from the NASA Table 5 example. The modeled seed shrinks and dissolves as the gradient reverses. The plot has its own hold clock. [NASA Table 5](https://ntrs.nasa.gov/citations/20200004317) |
| 00:36–00:48 | The anatomical view follows hypothetical venous return. The table at right replays eight scheduled Doppler checks in a **separate chamber study** of 20 crossover completers. Columns represent 15-minute precordial Doppler checks. Each check included right and left leg flexion. Rows give the number ever positive after 0, 60 or 120 minutes of rest following 150 knee bends. Participants breathed oxygen from ascent to 6.2 psia and remained seated for 120 minutes at altitude. The exact nucleation time and intervening grades are unknown. [Dervay et al., Table III, printed p. 25](https://asma.kglmeridian.com/downloadpdf/view/journals/asem/73/1/article-p22.pdf#page=4) |
| 00:48–01:00 | Periarticular gas and possible joint pain. A pulmonary presentation can occur independently. [Thomas and Williams](https://doi.org/10.1148/44.3.259) |
| 01:00–01:12 | The camera travels from the lung to the alveolar septum. The main cut uses the faster-flow sensitivity to show multiple gas interfaces moving through three actual capillary paths toward the venule. An inset magnifies a tracked interface and a second inset shows the direction of molecular transfer. The radii refer to active seeds in the connected vascular field, including its proximal inlet. A high venous gas burden can cause pulmonary DCS. [Local transport model](../evidence/pulmonary-physics.md) · [Pulmonary DCS at altitude](https://ntrs.nasa.gov/citations/20040088016) |
| 01:12–01:24 | Two conditional arterial-access examples. The first half shows the right-to-left interatrial route. The second illustrates possible transpulmonary passage. The microscopic site of transit was undetermined in the source observations. [Altitude echocardiography](https://pubmed.ncbi.nlm.nih.gov/8908349/) |
| 01:24–01:36 | A sagittal brain and a separately scaled spinal specimen orient the viewer. A cerebral arterial route and a local spinal example illustrate different potential mechanisms. [U-2 case series](https://pubmed.ncbi.nlm.nih.gov/21748904/) · [USAF Type II series](https://pubmed.ncbi.nlm.nih.gov/2653301/) |
| 01:36–01:48 | Two continuous whole-blood surfaces rise together near 63,000 ft. During the physical one-second plateau the right specimen cools by a prescribed 0.25 °C. The live side profiles and signed margins show the loss of the right-hand equilibrium condition. [Equations and assumptions](../evidence/armstrong-blood.md) |

At the final two-hour study check, the cumulative number of participants ever Doppler-positive was 10/20 after immediate ascent, 8/20 after 60 minutes of rest and 6/20 after 120 minutes of rest. These are repeated observations of the same 20 participants under three conditions. The displayed values describe first detection within the study’s observation intervals. [Dervay et al., Table III](https://asma.kglmeridian.com/downloadpdf/view/journals/asem/73/1/article-p22.pdf#page=4)

## Reproduce the export

Use Windows, Chrome or Edge on a native D3D11 adapter, Node 24, FFmpeg with libx264, FFprobe and the Microsoft Zira Desktop SAPI voice. Run the following from the `animation` directory in PowerShell.

```powershell
npm ci
node video/narrate.mjs
node video/render.mjs
node video/verify.mjs
node video/narrate.mjs --lung
node video/render.mjs --lung
node video/verify.mjs --lung
```

The default scratch location is `.artifacts/film-2x`. Set `FILM_SCRATCH` to select another location and `CHROME_PATH` to select a browser. The compositor requests exactly 2,592 samples of the full 216-second tour, at 24 output frames per second. Each decoded picture carries its presentation timecode. The 18 spoken slots are synthesized individually. The script pads them to their assigned duration and limits the tempo adjustment. The renderer requires the narration revision to match the caption text and timing.

For previews, run `node video/render.mjs --samples`. To continue an interrupted encode, run `node video/render.mjs --resume`. Completed chapter clips may be reused only inside the directory keyed to the digest of the current capture inputs. To redraw a specific chapter in that same revision, add `--redo=8`. The regular render draws every picture again. The release rejects concurrent changes to its inputs before publishing the output.

Verification checks the MP4 metadata, decodes and hashes every video picture, measures audio energy in all 18 cues, checks exact sidecar and embedded subtitle times and text, then seeks and plays the result in a browser at its native 1× rate. The proof sheet is extracted from the encoded file. Driver, font, speech-engine and encoder versions can affect byte-for-byte reproduction. See the input hashes, SHA-256 of the movie and visual sample. [Render inputs](../qa/film-inputs.json) · [Verification](../qa/film-verification.json) · [Frames from the encoded film](../qa/film-proof.jpg)

## Paired thermal film from the native Blender camera

The [18-second film](../public/films/armstrong-thermal.mp4) shows both samples throughout the 59-second ascent and one-second plateau. The first six film seconds compress the ascent to 61,000 ft. The next six resolve the pressure crossing and the last six enlarge the plateau. Native frames 0–287 cover the latter two intervals. Both liquid morphs are flat for the lead-in, so its native camera view is identical to frame 0. Every distinct shape pair is rendered in Blender. Identical static camera poses reuse those exact pixels. Model readouts and the shared pressure trace are drawn at every presentation frame. [Captions](../public/films/armstrong-thermal.vtt) · [Native render inputs](../qa/thermal-film-inputs.json) · [Playback and decoding checks](../qa/thermal-film-verification.json)

Run from `animation/` on the production Windows setup with Pillow and Blender available. Set `BLENDER_PATH` if needed.

```powershell
node video/narrate.mjs --thermal
python video/render_thermal.py
node video/verify.mjs --thermal
```
