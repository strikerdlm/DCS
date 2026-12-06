# December 5 evening / December 6 morning surveillance and protocol precision

## Evidence disposition

This is a supplementary retrieval and research-methods update, not a new formal search export or independent human eligibility decision. See the [versioned snapshot](../data/chamber/publication-review/retrievals-2026-12-06-protocol-precision.json).

| Reference | Status and contribution |
| --- | --- |
| Lam AZ, Sanders RW, [NTRS 20260004151](https://ntrs.nasa.gov/citations/20260004151), dated July 1, 2026 | Previously registered v1.15 lead. Public 26-page [indexed manuscript](https://ntrs.nasa.gov/api/citations/20260004151/downloads/v2_Neurologic%20Decompression%20Illness.pdf) recovered; live page rendering failed on recheck. NASA lists thesis/dissertation; journal publication not confirmed. Two hypobaric cases mentioned in abstract (p. 2); prior extraction of details pp. 5–7 and prognosis data pp. 10–20 remains pending page-image confirmation. Identity linked to old report, not to any unique case. No new count or denominator. |
| NASA OCHMO-TB-037 Rev D, 5 October 2026, [PDF](https://www.nasa.gov/wp-content/uploads/2023/12/ochmo-tb-037-decompression-sickness.pdf) | Already indexed technical reference; 19 pages, p. 12 visually rechecked. Supplies zero-event research precision benchmark; no outcome cohort. |
| Marroni et al. (2026), [10.5603/imh.108038](https://doi.org/10.5603/imh.108038) | Hyperbaric regression lead. Prior indexed PDF text recovered, live publisher PDF failed. Metadata only in register. No imported coefficients, ORs, discrimination statistics or case counts. |
| Jin et al. (2026), [10.3390/biom16091339](https://doi.org/10.3390/biom16091339) | Previously indexed; publisher download failed and PMC challenge blocked verification. Mechanistic lead, not a clinical cohort. |
| Correspondence and two UC Davis conference leads | Bibliographic leads only; acquire complete documents and resolve identities before quantitative use. |

Wang and Imbert remain pending in the December 5 snapshot. No newly verified live PDF study with eligible hypobaric clinical counts. No independently verified availability date. Lam's two cases require case-level crosswalk to NASA Exploration Atmosphere records before counting; an absent denominator precludes incidence fitting. Diving severity cohorts are not hypobaric exposure denominators.

## Implemented: prospective research precision

NASA p. 12 describes fewer than 4% DCS probability with 95% confidence, with zero events, and reports 74 frequentist exposures or 47 Bayesian exposures with historical prior information. It also describes separate serious-DCS and VGE criteria. The brief is reference material, not authority to certify FAC training, and the 47-exposure calculation lacks enough prior detail to reproduce.

For fixed n independent, common-risk, completely observed Bernoulli exposures and zero cases, the one-sided exact upper bound is 1 - alpha^(1/n), alpha = 1 - confidence. The smallest n strictly below the chosen target is floor(log(alpha)/log(1-target)) + 1, checked numerically against the bound. At 95% confidence and a 4% target, n = 74; at a 1% target, n = 299. These are conditional event-free precision targets, not power calculations or a prescribed enrollment size. Optional stopping invalidates this fixed-sample interpretation. Repeated instructor exposures, heterogeneous profiles and incomplete ascertainment invalidate a simple IID count; do not replace n by an arbitrary effective sample size or the number of people without changing the estimand.

```sh
python -m tinydcs.protocol_precision --target-risk 0.04
python -m tinydcs.protocol_precision --target-risk 0.04 --exposures 74 --events 0
# Illustrative only; declare assumptions only after documenting them:
python -m tinydcs.protocol_precision --target-risk 0.04 --exposures 74 --events 0 --assume-iid-common-risk --complete-followup --fixed-sample
python -m pytest tests/test_protocol_precision.py
```

The default assessment abstains on inference. The flags are explicit assertions, not proof. Nonzero events require a separate analysis; the Bayesian alternative remains unimplemented pending source prior specification and transportability. No safety/operational pass flag is produced.

## Clinical prediction research agenda (not fitted)

- Separate symptomatic DCS, adjudicated neurological DCS, and conditional deterioration following onset, with prespecified time origins and horizons. Record diagnostic certainty, neurologic findings, onset bounds, treatment timing and follow-up, including after return to site pressure. VGE grade/time is a separate physiological endpoint. Do not use post-origin measurements or treatment response as pre-exposure predictors.
- Retain measured Bogotá origin pressure, residence/history uncertainty, planned gas switches and prebreathing, pressure-time trajectory, activity/perfusion and prior exposure intervals. Compare a frozen history-free model to a history-dependent candidate using identical participant-grouped splits. Carry forward residual nitrogen only when prior profiles and their origin availability are documented. Separate true unknown history from equilibrium assumptions.
- Do not infer individual hypobaric susceptibility or transfer diving effect estimates. Plan hierarchical or cluster-aware evaluation conditional on sufficient independent clinical events, compatible outcome windows and a separate test set. Report discrimination/calibration only if estimable, prevalence and observed/expected with uncertainty, participant and protocol coverage, and missingness sensitivity.
- For Bayesian study planning, specify and justify a prior from relevant hypobaric protocols; examine robust prior mixtures or discounting and prior predictive checks before making any claim. No 47-exposure reproduction is claimed.

## Intake delta

Eight targeted retrieval/lead occurrences, two previously indexed reports/leads revisited plus Jin already registered; five additional leads (Marroni, two correspondence, two conference). One prior technical PDF rechecked, one indexed manuscript live-render pending, six other pending acquisitions. Previously pending Wang and Imbert remain unchanged. Zero newly adjudicated independent operational cohorts, denominator pairs, formal screening decisions, compatible factor effects, result-level human appraisals, unique clinical cases, fitting events, event-free exposures, or scorable external cohorts. No resolved case overlap; one bibliographic identity linked to its legacy occurrence. No added eligible exposure denominator for predictor/linkage coverage. No canonical synthesis, clinical fitted coefficients or frozen holdouts modified. Paired database build and test status must be inspected before release.
