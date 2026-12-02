# Whole-blood surfaces at the Armstrong line

The Blender comparison places two geometrically matched, open whole-blood samples under the same pressure trace. Both surfaces start at 37.00 °C. The left stays at that temperature. In the extreme profile the right follows a prescribed linear cooling of 0.25 °C across the terminal one-second hold at 63,000 ft. The other four profiles retain 37 °C in both dishes. The camera, matched millimetre sections and material assignments let the viewer follow relief in the liquid itself. [Editable scene](../blender/armstrong-blood.blend) · [Model and construction](../blender/armstrong.md) · [Narrated native film](../public/films/armstrong-thermal.mp4)

## Equilibrium calculation

At 36, 37 and 38 °C the tabulated pure-water saturation pressures are 5.9479, 6.2823 and 6.6328 kPa. The local quadratic interpolant uses t = T − 37 in degrees Celsius and returns p_sat = 6.2823 + 0.34245 t + 0.00805 t² in kPa. Evaluation is restricted to the interval covered by the three rows. With an assumed blood water activity of 0.995, the flat-interface equilibrium reference is 0.995 p_sat. The signed margin is this reference minus the local absolute pressure. Grollman directly measured vapor-pressure depression in canine blood and plasma at 37.5 °C. The activity parameter and cooling trace in this comparison are illustrative. [NISTIR 5078, table 1, printed p. 4](https://www.nist.gov/system/files/documents/srd/NISTIR5078-Tab1.pdf) · [Grollman, 1928](https://pmc.ncbi.nlm.nih.gov/articles/PMC2140995/) · [Calculation](../model/armstrong.ts)

| At 63,000 pressure ft | Surface temperature | Local absolute pressure | Equilibrium reference | Signed margin |
| --- | ---: | ---: | ---: | ---: |
| Both specimens at arrival | 37.000 °C | 6.20864 kPa | 6.25089 kPa | +42.25 Pa |
| Left specimen at 1 s | 37.000 °C | 6.20864 kPa | 6.25089 kPa | +42.25 Pa |
| Right specimen at 1 s | 36.750 °C | 6.20864 kPa | 6.16620 kPa | −42.44 Pa |
| Example vessel, held at 37 °C | 37.000 °C | 7.20864 kPa | 6.25089 kPa | −957.75 Pa |

The interpolant reaches zero margin in the cooling specimen at approximately 36.87565 °C, 0.49739 s after arrival. This is a modeled equilibrium crossing in an imposed thermal history. The warm surface first meets its reference at a whole-foot pressure altitude of 62,859 ft. The separate 37 °C pure-water reference crosses at 62,755 ft. The vessel carries an illustrative 1.000 kPa of gauge pressure. Vascular and tissue support influence local pressure in a person. [NASA-CR-114382, appendix B](https://ntrs.nasa.gov/api/citations/19720017483/downloads/19720017483.pdf#page=118)

## Depiction and uncertainty

A positive margin drives a smooth shape key on the continuous blood surface, scaled from zero to the artist's peak shape at the warm terminal margin. At zero margin there is zero finite relief. The joint between the raised liquid and its surroundings has the same mesh and material. The sectional views sample that mesh. Seeking to an earlier exposure restores the corresponding shape and temperature. Formulae use the physical exposure clock, independently of camera speed, player speed and the enlarged physical timescale during the plateau. [Boundary tests](../tests/armstrong.test.mjs)

The actual cooling history, nucleation sites, vapor volume and transient interface motion would require bench measurements of the exposed sample. Tissue nitrogen bubbles in the earlier chapters use a separate gas-exchange model. Surface tension, depth, composition, heat transfer and kinetic lag affect boiling in a real specimen. The comparison uses a fixed activity and assumes no kinetic lag. The original [oral-surface film](../public/films/oral-edition/armstrong-line.mp4) retains its prior educational example.
