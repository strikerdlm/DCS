# Evaluation of advisory title and abstract screening

The team specified this comparison on 29 November 2026, after the advisory tiers and the six development seed results were known and before collecting the independent human votes for this evaluation. The primary inventory comprises 2,842 provisional formal report identities. Report the 30 purposively selected supplementary records separately. The independent unit for screening is the frozen occurrence key. Several reports can describe one cohort.

1. Retain the issued evidence view, model versions, prompts and run IDs. Give both reviewers independent copies. Assign each of the three models the same eligibility question and available evidence. Save their predictions by occurrence key before revealing the human decisions.
2. Assess whether a study merits full-text review for symptomatic DCS during operational hypobaric chamber training. Retain plausible reports about incidence, within-program staff–trainee comparisons, risk factors or linked observations even when the abstract lacks counts. Record 1 to advance, 0 to recommend exclusion, and blank for pending. Record full-text eligibility, exclusion reasons and cohort overlap through the formal review workflow.
3. Compare the two independent human packets. Resolve disagreements using a private CSV with columns `record_key,decision,reviewer,decided_on,rationale`. Use an ISO date and retain the signed or dated source of each resolution. Human agreements and resolved disagreements define the title/abstract reference.
4. Compare each model and the three-vote majority with the human reference. Evaluate the two frozen rule-based thresholds separately: the 51 formal advance records, then those 51 plus the 272 clarification records. The first threshold covers 51/2,842 records and the second covers 323/2,842. Report the number classified, human advances, true positives, false positives, missed advances and recall. Leave recall pending until all records in that inventory have a human decision and a prediction. A completed inventory with zero human advances has undefined recall.
5. Review each missed advance at full text and trace any independent eligible cohort, source-backed denominator or comparable effect to its analysis record. Report those downstream counts once eligibility and overlap are adjudicated. Prioritized retrieval can begin immediately while both humans continue screening the full inventory.

Run the evaluation without arguments to inspect the frozen baseline. Add the private inputs when available. The majority is recomputed from the three inputs by key.

```sh
python -m scripts.evaluate_chamber_screening
python -m scripts.evaluate_chamber_screening --packets reviewer_1.sqlite reviewer_2.sqlite --resolutions adjudications.csv --models model-runs.xlsx
```
