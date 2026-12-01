# Starflight Inkling — DCS three-model screening bridge

**Status:** proposed adapter; synthetic tests executed in a Linux sandbox. Live Starflight/Ollama inference and validation against the actual private release remain pending. No scientific data or decisions are modified by this addition.

## Source contracts and integration dependency

- [SKILLS.md #86](https://github.com/strikerdlm/SKILLS.md/pull/86), merged commit `1e702ab1bc0584337650251d1a45880ff9e3f96c`; worker Git blob `81ae858f6f41b7ce32f1178742b63e7993d06184`.
- [SKILLS.md #91](https://github.com/strikerdlm/SKILLS.md/pull/91) installs `ollama-inkling`. Its worker Git blob is `ac692b3b1f172e08c46608fbd4ba07bb12b0a01b`. The worker source change is the CLI error prefix.
- [DCS #283](https://github.com/strikerdlm/DCS/pull/283), merge commit `a7a0b1c0adea09f1a65abd44f30ad988320ad236`; [evaluation protocol](https://github.com/strikerdlm/DCS/blob/1aa641d623fe172e6b278ce8d9f0509f226ec337/docs/chamber-screening-evaluation.md). It is merged into `fix/rf005-review-workbook-evidence`, not into `main` at the inspected snapshot (`4f0dea33847087dcf20cf62f97ef1e9bf536152a`). Target the branch carrying #283 first; do not silently promote the stacked change to main.
- [DCS #282](https://github.com/strikerdlm/DCS/pull/282) verifies human returns against the exact issued blank evidence view.
- Expected evidence release `2a97ac1fb7fd8541128953779ae46f2cf4981aaafb591fafdbc78a49512053a3`. Inventory: 2,842 formal and 30 selected supplementary occurrences; public/private issued views differ in available text. Three model slots are advisory only. The existing 51/2,842 and 323/2,842 rule-based thresholds and clinical/review databases remain frozen.

The adapter is additive. It uses the upstream read-only `inventory()` and `inventory_hash()` on Starflight, the workbook's `Review` and `AI comparison` tabs, and the upstream Inkling `init`, `run`, `status`, `export` commands. The full source data and inference job stay local. No second inference engine or remote service is introduced.

## 1. Install on the correct branch

These are example absolute paths chosen for Starflight; adjust `$repo`, `$package`, and `$private` to the actual checked-out repository, extracted package, and approved **non-synced fixed local drive**. The existing worker path is taken from the skill documentation. No private evidence belongs inside a Git worktree, cloud-sync folder, shared folder, or GitHub issue/PR. Use encrypted storage and access controls; only the coordinator has access to model outputs. Local path/drive checks and explicit custody attestations are implemented, but the adapter cannot independently prove ACLs, encryption, or absence of sync clients.

```powershell
$ErrorActionPreference = 'Stop'
$repo = 'E:\Github\DCS'
$package = 'G:\DCS-private\adapter-package'  # extracted ZIP root; code only
$private = 'G:\DCS-private\screening-20261129'
$runner = Join-Path $env:USERPROFILE '.codex\skills\ollama-inkling\scripts\inkling.py'
Set-Location -LiteralPath $repo
if (git status --porcelain) { throw 'Use a clean worktree.' }
git fetch origin fix/rf005-review-workbook-evidence
if ($LASTEXITCODE -ne 0) { throw 'Fetch failed.' }
git merge-base --is-ancestor a7a0b1c0adea09f1a65abd44f30ad988320ad236 origin/fix/rf005-review-workbook-evidence
if ($LASTEXITCODE -ne 0) { throw 'Base does not include PR #283. Review the stack first.' }
git switch -c review/starflight-inkling-dcs origin/fix/rf005-review-workbook-evidence
if ($LASTEXITCODE -ne 0) { throw 'Branch creation failed.' }
Copy-Item -LiteralPath (Join-Path $package 'scripts\chamber_inkling_adapter.py') -Destination 'scripts\chamber_inkling_adapter.py'
Copy-Item -LiteralPath (Join-Path $package 'tests\test_chamber_inkling_adapter.py') -Destination 'tests\test_chamber_inkling_adapter.py'
Copy-Item -LiteralPath (Join-Path $package 'docs\chamber-inkling-adapter.md') -Destination 'docs\chamber-inkling-adapter.md'
python -m unittest discover -s tests -p 'test_chamber_inkling_adapter.py' -v
if ($LASTEXITCODE -ne 0) { throw 'Adapter tests failed.' }
python -m pytest tests/test_chamber_review_workbook.py tests/test_chamber_human_screening.py
if ($LASTEXITCODE -ne 0) { throw 'Upstream screening tests failed.' }
git diff --check
if ($LASTEXITCODE -ne 0) { throw 'Diff check failed.' }
```

Python 3.10+ and the repository's existing openpyxl/test dependencies are required. Use the repository's normal environment setup if imports fail. The synthetic test module has no Ollama or real evidence dependencies. The adapter pins the audited worker Git blob (LF-normalized for Windows checkout) and records the actual local worker SHA-256. A changed worker requires code review and a new protocol/version rather than bypassing the pin.

To publish the code-only change after the repository tests pass:

```powershell
git add -- scripts/chamber_inkling_adapter.py tests/test_chamber_inkling_adapter.py docs/chamber-inkling-adapter.md
git diff --cached --check
if ($LASTEXITCODE -ne 0) { throw 'Staged diff check failed.' }
git diff --cached --stat
# Inspect the staged diff: exactly the three new code/test/doc files.
git commit -m 'Add private occurrence-keyed Starflight Inkling screening adapter'
if ($LASTEXITCODE -ne 0) { throw 'Commit failed.' }
git push -u origin review/starflight-inkling-dcs
if ($LASTEXITCODE -ne 0) { throw 'Push failed.' }
gh pr create --draft --base fix/rf005-review-workbook-evidence --head review/starflight-inkling-dcs --title 'Add Starflight Inkling DCS screening adapter' --body 'Additive private screening bridge; synthetic tests only. Live inference requires Starflight. No frozen data changes.'
```

## 2. Freeze the private evidence view and pilot

Place the matched `systematic-review.sqlite` and the exact blank `issued-blank.xlsx` **already issued to both independent human reviewers** in `$private`. The workbook must be the three-model version of PR #283. If creating a new view, use the existing `python -m scripts.chamber_review_workbook export ... --model-comparison` with the custodian-approved indexed-text options before issuance; never substitute a re-created or differently enriched workbook for the actual original after review begins. Preserve the issued file byte-for-byte. Keep both human copies and their returns separately; never give the reviewers a populated AI sheet.

```powershell
$issued = Join-Path $private 'issued-blank.xlsx'
$db = Join-Path $private 'systematic-review.sqlite'
$run = Join-Path $private 'run-v1'  # must not exist
$job = Join-Path $run 'inkling-job'
$context = 8192
$outputTokens = 1536
$pilotN = 60
Set-Location -LiteralPath $repo
python $runner doctor --smoke
if ($LASTEXITCODE -ne 0) { throw 'Ollama or model identity/smoke test failed.' }
python -m scripts.chamber_inkling_adapter prepare $issued $db $run --runner $runner --pilot $pilotN --seed DCS-2026-11-29-v1 --context $context --output-tokens $outputTokens --private-local
if ($LASTEXITCODE -ne 0) { throw 'Preparation failed; inspect the privacy-safe error.' }
python $runner init $job (Join-Path $run 'records.jsonl') (Join-Path $run 'task.txt') --context $context --output-tokens $outputTokens --json
if ($LASTEXITCODE -ne 0) { throw 'Job initialization failed.' }
python $runner run $job --limit $pilotN
python $runner status $job
```

Preparation checks the exact release, occurrence inventory and fixed metadata; it requires blank human and model inputs, the original guarded majority formulas, and matching titles by key. `records.jsonl` contains `id` = permanent occurrence key, `text` = canonical JSON string of title, year and abstract/indexed text (null if unavailable). It never contains human votes, report-level labels, other models' classifications, prior rule tiers or external links. `task.txt` is one identical prompt. `plan.json` binds issued workbook bytes, release/inventory, prompt, manifest, worker bytes, input budget, and the deterministic pilot order. Keep all three files immutable and local.

Pilot selection is a reproducible, evidence-metadata-only stratified sample: inventory (formal/supplementary) × evidence size (missing; short 1–1,200 UTF-8 bytes; medium 1,201–3,000; long >3,000). At least one item per nonempty stratum, remainder by proportional allocation deficit and SHA-256 seeded ordering. Duplicate report titles retain distinct occurrence keys. Sixty is a proposed operational pilot, not a power calculation or statistically representative eligibility sample. Small strata may have noisy timing; consider a larger pilot before freezing any change. No labels inform selection. No text is truncated. The worker's conservative byte guard is reproduced; if it reports a minimum greater than 8,192, choose the next feasible context (e.g. 16,384 or 32,768), rerun preparation in a new directory, and verify GPU capacity. The commands must use exactly the same context/output settings for prepare and init.

If interrupted mid-pilot, count unfinished pilot positions from the immutable job before rerunning, to avoid accidentally consuming post-pilot positions (the worker reclaims `running` records on resume):

```powershell
$left = [int](python -c 'import sqlite3,sys; c=sqlite3.connect(sys.argv[1]); print(c.execute("SELECT count(*) FROM (SELECT state FROM items ORDER BY rowid LIMIT ?) WHERE state IN (\x27pending\x27,\x27running\x27)", (int(sys.argv[2]),)).fetchone()[0])' (Join-Path $job 'job.sqlite3') $pilotN)
if ($LASTEXITCODE -ne 0) { throw 'Could not read pilot checkpoint.' }
if ($left -gt 0) { python $runner run $job --limit $left }
python $runner status $job
```

Only run the preceding resume block while the existing worker is inactive. Keep Starflight awake. The audited worker verifies its exact Ollama model manifest and serves `inkling-2-mini:26b-a5b-iq4_NL` on `127.0.0.1:11434`, with the model store on `G:\ollama`. The worker's per-record commits, lock and detached Windows process are reused, including retry handling. Its `run` command can return a nonzero status when records fail; inspect `status` and the local `worker.log` instead of interpreting that as a finished pilot.

## 3. Inspect pilot, estimate runtime, and resume

When `status` reports an inactive worker, export a new JSONL snapshot. The adapter verifies the checkpoint, prompt, options, input text, model digest, and entire exported records; it acquires the worker lock during the verification. It does not classify records itself.

```powershell
$pilotExport = Join-Path $run 'inkling-pilot.jsonl'
$pilotReceipt = Join-Path $run 'inkling-pilot.receipt.json'
python $runner export $job $pilotExport
if ($LASTEXITCODE -ne 0) { throw 'Pilot export failed.' }
python -m scripts.chamber_inkling_adapter seal-inkling $run $issued $pilotExport $pilotReceipt --job $job --runner $runner --run-id inkling-v1-pilot --predictions-blinded --private-local
if ($LASTEXITCODE -ne 0) { throw 'Pilot validation failed.' }
```

Pilot report includes population, sample size, valid sample size, remaining unclassified count, mean measured seconds and empirical p90 for every stratum; total remaining wall hours are the sum of stratum-specific remaining × mean seconds / 3,600. The slow scenario substitutes observed p90; it is not a confidence interval. Both estimates are null if a stratum with work remaining has no valid pilot observation. Failed or invalid outputs remain unclassified. Report load/retry overhead, failed attempts, and model/server outages separately (worker reports actual timings for completed items only). For scale, purely hypothetical constant wall times for 2,872 occurrences are 7.98 h at 10 s, 23.93 h at 30 s, and 47.87 h at 60 s per record. These are planning scenarios, not Starflight benchmarks.

Review pilot outputs for schema adherence, rationales supported by the input, evidence coverage, inappropriate exclusions on missing text, prompt-injection susceptibility, and throughput. Do this without human/other-model votes. Freeze acceptance and repeat policy before proceeding. A suggested operational gate is 100% of pilot positions accounted for, all strata with remaining work timed, no evidence/prompt/digest mismatch, and no critical unsupported exclusions; review any invalid outputs before scaling. This is not an accuracy or recall claim. If tuning the prompt or generation settings, create a new frozen common plan and rerun all three models from scratch; retain the old development outputs privately and identify them as development. Do not use the human outcomes to tune a confirmatory run.

If accepted, launch the existing job (the first 60 valid results do not run again; remaining pending positions continue):

```powershell
python $runner run $job --background
python $runner status $job
# After reboot/interruption, inspect status; if inactive and pending, resume:
python $runner run $job --background
# Only for an inactive worker, a prespecified retry of worker-marked failed items:
python $runner run $job --retry-failed --background
python $runner status $job
```

The second and third run commands are alternatives for recovery, not commands to start simultaneously. The worker skips committed done rows, reclaims interrupted running rows, and retries only failed rows when requested. The adapter strictly distinguishes JSON objects that violate the decision schema from worker-level failures; malformed done records remain blank and are reported as `invalid_done`. No silent coercion or post-hoc label repair is supported. If the protocol requires another generation for such records, use a separately reviewed retry/merge extension or a new full run; preserve the originals. The current worker does not pin sampling temperature/seed or Ollama engine version in the job configuration; capture engine version via `doctor`, record defaults and model digest, and treat reproducibility as provenance/replayability rather than bitwise deterministic text.

When finished or paused, make a *new* export and receipt (never overwrite pilot artifacts):

```powershell
$inkling = Join-Path $run 'inkling-final.jsonl'
$inklingReceipt = Join-Path $run 'inkling-final.receipt.json'
python $runner export $job $inkling
if ($LASTEXITCODE -ne 0) { throw 'Final export failed.' }
python -m scripts.chamber_inkling_adapter seal-inkling $run $issued $inkling $inklingReceipt --job $job --runner $runner --run-id inkling-v1-final --predictions-blinded --private-local
if ($LASTEXITCODE -ne 0) { throw 'Final seal failed.' }
```

For interrupted/partial final exports, keep the partial file/receipt and use a different filename/run ID at the next export. Receipt is a locally stored integrity hash and timestamp, not a digital signature or independent proof of blinding.

## 4. Common three-model protocol

1. Freeze eligibility, issued view, all occurrence keys, manifest, prompt, model/version, inference settings, runtime policy and missing/failed handling before inspecting human decisions. One classification per occurrence. Use the same `task.txt` and `records.jsonl` for three independent runs. Use the same evidence for all models, without prior labels, human votes, model consensus, conversation history or retrieval. Distinct models occupy slots 1–3; each has its own recorded model identity/revision, generation settings, engine/API version, run ID and timing. Provider-specific settings may differ; document those differences as methodological limitations. Keep the non-redistributable private evidence on the authorized local environment; if remote use cannot meet custody/rights requirements, choose a local model. A new public-only comparison must use the same public view for all models, as a separate protocol.
2. Model output `decision=1` means advance to full text; `0` means recommend title/abstract exclusion; pending remains blank. Reason codes: `plausible`, `uncertain`, `insufficient_evidence` (all require 1), `clearly_out_of_scope` (requires 0). One brief rationale grounded only in supplied text. The adapter validates types and consistency; scientific correctness of rationales requires human inspection. No automatic screening exclusion or change to the formal review. Do not split a title/abstract silently or use another model as its fallback. Keep raw results and receipts immutable.
3. Slots 2 and 3 are deliberately provider-neutral: run them separately in approved custody using the identical prompt and record manifest; normalize their exports to one JSONL object per key. Every key must be represented even if pending. Model identity and revision must match the declared values on every line. Example synthetic row (one physical line):

```json
{"id":"synthetic-occurrence-1","state":"done","model":"ExampleModel","digest":"example-revision-1","seconds":12.3,"result":{"decision":1,"reason_code":"plausible","rationale":"Synthetic example."}}
```

For `pending` or `failed`, use `result:null`, `seconds:null` if unavailable; do not encode 0 as a missing response. Do not seal while items are `running`. `digest` denotes immutable model digest or provider version identifier; for Inkling it is verified from the actual local SQLite checkpoint; for other models it is a custodian attestation, not a cryptographic verification of provider execution. The generic normalizer/runner for the other models is outside this adapter; their providers are not yet specified. Preserve their raw response logs separately with settings, evidence/prompt hashes, and dates. This is the common interchange contract.

```powershell
$m2 = Join-Path $run 'model2-final.jsonl'
$m3 = Join-Path $run 'model3-final.jsonl'
$r2 = Join-Path $run 'model2-final.receipt.json'
$r3 = Join-Path $run 'model3-final.receipt.json'
$model2 = Read-Host 'Exact Model 2 identity'
$revision2 = Read-Host 'Immutable Model 2 revision'
$model3 = Read-Host 'Exact Model 3 identity'
$revision3 = Read-Host 'Immutable Model 3 revision'
python -m scripts.chamber_inkling_adapter seal-other $run $issued $m2 $r2 --slot 2 --model $model2 --revision $revision2 --run-id model2-v1-final --same-evidence-attested --predictions-blinded --private-local
if ($LASTEXITCODE -ne 0) { throw 'Model 2 seal failed.' }
python -m scripts.chamber_inkling_adapter seal-other $run $issued $m3 $r3 --slot 3 --model $model3 --revision $revision3 --run-id model3-v1-final --same-evidence-attested --predictions-blinded --private-local
if ($LASTEXITCODE -ne 0) { throw 'Model 3 seal failed.' }
```

4. Human reviewers each work in the same issued blank view, independently and without any AI results. Keep the upstream permission to consult source links if needed. If a human consults additional source text, the comparison measures agreement with the reconciled human process, not exactly identical human/model evidence; record evidence-access differences where possible and report missing-text strata separately as exploratory. Keep reviewers and adjudicator blinded to model outputs until individual packets and disagreements are locked. Record lock times, the exact workbook digest, adjudication version and reviewer attestation in private coordinator notes. Seal all model results without access to these human decisions. The CLI requires explicit blinding attestations at sealing and human-lock attestation on import; it cannot verify the reviewers' actual behavior.
5. Reconcile by occurrence key using the existing DCS packet import and comparison. Agreement becomes the reference; disagreements require independent documented adjudication (`record_key,decision,reviewer,decided_on,rationale`). Pending stays pending. No model vote substitutes for a human adjudication. The reference is title/abstract advancement, not true final study eligibility or clinical-event prediction.

```powershell
$human1 = Join-Path $private 'reviewer-1.xlsx'
$human2 = Join-Path $private 'reviewer-2.xlsx'
$packet1 = Join-Path $private 'reviewer_1.sqlite'
$packet2 = Join-Path $private 'reviewer_2.sqlite'
$resolutions = Join-Path $private 'adjudications.csv'
$date1 = Read-Host 'Reviewer 1 confirmed UTC completion date YYYY-MM-DD'
$date2 = Read-Host 'Reviewer 2 confirmed UTC completion date YYYY-MM-DD'
python -m scripts.chamber_review_workbook import $db $human1 $packet1 --issued-workbook $issued --slot reviewer_1 --reviewed-on $date1
if ($LASTEXITCODE -ne 0) { throw 'Reviewer 1 import failed.' }
python -m scripts.chamber_review_workbook import $db $human2 $packet2 --issued-workbook $issued --slot reviewer_2 --reviewed-on $date2
if ($LASTEXITCODE -ne 0) { throw 'Reviewer 2 import failed.' }
python -m scripts.chamber_human_screening compare $packet1 $packet2
# Independently adjudicate disagreements, create/lock the private resolutions CSV.
# Use --human-locked below only after this process and model sealing are complete.
```

## 5. Validated coordinator-only workbook and analysis

```powershell
$coordinator = Join-Path $private 'model-runs-v1.xlsx'
python -m scripts.chamber_inkling_adapter import $run $issued $coordinator --run $inkling $inklingReceipt --run $m2 $r2 --run $m3 $r3 --human-locked --private-local
if ($LASTEXITCODE -ne 0) { throw 'Model import failed.' }
python -m scripts.evaluate_chamber_screening --packets $packet1 $packet2 --resolutions $resolutions --models $coordinator | Set-Content -LiteralPath (Join-Path $private 'evaluation-v1.json') -Encoding utf8
if ($LASTEXITCODE -ne 0) { throw 'Screening evaluation failed.' }
```

For a coordinator-only diagnostic snapshot after human lock, add `--allow-partial` to the adapter import; incomplete/invalid model votes remain blank. The evaluator itself keeps recall pending until the full inventory has resolved human decisions and valid predictions. If there are no disputes, create an empty header-only adjudications CSV or omit `--resolutions` for that invocation. Never reuse the populated workbook for review. It is a new copy of the frozen blank issued view, modifies only B:D model values and model metadata, keeps all human votes blank, verifies preserved cell values/types/hyperlinks and exact majority formula on round trip, and refuses overwrite. The existing evaluator recomputes majority from three complete binary votes by permanent key, independent of Excel formula caches.

Primary analysis: 2,842 formal occurrences, model 1/2/3 and majority evaluated separately, against reconciled human reference; 30 selected supplementary reports separately, not a population estimate. Preserve both frozen baseline rule thresholds (51/2,842 advance; 323/2,842 advance-or-clarify). Report counts classified, human advances, true positives, false positives, false negatives/missed advances and recall (`TP / (TP + FN)`, undefined for no human positives). Keep recall pending until full group completion, and track failed/missing classifications separately. Secondary descriptive specificity, precision, exact/binomial recall intervals, paired discordances and stratified missing-text comparisons may be added after freezing a statistical plan; recognize repeated report/cohort dependence and avoid naive independent-cohort inference. Majority is advisory, not a gold standard. Inspect all missed advances at full text and trace any eligible cohort, source-backed denominator or comparable effect to the established formal workflow. No changes to frozen clinical estimates or review eligibility without independent approval.

## 6. Verification scope and limitations

The standalone synthetic suite exercises deterministic pilot selection across eight strata, duplicate occurrence rejection, blank-vote guards, strict model schema including booleans/floats, prompt and manifest drift, full key coverage, model identity, checkpoint verification against a synthetic SQLite job, three-model import using independently reordered model rows, preserved formulas and human cells, no overwrite, partial prediction policy, hash drift, blinding attestations, and timing estimation. Tests use artificial data only; release and worker checks are mocked for fixture preparation, with a separate unaudited-worker rejection check. No live job was launched, actual private workbook read, or current Ollama throughput measured in the sandbox. On Starflight, run the upstream tests, smoke check, and pilot before any full inference. The #283 stack remains a dependency, and provider-specific Model 2/3 runners remain to be selected. Review the code and confirm the protocol independently before scientific use.

## 7. DeepSeek Model 1 on the public evidence

DeepSeek V4.1 Flash on Ollama Cloud is a new Model 1 run on the exact public workbook from PR #283. It covers 2,872 occurrence keys, with 275 licensed abstracts and 2,597 title-only records. The command checks the workbook's byte hash before reading it. Requests contain numbered records with title, year and available indexed text, plus the screening instructions. Occurrence keys and output stay in the coordinator's local checkpoint. Human and prior model votes are absent from the input.

The eligibility rubric is shared with the Inkling run. DeepSeek uses batches of up to 12 records and requests independent answers by number. The client uses the configured provider model alias, with thinking disabled and temperature zero. The provider alias is not an immutable model revision. Invalid responses are split for recovery. A single record without a valid result remains pending and can be retried. Valid results are committed as they arrive and skipped on resume. An HTTP or connection error pauses the run and preserves committed results.

Use the same public evidence view for any apples-to-apples model comparison. Record the evidence-coverage difference if comparing with human reviews conducted using the original enriched view. Preserve the private Inkling pilot separately as a different run.

```powershell
$book = Join-Path (Get-Location) 'data\chamber\publication-review\reviewer-packets\abstract-screening.xlsx'
$job = 'G:\DCS-private\deepseek-public-v1'
python -m scripts.chamber_deepseek_screening $book $job run
python -m scripts.chamber_deepseek_screening $book $job status
```

Run from the DCS repository in a terminal that can reach Ollama Cloud. The command uses the installed `ollama-deepseek4-1` client at `~/.agents/skills/ollama-deepseek4-1` unless given `run --skill <installed-directory>`. The skill manages credentials. Run the same command again to resume.

After all 2,872 responses validate and the independent human votes are locked, the coordinator can create a private output. The importer assigns only Model 1 and confirms preservation of the human cells and guarded majority formulas.

```powershell
python -m scripts.chamber_deepseek_screening $book $job import (Join-Path $job 'DeepSeek-model1.xlsx') --human-locked
```

## 8. GLM 5.3 Flash Model 3 on the public evidence

The `glm-flash` profile runs GLM 5.3 Flash through Ollama Cloud on the exact public workbook used for the completed DeepSeek run. It uses the same evidence payload, rubric, batches of up to 12, temperature zero, and output budget. GLM uses Ollama's `low` thinking setting. Record this difference when comparing the two systems. The provider model alias can change.

Run or resume it in a separate private directory:

```powershell
$model3 = 'G:\DCS-private\glm-flash-model3-public-v1'
python -m scripts.chamber_deepseek_screening $book $model3 --profile glm-flash run
python -m scripts.chamber_deepseek_screening $book $model3 --profile glm-flash status
```

After the human votes are locked, import the completed checkpoint into a new coordinator workbook. The import validates every occurrence and populates Model 3.

```powershell
python -m scripts.chamber_deepseek_screening $book $model3 --profile glm-flash import (Join-Path $model3 'GLM-5.3-Flash-model3.xlsx') --human-locked
```

This standalone screening run may inform exploratory comparison. The dated prospective matched-evidence protocol requires a separate approval and frozen run definitions.
