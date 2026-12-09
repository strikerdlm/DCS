# A single nitrogen nucleus during an altitude exposure

The tissue animation asks how an existing gas nucleus of specified size would respond to a particular pressure and nitrogen history. The numerical output is its conditional radius in micrometres. The simulator uses separate repository models for clinical outcomes and Doppler detection. The three tissue locations repeat this one solution for comparison. The adipose, dermal and interfascicular sites have no independently fitted parameters. The joint view magnifies the same example twentyfold in linear dimensions. [Exposure adapter](../model/index.ts) · [Kinetic solver](../model/bubble.ts) · [Cohort Doppler observations](../model/doppler.ts)

## Physical model

Each exposure segment supplies body-experienced absolute pressure $P$, far-field tissue N₂ tension $P_f$ and a washout constant $k$. The pressure path is linear within each segment. The simulator models the bubble as an isothermal sphere of pure nitrogen in a locally homogeneous fluid. A constant interfacial tension $\sigma$ gives an excess internal pressure of $2\sigma/r$. With gas constant $\mathcal R$ and temperature $T$, the free-gas inventory is

$$
n=\frac{4\pi}{3\mathcal R T}\left(P r^3+2\sigma r^2\right).
$$

A protected seed stays at the assumed radius $r_0$ until $P_f-P\geq 2\sigma/r_0$. This is a specified mathematical release rule for a pre-existing nucleus. A real protected interface can depend on surface chemistry, geometry, contact-line pinning or prior compression. The seed's initial gas inventory and exchange with a crevice remain unspecified until release. With the displayed parameters, the release condition is a 6 kPa excess. This value characterizes the assumed seed. A tissue/ambient ratio above one alone cannot determine when bubbles appear in a person.

After release the interface is in local Henry equilibrium, with dissolved concentration $H(P+2\sigma/r)$. The quasi-steady spherical Fick flux uses the local bath tension $P_\ell$. Gas added to the bubble is removed from the fixed liquid exchange volume $V_e$. To account for the prescribed far-field washout, the model tracks a pressure deficit $\delta=P_f-P_\ell$.

$$
\dot n=4\pi D H\big[(P_f-\delta-P)r-2\sigma\big],\qquad
\dot\delta=\frac{\dot n}{H V_e}-k\delta.
$$

The bubble can grow by inward diffusion, by expansion at falling pressure, or both. An outward concentration gradient transfers nitrogen to the liquid. With $u=r^2$, differentiating the gas inventory yields a well-conditioned variable for the integrator.

$$
\dot u=
\frac{2\mathcal R T D H\big[(P_f-\delta-P)r-2\sigma\big]
-\tfrac23 r^3\dot P}{Pr+\tfrac43\sigma}.
$$

The output exposes the diffusion and ambient-pressure contributions to $\dot r$ separately in µm/s. A positive total radial velocity can coincide with nitrogen moving out of the bubble when ambient pressure is falling. After complete dissolution the solution retains zero free gas for the rest of the exposure. The local dissolved deficit continues to relax. [Epstein and Plesset, diffusion in a liquid](https://authors.library.caltech.edu/records/gma52-sej66) · [Bubble dynamics during decompression in perfused tissue](https://pubmed.ncbi.nlm.nih.gov/7244433/) · [Elastic-medium extension](https://doi.org/10.1039/C4SM02037E)

| Quantity | Default | Basis |
| --- | ---: | --- |
| $r_0$ | 10 µm | Illustrative pre-existing seed |
| $T$ | 310.15 K | Fixed 37 °C |
| $\sigma$ | 0.030 N/m | Table 3 surface tension, 30 dyne/cm |
| $D$ | 2.14245 × 10⁻⁹ m²/s | Table 3 $0.9091\times0.001414$ cm²/min |
| $H$ | 1.19537 × 10⁻⁵ mol/(m³·Pa) | Table 3 $0.5985\times0.04536$ volumes per volume per atm. Conversion assumes a dry STP reference of 0 °C, 101325 Pa, 0.02241397 m³/mol |
| $V_e$ | 1 µL | Illustrative fixed exchange volume |
| $k$ | Profile-specific s⁻¹ | Compartmental exchange rate in the exported segment, converted from min⁻¹ |

The three material coefficients use values from the repository's transcription of NEDU TR 18-01. The exposure solution and the finite-volume single-seed equation above define this teaching calculation. The radius is sensitive to the assumed seed, effective volume, material properties and temperature. Early transient diffusion, simultaneous diffusion of other gases, vapor pressure inside the N₂ cavity, elastic tissue stress, blood flow near a mobile embolus, coalescence and competition among nuclei require further measurements or model extensions. The single-gas approximation is particularly limited near the vapor pressure of water at extreme altitude. The oral chapter uses a separate exposed-water equilibrium calculation. [NEDU Table 3 transcription](../../legacy/BU_3RUT/3RUT_MBe1/3RUT_Theory.md) · [Repository parameter definitions](../../mechanistic/rut_mbe1.py) · [Bubble evolution and symptom-risk study](https://pubmed.ncbi.nlm.nih.gov/7580767/)

## Clocks and verification

The public function `seedBubbleAt(profile, elapsedMin)` takes minutes from the start of the exposure, including prebreathe. Integration uses seconds, absolute pascals, metres and moles. Fourth-order Runge–Kutta advances radius squared and dissolved deficit on a fixed one-second grid with extra checkpoints at pressure-segment boundaries. Bisection locates the first release within a step. Queries between checkpoints run a fractional step from the preceding checkpoint. Playback rate, reverse seeks and visual chapter selection preserve this history.

For the NASA Appendix A example with the defaults above, release occurs at exposure minute 69.329. The illustrative radius is 114.42 µm at arrival at minute 75 and 114.53 µm at minute 315 during shrinkage. Under the separate NASA Table 5 exposure, the example fully dissolves during the late hold. These are outputs from specified assumptions. The original NASA and Dervay reports contain no matching individual measurements of these radii. Gas-phase appearances, tissue injury and symptoms remain distinct outcomes. [NASA pressure profile and clinical models](https://ntrs.nasa.gov/citations/20200004317) · [Dervay et al., serial Doppler measurements](https://pubmed.ncbi.nlm.nih.gov/11817616/)

The tests exercise analytic pressure-ramp release timing, fixed inventory with nonzero surface tension, the Boyle limit without diffusion or surface tension, the analytic infinite-bath diffusion law, closed exchange-volume nitrogen conservation, extinction, invalid inputs, reverse seeks, all five repository exposure profiles and 0.2-second step refinement. The accepted difference in radius at the tested profile times is 0.013 µm. This tolerance measures numerical refinement on these examples. Empirical precision would require paired individual pressure, gas and bubble-size observations. Run `node --test tests/bubble.test.mjs` from the animation directory. [Numerical tests](../tests/bubble.test.mjs)

## Clinical illustrations

The moving venous markers depict iliac return through the inferior vena cava, right heart and pulmonary arterial bed. A selected PFO can provide right-to-left passage at the atrial septum. The independent transpulmonary illustration changes from venous-side to arterialized coloring after the schematic distal bridge, on the pulmonary venous return side. Both then reach the left atrium, left ventricle and aortic outflow. Transit time and marker count are authored for legibility. The conditional right-to-left routes describe anatomy. A participant's shunt status and any measured bubble physiology require independent observations. [Human altitude echocardiography](https://pubmed.ncbi.nlm.nih.gov/8908349/)

The cerebral route follows the connected interior of the two exported BodyParts3D surfaces for the left internal carotid and left anterior cerebral arteries. The 166 control points span 125.1 mm along an approximate lumen centerline extracted from a 0.2 mm occupancy grid. Linear interpolation preserves each checked segment. A second geometric check tests 1,910 points against the original triangles at a maximum spacing of 0.075 mm. The marker exits the proximal anterior cerebral artery toward smaller vessels. Distal microvascular impaction lies outside this atlas segment. The cerebral path appears only for a selected right-to-left branch. [Reproducible centerline check](../qa/renderer-cerebral.py) · [Source anatomy and license](../public/meshes/CREDITS.txt) · [Human A1 cadaver dissection](https://pmc.ncbi.nlm.nih.gov/articles/PMC9345093/)

The thoracic inset uses an enlarged, drawn transverse section with narrow posterior gray horns above, broader anterior horns below and an anterior median fissure. An amber marker identifies a posterolateral white-matter region for inspection. Its dimensions carry no measure of injury. The inset attaches to a thoracic landmark on the reconstructed cord within the vertebral canal. Experimental animal decompression work describes local tissue gas and obstruction of epidural venous drainage as possible contributors to spinal damage. The inset remains available independently of cerebral arterial transport. Human MRI supports the gray/white orientation. Translation of these animal mechanisms to a particular hypobaric clinical event remains uncertain. [Human PAM50 spinal template, Fig. 5](https://pubmed.ncbi.nlm.nih.gov/29061527/) · [Francis et al., spinal pathology](https://pubmed.ncbi.nlm.nih.gov/3385440/) · [Hallenbeck et al., epidural venous obstruction](https://www.neurology.org/doi/10.1212/WNL.25.4.308)

The oral scene depicts a separate local phase change. Each vapor interface is placed on the final rendered film at the dorsal tongue surface and oriented along the local triangle normal. Bent H₂O symbols illustrate optically clear vapor entering the oral air. Film thickness, individual molecule size and emission rate are enlarged or schematic. Actual saliva temperature, solutes and pressure history influence the response. [Eyewitness NASA oral history, p. 17](https://historycollection.jsc.nasa.gov/JSCHistoryPortal/history/oral_histories/McMannHJ/McMannHJ_1-25-02.pdf#page=17) · [Mesh and film registration test](../blender/verify_exports.py)


## Young-Laplace sign audit (2026-12-09)

The free sphere already uses positive internal overpressure. Doolette's [2026 commentary](https://doi.org/10.3389/fphys.2026.2051990) corrects a reversed sign in the Imbert static-metabolic-bubble hypothesis. For fixed absolute liquid pressure and positive surface tension, an undersaturated or exactly saturated bath has no finite positive spherical diffusive equilibrium radius. At positive supersaturation a critical radius separates outward from inward diffusion under the fixed-bath assumption. This animation uses pure nitrogen, not total physiological gas and vapor tensions, and its sheltered seed is an explicitly assumed condition. The [equation audit](../../docs/dcs-surveillance-2026-12-09-young-laplace.md) records the scope; its additional boundary tests run in the project CI. Solver, parameters and reference profiles are unchanged.
