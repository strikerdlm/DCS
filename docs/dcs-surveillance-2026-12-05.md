# 2026-12-05 surveillance: indirect methodological evidence

Schirato SR, Pieri M, Pelliccia R, Marroni A, Balestra C, Chaui-Berlinck JG. *A gradient-based optimization model for predicting decompression sickness risk*. Front Physiol. 2026;17:1852640. Published 18 June; corrected 22 June 2026. [DOI](https://doi.org/10.3389/fphys.2026.1852640) · [Publisher PDF](https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2026.1852640/pdf) · [PMID 42416405](https://pubmed.ncbi.nlm.nih.gov/42416405/).

## Evidence disposition

Indirect hyperbaric research; not an independent hypobaric exposure cohort, not a staff–trainee comparison. Record the retrieval in the supplementary register; do not modify formal PRISMA decisions or add cases to the clinical model. The exact DOI was absent from the inspected curation and returned no code-search matches in either repository; exhaustive novelty remains unverified. The three additional metadata-verified leads (Wang, Imbert and Jin, 2026) remain pending complete PDF retrieval. See the [dated retrieval snapshot](../data/chamber/publication-review/retrievals-2026-12-05-methodological-surveillance.json). Known Ben-Ari and Garbino records already occur in curation; do not reimport their cohorts.

## Numerical audit

The five-compartment model fits 924 XVal-He-9 probability-labelled diving profiles, not 924 observed binary outcomes. Table 5 (p. 7) reports MAE/RMSE of 0.535/0.694 percentage points overall and 0.531/0.702 points in the test set. The distinct high-risk diving evaluation reports 31 exposures and three symptomatic DCS cases (p. 1; pp. 6–9). Table 7 (p. 9) gives mean prediction 4.86% and observed 9.38%. The raw count implies 3/31 = 9.6774%; expected events based on the rounded mean = 1.5066; observed/expected = 1.9912 (approximate). Retain the published number separately, not as the raw fraction. The reported bootstrap bounds and Table 7/Figure 8 are not consistent enough to substitute for a fresh interval. A naive exact binomial interval is illustrative only because diver-level dependence and outcome linkage are not available. AUROC, clinical Brier score, and individual calibration slope/intercept cannot be recovered from aggregates.

## Model consequences

- Use `tinydcs.metrics.aggregate_event_audit` for descriptive group-level observed/expected reporting; only request exact binomial bounds when independent Bernoulli exposure assumptions are defensible. Do not treat this diagnostic as clinical validation or an individual prediction interval.
- Maintain separate reference-label fidelity (MAE/RMSE), physiological evaluation (nitrogen kinetics and VGE), and clinical endpoint performance. For prospective claims, freeze participant/protocol/site/time partitions; retain a truly independent intended-setting cohort.
- Evaluate previous pressure/gas history and time since prior exposure as candidate research features, not fitted effects from this diving report. Retain measured absolute pressure at the Bogotá chamber origin, residence history, oxygen prebreathing and mask breaks, actual or prospectively planned pressure trajectories, and workload by segment. Only information available at the forecast origin can enter a prospective fit. Separate symptomatic DCS and VGE endpoints, their horizons and acquisition methods.
- Do not import hyperbaric half-times, thresholds, coefficients or the O:E ratio into altitude risk estimates. The observed discrepancy and possible repetition effect motivate an independent evaluation, not recalibration. Predefine grouped/cluster uncertainty, missing history sensitivities, external calibration and independent test cohorts before fitting.

## Intake delta

Four targeted search occurrences; one publisher PDF verified, three pending; zero newly adjudicated independent operational cohorts, denominator pairs, compatible role effects, formal decisions, or result-level human appraisals. No new known overlaps resolved. No new eligible hypobaric fitting events or non-events; no added scorable external cohorts. Predictor and participant linkage coverage unchanged (no new eligible exposure denominator). No generated database files or canonical synthesis edits; paired builds must be verified by CI/local run before release.
