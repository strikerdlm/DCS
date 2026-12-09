# RF-013: Chamber report retrieval audit

Build an **offline**, opt-in acquisition queue from existing publication-review
retrieval receipts, curated report aliases, the full-text index and the recorded
PRISMA snapshot. The command prints to stdout and never downloads files, changes
inputs, creates screening decisions, admits clinical outcomes or modifies a model.

```sh
python -m scripts.chamber_retrieval_audit --format json > /tmp/dcs-retrieval-audit.json
python -m scripts.chamber_retrieval_audit --format csv > /tmp/dcs-retrieval-audit.csv
python -m unittest tests.test_chamber_retrieval_audit
```

Use JSON for evidence history and CSV for one queue row per resolved report or
unresolved occurrence. Report identity uses explicit curated aliases, exact
normalized DOIs or recognizable dedicated report accessions; a shared volume,
similarly worded title or related cohort does not imply one report. Conflicting
unresolved links remain separate. Duplicate copies of an identical logged
occurrence collapse; distinct attempts remain visible. Latest attempt is by
recorded date, then stable occurrence ID for same-date ties (not times of day).

Evidence follows increasing strength: citation or metadata lead;
indexed or publisher article text; documented historical custody; recorded
original verification; and local indexed PDF hash match. A later failed attempt
remains visible without erasing stronger historical evidence. A missing or
mismatched original in this checkout requests a custody recheck; it is not a
claim that the report is inaccessible elsewhere. A hash match attests local
bytes against the index, not accurate OCR, complete report-level extraction,
correct endpoint or eligibility. A separately recorded rights basis is
visible where documented; access is not permission to redistribute.

For example, PR #304's nitrogen tracer receipt is supplementary and stays at
the indexed-text stage, with original verification still pending. The
`observed_in_formal_search` flag requires an explicitly formal search receipt;
it is not a screening outcome. The recorded PRISMA snapshot is read through
unchanged, including null counts. The acquisition queue totals combine resolved
identities and unresolved entries; they are not PRISMA report totals. See
[PRISMA 2020 explanation and elaboration](https://www.bmj.com/content/372/bmj.n160)
for the distinction among records, reports and studies.

The audit itself uses only the Python standard library. No hosted parser,
credentials, or participant data are needed.
