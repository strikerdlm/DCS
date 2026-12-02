# A local pulmonary nitrogen-exchange experiment

The lung scene samples the selected altitude profile once, then follows eight seconds of local perfusion. It prescribes 24 pre-existing venous nitrogen seeds only after the profile has developed a positive tissue-to-ambient nitrogen excess. Their number, sizes and injection times define the experiment. Human Doppler grades provide an independent observation of venous gas, with no conversion into seed number, radius or arterialization probability. [Exposure model](../model/README.md) · [Doppler observations](doppler-and-group-outcomes.md) · [Pulmonary implementation](../model/pulmonary.ts)

## Gas boundaries and units

The exposure clock supplies absolute body-experienced pressure, dry inspired nitrogen fraction, gas switches and the repository's compartment washout rates. The local model subtracts the 37 °C water saturation pressure before computing its ideal, well-ventilated alveolar nitrogen reference, $P_A = F_{N2}(P_{amb}-6.2823~\mathrm{kPa})$. A parallel mathematical reservoir begins at sea-level humidified air equilibrium. It follows each segment's actual washout rate and linearly changing humidified gas target. The reservoir supplies an illustrative mixed-venous inlet. Measured alveolar ventilation, metabolic gas production, regional ventilation/perfusion ratios and a measured mixed-venous sample would be needed to assign these tensions to a person. The original dry-gas NASA endpoints retain their source conventions. [Human nitrogen uptake and elimination measurements](https://pubmed.ncbi.nlm.nih.gov/28323592/) · [NIST saturated water, table 1](https://www.nist.gov/system/files/documents/srd/NISTIR5078-Tab1.pdf)

Once ambient pressure reaches or falls below 6.2823 kPa, no positive dry-gas budget remains for this humidified reference. The model returns an unavailable state for local pulmonary exchange, tracer motion and per-pass inventories. It keeps the source profile's atmospheric pressure and independent exposed-water calculation. At pressures just above that boundary, gas availability is a thermodynamic comparison only. The model has no oxygenation, survival or functional-ventilation endpoint.

| Quantity | Value used | Basis |
| --- | --- | --- |
| Whole-blood N₂ Bunsen coefficient | 0.01277 mL STPD gas per mL blood at 1 atm | Farhi, Edwards and Homma measured whole-blood nitrogen solubility at 37.3 °C. The reported mean hematocrit was 45.2%. This coefficient corresponds to approximately 0.005623 pmol/(nL·kPa). The simulation uses it at 37 °C. [Primary experiment, pp. 97–106](https://doi.org/10.1152/jappl.1963.18.1.97) · [NIST compilation of original measurements, p. 285](https://srdata.nist.gov/solubility/IUPAC/SDS-10/SDS-10.pdf#page=330) |
| Effective diffusivity | $2.1\times10^{-9}$ m²/s | Aqueous surrogate for dissolved nitrogen. Real blood and lung tissue have different diffusion barriers. [Nitrogen diffusion measurements in water](https://doi.org/10.1021/je60032a036) |
| Bubble interface tension | 30 mN/m | Assumed constant effective surface tension. Duncan and Needham experimentally varied aqueous interface tension from 25 to 72 mN/m. A pulmonary embolus can carry an evolving protein layer and nonspherical surface. [Single-bubble dissolution experiment](https://pubmed.ncbi.nlm.nih.gov/15835125/) |
| Temperature and vascular pressure | 310.15 K; vascular gauge pressure 1.6 → 0.8 kPa along the route | Assumed isothermal fluid with a prescribed axial pressure gradient. No local pressure measurement was available for the atlas or source exposure. |
| Exchange unit and membrane | 0.040 nL per ordinary lane, 180 µm² effective area and 1 µm effective thickness | Each lane represents a locally mixed perfused unit in a connected bed. These effective parameters are assumptions. A 0.10 nL afferent blood compartment supplies the proximal queue. The bypass has a separate 0.40 nL blood compartment. Both have zero alveolar exchange area. |
| Unobstructed ordinary-lane transit | 0.80 s reference; 0.46 s faster-flow sensitivity | The sensitivity uses Warren et al.'s measured-group mean at their lowest exercise workload in endurance athletes. Their resting mean was 1.05 s. The simulator applies those times to a local anatomical path. Trapping can lengthen an individual tracer's residence. [Primary exercise study](https://pubmed.ncbi.nlm.nih.gov/1798377/) |
| Conditional bypass | 27 µm conduit radius, 0.65 s nominal transit | Assumed local geometry and timing. Lovering et al. demonstrated passage of 50-µm solid microspheres in some isolated human lungs. The experiment cannot assign gas bubble passage fractions to this exposure. [Isolated human and baboon lungs](https://pubmed.ncbi.nlm.nih.gov/17142338/) |

## Exchange law and conservation

Blood stores dissolved nitrogen according to $N_b = \alpha V_b P_b$. The ventilation boundary exchanges dissolved gas across the membrane with conductance $G = D \alpha A/L$. Signed flux $G(P_b-P_A)$ is positive toward alveolar gas. Breathing oxygen can favor elimination. Switching back to air after oxygen preparation can reverse the direction. Perfusion brings in dissolved nitrogen and carries it away at the local blood tension.

At each gas–liquid interface the model recovers the equivalent spherical radius from $nRT = (4\pi/3)(P_{liquid}r^3+2\sigma r^2)$. The free-seed nitrogen flux into the bubble is the quasi-steady spherical Fick result $4\pi D r \alpha[P_b-(P_{liquid}+2\sigma/r)]$. An interfacial loss enters the local blood inventory. A gain consumes the corresponding amount from blood. This approximation omits the early transient diffusion layer, multigas composition, coalescence and contact-line or wall-deformation mechanics. All displayed gas amounts are picomoles, radius is in micrometres, and flux is in picomoles per physical second. [Epstein and Plesset, 1950](https://doi.org/10.1063/1.1747520) · [Experimental dissolution measurements](https://pubmed.ncbi.nlm.nih.gov/15835125/)

The solver splits open-pool advection and membrane exchange from finite-pool bubble diffusion. Advection and membrane exchange use the exact constant-boundary solution and its time integral. Simultaneous bubble demands are limited by the available dissolved mass. The default substep is 2.5 ms, with injection and cache boundaries honored explicitly. Each control-volume pass checks conservation through this inventory equation.

```text
initial blood + perfused inlet + injected free gas
    = remaining blood + remaining free gas + perfused outlet
      + free-gas outlet + net transfer to alveolar gas
```

The numerical ledger has no unknown sink for particles that reach the outflow. Markers that completely dissolve have zero free-gas inventory. Tracers that exit retain their solved exit radius, amount, time and route.

## Retention and transport

The three registered ordinary paths are about 384, 379 and 405 µm long. Their minimum lumen radii are 3.251, 2.850 and 3.600 µm. Centreline arc length orders the geometric comparisons. The committed radius tables reproduce the Blender route samples to within 0.015 µm. A seed advances until it no longer fits or encounters the previous seed. The common 60.22-µm inlet and each individual lane constrain overtaking. Upstream gas centers are spaced by their solved radii on the proximal continuation of the inlet and exchange with afferent blood. The solver reports their distances behind the cut plane and keeps them in the ledger. Shrinkage can permit subsequent migration. The experiment follows contact and equivalent radius with prescribed local perfusion. Actual elongation, endothelial adhesion, pressure-driven squeezing, red-cell collisions, downstream redistribution and hydraulic arrest would require a coupled blood-flow model. [Geometry export](../public/meshes/alveolar.json) · [Numerical geometry checks](../tests/pulmonary-model.test.mjs)

The ordinary and faster ordinary cases both require tracers to traverse the physical capillary lumen. The optional wider intrapulmonary conduit connects venous and arterial blood and carries no alveolar membrane flux. In the PFO scenario the same designated tracers bypass the lung through a separately selected cardiac route. Bypass timing and local blood exchange are deliberately identical in these two controlled comparisons. The model assumes a permissive pressure gradient for the selected PFO scenario. Neither route sends intact bubbles through the respiratory membrane. A canine study measured pulmonary filtering of gas and passage under specific experimental loading or vascular interventions. A human altitude study detected left-heart gas without identifying a route in every subject. [Butler and Hills, 1979](https://pubmed.ncbi.nlm.nih.gov/533747/) · [Pilmanis et al., 1996](https://pubmed.ncbi.nlm.nih.gov/8908349/)

## Example at the guided extreme-profile inlet

At exposure minute 30.8164207336, the atmosphere is 22.35859 kPa at 36,342 pressure feet. The ideal humidified alveolar N₂ reference is 12.70027 kPa and the modeled venous inlet is 70.84803 kPa. To illustrate transport before late obstruction, 21 prescribed seeds spanning 5.70–6.20 µm in initial radius arrive at quarter-second intervals starting at 0.20 s. Each starts below the 7.1-µm feeder-junction radius and above the three narrowest lumen radii. Three larger seeds (9, 12 and 14 µm) arrive at 6.10, 6.60 and 7.10 s. The late tail makes upstream lodging visible without obscuring all earlier capillary flow. This sequence was chosen for visual explanation. Its counts and size distribution have no measured physiological frequency.

On a 50-ms sampling grid the ordinary model shows gas centers beyond the shared afferent segment and within all three septal lanes for 5.40 of the eight seconds. Its maximum is seven distinct intraseptal tracers at 5.35 s. The faster ordinary model reaches nine at 5.05 s. With the wide route selected, the ordinary branches still reach six at 3.60 s. These numerical checks exclude the proximal queue, the dedicated bypass and the common venular outflow.

| Local setting | Exited with free gas | Dissolved | Retained or queued | Equivalent radii at exit |
| --- | ---: | ---: | ---: | --- |
| Ordinary 0.80-s capillaries | 0 | 21 | 3 | No free-gas exit |
| Faster 0.46-s ordinary capillaries | 20 | 1 | 3 | About 0.5–3.0 µm |
| Wider conditional intrapulmonary route | 4 | 18 | 2 | About 9.4, 9.0, 9.3 and 14.1 µm |
| Selected PFO bypass | 4 | 18 | 2 | Same designated bypass seeds and local assumptions |

The final categories reproduce at 5.0, 2.5 and 1.25 ms in the reference snapshot. Halving the production step changed the calculated exit radii by less than 0.11 µm and mean capillary nitrogen tension by less than 0.12 kPa. The tests check individual gas–blood transfers and total conservation to $10^{-10}$ pmol, and recover the analytical bubble-free exchange solution. The counts reflect a chosen challenge and geometry. No human probability follows from a fraction such as 20/24. [Executable checks](../tests/pulmonary-model.test.mjs)
