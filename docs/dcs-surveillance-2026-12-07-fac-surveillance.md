# FAC chamber surveillance extension — 2026-12-07

This is a research-only observation contract, not a diagnostic classifier or a DCS probability model. The [targeted intake](../data/chamber/publication-review/retrievals-2026-12-07-fac-surveillance.json) contains two supplementary retrievals; both await independent reconciliation with private bibliographies. No changes to formal PRISMA counts, human decisions, incidence cohorts, fitted events, denominators, coefficients or held-out evaluation. Predictor completeness and participant overlap are unknown.

## Evidence and extraction limits

* Duke NASA Exercise Prebreathe Study, [NCT07702539](https://clinicaltrials.gov/study/NCT07702539), [institutional protocol summary](https://es.dukehealth.org/clinical-trials/directory/pro00120426): protocol evidence only. Three planned study sessions, approximately one hour of oxygen prebreathing and six hours of simulated EVA with ultrasound; no outcome counts. Distinct registration from NCT06740305; participant overlap unresolved. Prioritize future results and paired exposure identifiers. Direct registry content was not accessible; dates from a secondary registry mirror. No clinical fitting data.
* Shih et al., [10.1093/milmed/usag551](https://academic.oup.com/milmed/advance-article/doi/10.1093/milmed/usag551/9185674), published 2026-12-03: 188 cadets, 376 paired training records; hypoxia at 25,000 ft for up to six minutes. Indirect evidence for symptom and oxygenation capture. DCS outcomes unreported, so 376 records cannot be interpreted as DCS-negative exposures. Table 1 refresher 4.0–4.9 minute TUC count is printed as 244 (23.4%); Table 4 initial dizziness count is printed as 97 (48.4%). Verify against original PDF or correction; do not reconstruct counts. The reported 31.9%, 30.9% and 28.7% for warmth, dizziness and paresthesia represent both-session recurrence, not pooled prevalence. Indexing dates unknown. Complete PDF not verified.

## Registry usage

The existing `fac-chamber/1` snapshot accepts an optional nested `surveillance` document with `schema_version: fac-surveillance/1`. Existing snapshots omit this key from canonical serialization when absent; their hashes remain compatible. New fields:

| Field | Timing and meaning |
| --- | --- |
| aerobic_capacity | Optional VO2peak in mL/kg/min, measurement/availability timestamp, basis and source; known at baseline cutoff, frozen after first registration. |
| oxygenation | Timestamped SpO2 percent, stable observation ID, quality (usable/artifact/missing/unknown), source and availability time. |
| signals | Timestamped symptom, neurological finding, oxygen event or recompression event; explicit coded state present/absent/unknown, source and availability time. |

Use coded terms such as paresthesia, oxygen_mask_off, oxygen_restored and recompression_started; symptom resolution can be recorded as a later absent observation of the same symptom code. Define the clinical codebook locally before collection; never treat absence of a recorded symptom as a negative observation. Keep pressure, gas/mask evidence and planned/actual workload in the existing profile/segment fields. Keep independently adjudicated DCS/DCI endpoints in clinical follow-up and Doppler in its own observation collection. No patient identifiers or actual clinical records in GitHub.

Use `Surveillance.available_as_of(origin, start, dynamic=False)` for pre-exposure evidence; use `dynamic=True` for timestamp-filtered observations. Exclude artifact and unknown quality from numeric feature derivation; retain missingness. The method returns observations, not a probability. Choose a snapshot revision recorded by the analysis cutoff to avoid retrospective revision leakage. Repeated exposures remain linked by participant; split by participant and connected protocol/cohort. Later oxygen intervention or recovery observations must never enter baseline risk models. Do not train symptom discrimination without independently adjudicated DCS, hypoxia and other diagnoses. VGE and symptomatic DCS remain distinct endpoints.

## Verification

Run:
```sh
python -m pytest -q tests/test_fac_surveillance.py tests/test_fac_surveillance_registry.py
python -m scripts.fac_chamber_registry schema
python -m scripts.chamber_products --output-dir artifacts/chamber-products/2026-12-07-fac-surveillance
python -m pytest -q
```

The isolated surveillance module tests passed 10/10 in a local scratch environment (Pydantic 2.13.5). Full registry and paired database tests require a complete checkout; integration tests are supplied for CI. No live fitting, clinical threshold selection or model recalibration was performed.
