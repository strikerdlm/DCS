# 2026-12-09: Young-Laplace sign and oxygen-window audit

Base: 4bc73cbccf390ef015e600e7ad31d904bd70f730. This is an equation and input-domain correction, not a model recalibration.

## Source and equation

Doolette DJ. Commentary: Static metabolic bubbles as precursors of vascular gas emboli during divers' decompression: a hypothesis explaining bubbling variability. Front Physiol. 2026;17:2051990. [DOI](https://doi.org/10.3389/fphys.2026.2051990) | [PMID 43134517](https://pubmed.ncbi.nlm.nih.gov/43134517/). Published 2026-11-19; indexing date unverified. Equations 2-4 in publisher HTML verified. Original [Imbert et al. 2019, Eq. 4](https://doi.org/10.3389/fphys.2019.00807) has reversed pressure order; Doolette also identifies recurrence in [Imbert et al. 2026](https://doi.org/10.3389/fphys.2026.1943519). The latter review is already represented in earlier retrieval snapshots. The new commentary is a supplementary evidence lead, not a clinical data source.

For a convex, free spherical interface of positive constant surface tension gamma,

$$P_{\rm inside}-P_{\rm liquid}=\frac{2\gamma}{r}.$$

For diffusive equilibrium with total dissolved gas/vapor tension G and absolute local liquid pressure P, define Delta=G-P. A finite positive critical radius exists only when Delta>0: r_c=2 gamma/Delta. For Delta<0 (positive oxygen window, OW=P-G) the formal solution is negative; at Delta=0 there is no finite positive critical radius. Do not take an absolute value, use a negative physical radius, or substitute zero radius. The critical radius in a fixed uniform bath need not be stable: below it the diffusive driving pressure is negative, above it positive. This argument applies to a free convex sphere; concave interfaces in protected crevices and elastic tissue require their own mechanical and mass-transfer conditions. It neither rules out gas nuclei nor determines clinical DCS risk.

## Audit and changes

| Surface | Finding and disposition |
| --- | --- |
| mechanistic/rut_mbe1.py | C.7 signed total-gas supersaturation and positive-only recruitment already have the correct sign. C.11 and C.12-C.18 use positive Laplace overpressure; the pressure-closure check includes separate fixed gas and elastic terms. Preserve arithmetic order and calibrated parameters. Reject negative surface tension/critical tension factor; route the three existing curvature pressure evaluations through the validated helper. |
| mechanistic/bubble_physics.py | Explicit coherent-unit positive curvature pressure and SI critical-radius diagnostic. None denotes no finite positive solution, not no bubbles or no risk. Zero tension is permitted for the curvature-pressure limit; positive tension is required for the finite critical-radius diagnostic. |
| animation/model/bubble.ts | Correct pure-N2 spherical sign, fixed seed release barrier and post-release flux; protected seed is an assumed boundary condition, not evidence for a stable free sphere. Keep solver and parameters unchanged. Add tests at undersaturation, saturation, subcritical supersaturation, exact critical threshold, growth and post-release outward diffusion. |
| animation/model/pulmonary.ts | Positive Laplace factor in gas inventory and internal pressure; no sign reversal found in inspected expressions. No change. |
| tinydcs/exposure_physics.py | Fixed nitrogen compartment metrics use signed tissue/ambient pressure history; nitrogen alone is not total dissolved gas pressure. No new oxygen-window adjustment. |
| legacy/ and frozen clinical fits | Preserve historical transcriptions, coefficients, validation splits and the existing 3RUT quantitative gate. |

The 3RUT helper receives scaled surface tension in atm and dimensionless radius. Example: 30 dyne/cm = 0.030 N/m, r=10 micrometres, curvature pressure=6000 Pa. In a uniform bath at 100 kPa liquid pressure, total gas tension 106 kPa gives this critical radius; 95 kPa and 100 kPa yield no finite positive solution. These are synthetic checks, not physiological parameter estimates.

## Verification

Executed: isolated Python helper and its exact 20-test file passed (20/20) with Python 3.13.5 in a scratch namespace package. SHA-256 of both files was checked against staged content. One existing evidence snapshot digest was verified before adding the new manifest entry. A complete checkout could not be cloned in the execution environment (GitHub DNS unavailable).

Pending repository CI and paired build:

```sh
python -m pytest -q tests/test_bubble_physics.py tests/test_rut_accuracy.py
node --test animation/tests/bubble.test.mjs
python -m pytest -q
python -m scripts.chamber_products --output-dir artifacts/chamber-products/2026-12-09-young-laplace
```


One supplementary retrieval occurrence; distinct report increment provisional until pair build and private bibliography reconciliation. Zero new independently eligible clinical cohorts, verified denominator pairs, formal screening decisions, effects, appraisals, fitting events or event-free exposures, unique case links, resolved overlaps or scorable external strata. Completeness denominators unknown. No frozen data or fit changed. No paired release ID or repository-wide test result claimed before CI. NEPTUNO is outside this targeted physics change.
