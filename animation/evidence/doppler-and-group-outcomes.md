# Serial Doppler observations and group outcomes

## A source study with repeated examinations

Dervay and colleagues studied lower-limb exercise before decompression. Twenty participants completed all three arms of the crossover. Participants performed 150 knee bends over ten minutes, at differing times in a two-hour sea-level rest period without oxygen prebreathe. They breathed oxygen from ascent and remained seated at 6.2 psia (about 22,000 ft) for 120 minutes. At each 15-minute check the seated participant flexed the right hip and knee three times before 30 seconds of precordial Doppler monitoring, then repeated the maneuver on the left. The experiment has its own altitude clock. [Original paper, methods pp. 23–24 and Table III p. 25](https://asma.kglmeridian.com/downloadpdf/view/journals/asem/73/1/article-p22.pdf) · [NASA record](https://ntrs.nasa.gov/citations/20040088498)

Table III supplies each visit's first VGE detection time, first Spencer grade and highest grade across the exposure. At any check the numerator below counts previously or newly detected participants in that specific arm. A newly detected participant contributes once. The same 20 people appear in each column. The three incomplete visits belong to separate participants outside the complete-crossover denominator. [Versioned source cells](doppler-v1.128/dervay_doppler_visits.csv) · [Trial scopes](https://github.com/strikerdlm/DCS/blob/44dacddf77b41759eb4d52051471cd99f90c78a7/data/chamber/v1.128/trial_scopes.csv)

| Minutes at 6.2 psia | 120 min rest | 60 min rest | Immediate |
| ---: | ---: | ---: | ---: |
| 15 | 1/20 | 2/20 | 3/20 |
| 30 | 1/20 | 3/20 | 7/20 |
| 45 | 4/20 | 5/20 | 8/20 |
| 60 | 5/20 | 5/20 | 9/20 |
| 75 | 5/20 | 7/20 | 9/20 |
| 90 | 5/20 | 8/20 | 10/20 |
| 105 | 6/20 | 8/20 | 10/20 |
| 120 | 6/20 | 8/20 | 10/20 |

Grades I–IV describe the first positive precordial recording. The highest grade describes the complete visit. Neither field gives the grade at every later examination. Before minute 15 the atlas returns an unobserved value. Scrubbing between examinations retains the previous check's timestamp and count. The acquisition schedule interval-censors *first detection* and cannot recover the instant or tissue site of nucleation. The source's Figure 2 describes high-grade measurements among the ten participants who ever exhibited VGE. It uses a different denominator from Table III. The animation's quantitative display uses the frozen Table III extraction. [Figure 2 and Table III, published p. 25](https://asma.kglmeridian.com/downloadpdf/view/journals/asem/73/1/article-p22.pdf#page=4) · [Reconstruction](../model/export_doppler.py)

Source PDF SHA-256 `e0fb072220cc5056328420d34cf2e295c52c177708c886fcef9d732da510bb59`. The versioned UTF-8/LF input SHA-256 is `e7070ddc3df55700ee1609ecbe7afb8bd6e0d0c050f7f32a3294e6d51d417f25`. The export checks the input manifest, identifies the complete arms, and counts first detections at the eight actual observation times. The visualization adds zero research cohorts or original outcome extracts. [Bundled input checksum](doppler-v1.128/manifest.json) · [Original supplement manifest](https://github.com/strikerdlm/DCS/blob/44dacddf77b41759eb4d52051471cd99f90c78a7/data/chamber/v1.128/manifest.json)

## Within-person comparisons in the explorer

**Paired Doppler detections** compares the same 20 crossover completers at each
observed check. Within each row, both conditions, first only, second only and
neither partition those 20 people. The signed difference is the first condition's
cumulative detection proportion minus the second's, in percentage points. At
60 minutes, 5/20 were detected in each of the two rest conditions (60 and 120
minutes of rest), yet 2/20 were detected in each condition only. The three
incomplete visits are outside all paired rows. The first-detection clock does
not establish a clinical DCS diagnosis or support predictions for other profiles.

### Precision at the final Doppler check

The atlas adds an exploratory 95% confidence interval for each paired difference
at the scheduled 120-minute check (Wilson score limits with a continuity-corrected
paired correlation, [Newcombe 1998, method 10, pp. 2639–2642](https://www.site.uottawa.ca/~nat/Courses/csi5388/Newcombe.1998.pdf#page=5)).
The contrasts share the same 20 completers. The intervals describe the precision
of each unadjusted comparison separately; period and carryover effects were not
modeled, and the intervals do not provide simultaneous coverage.

| First minus second rest condition | Cumulative detections | Difference, pp | 95% CI, pp |
|---|---:|---:|---:|
| Immediate vs 120 min | 10/20 vs 6/20 | +20 | −0.07 to +37.41 |
| Immediate vs 60 min | 10/20 vs 8/20 | +10 | −5.69 to +24.54 |
| 60 vs 120 min | 8/20 vs 6/20 | +10 | −10.90 to +29.64 |

Earlier checks show their matched counts and point estimates. All intervals
refer to first Doppler detection by the end of the source exposure, a venous
gas endpoint distinct from symptomatic DCS. The clinical model and evidence
datasets retain their original inputs and estimates.

Rebuild or verify the aggregate export from `animation/` with
`python model/export_doppler.py --check`. Run the exporter tests with
`python -m unittest discover -s tests -p test_export_doppler.py`.

## Forecast support by exposure

| Reference profile | Four-hour group symptomatic DCS | Four-hour group any VGE | Four-hour group grade IV VGE |
| --- | ---: | ---: | ---: |
| 6.0 psia, Appendix A preparation | 19.13% (Eq. 7) | 58.75% (Eq. 5) | 33.44% (Eq. 6) |
| 6.5 psia, Table 5 preparation | 3.10% (Eq. 7) | Outside supported Doppler protocol | Outside supported Doppler protocol |
| 4.3 psia, resting oxygen preparation | 22.72% (Eq. 4) | 61.18% (Eq. 5) | 35.98% (Eq. 6) |

These are outputs of the repository's published human oxygen-chamber reference equations. Each depends on the named complete protocol, preparation, plateau activity and reference population. Changing pressure while holding the other inputs different precludes attribution of the differences to pressure alone. The Grade IV endpoint overlaps any VGE. Each equation estimates a cumulative event within its supported surveillance window. Local bubble volume, arterialization and patient-specific DCS subtype have no fitted outcome here. [NASA/TP-2020-220529, §5, Table 5 and Appendix A](https://ntrs.nasa.gov/citations/20200004317) · [Equation and operational scope](../../docs/aviation-profile.md)

For the ten-minute air-training profile, Conkin et al.'s original JSC records provide descriptive context. One symptomatic DCS case occurred in 148 Profile III student-exposures in 2012–2016 (6.76 per 1,000, calculated). This was a refresher profile with rapid ascent from 8,000 to 25,000 ft, different gas transitions and diagnoses during or after training. The source does not establish a common event-free follow-up duration. The 148 exposures do not establish 148 unique attendees. The comparison leaves the simulated profile's clinical and Doppler probabilities unavailable. “Profile III” names the source's training procedure. [Original NASA APT Profile Review and Table I, pp. 942–944](https://asma.kglmeridian.com/downloadpdf/view/journals/amhp/89/11/article-p941.pdf#page=4) · [Versioned JSC extraction](../../data/chamber/v1.4/observations.csv)

The 63,000-foot direct-pressure illustration has no eligible local numerator, denominator, prediction or Doppler clock. The tissue and exposed-water pressure calculations can accompany the illustrative anatomy. Previously detected venous or arterial gas in another cohort cannot assign events to this case.
