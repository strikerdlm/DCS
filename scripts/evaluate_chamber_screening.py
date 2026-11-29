"""Compare frozen advisory classifications with independent title/abstract decisions."""

import argparse
import csv
import hashlib
import json
from contextlib import closing
from datetime import date
from pathlib import Path

from openpyxl import load_workbook

from scripts.chamber_human_screening import compare
from scripts.chamber_model_comparison import SHEET

FROZEN = Path(__file__).resolve().parents[1] / "data/chamber/publication-review/abstract-triage.csv"
TRIAGE_SHA256 = "8935d10b8e26225d10e1b249cd63fbe1671758fd01261190ab5ac626e9f6c244"


def reference(keys, packets, resolutions):
    votes = dict.fromkeys(keys)
    conflicts = set()
    if packets:
        rows = compare(*packets)
        if {row[0] for row in rows} != set(keys) or len(rows) != len(keys):
            raise ValueError("Human packets and frozen inventory differ.")
        for key, *_, status in rows:
            if status == "adjudicate":
                conflicts.add(key)
            votes[key] = {"advance": 1, "exclusion_candidate": 0}.get(status)
    if resolutions:
        with resolutions.open(encoding="utf-8-sig", newline="") as source:
            for row in csv.DictReader(source):
                key = row["record_key"]
                if (key not in conflicts or row["decision"] not in {"0", "1"}
                        or not row["reviewer"].strip() or not row["rationale"].strip()):
                    raise ValueError("Adjudication needs one documented decision per disputed key.")
                date.fromisoformat(row["decided_on"])
                conflicts.remove(key)
                votes[key] = int(row["decision"])
    return votes, conflicts


def model_votes(path, keys):
    predictions = {name: {} for name in ("model_1", "model_2", "model_3", "majority")}
    with closing(load_workbook(path, read_only=True, data_only=False)) as workbook:
        rows = workbook[SHEET].iter_rows(min_row=3, values_only=True)
        if tuple(next(rows)) != ("Report title", "Model 1", "Model 2", "Model 3", "AI result (majority)", "Occurrence key"):
            raise ValueError("Unexpected model comparison headers.")
        for _, a, b, c, _, key in rows:
            if key not in keys or key in predictions["majority"]:
                raise ValueError("Duplicate or unknown occurrence in model worksheet.")
            values = (a, b, c)
            if any(v is not None and (type(v) not in (int, float) or v not in (0, 1)) for v in values):
                raise ValueError("Model predictions must be numeric 1, 0 or blank.")
            for index, vote in enumerate(values, 1):
                predictions[f"model_{index}"][key] = vote
            predictions["majority"][key] = None if None in values else int(sum(values) >= 2)
    if predictions["majority"].keys() != keys:
        raise ValueError("The model worksheet must cover the frozen inventory.")
    return predictions


def score(keys, votes, predicted):
    human_n = sum(votes[k] is not None for k in keys)
    model_n = sum(predicted[k] is not None for k in keys)
    result = {"total": len(keys), "human_resolved": human_n, "classified": model_n,
              "predicted_advances": sum(predicted[k] == 1 for k in keys), "recall": None}
    if human_n != len(keys) or model_n != len(keys):
        return result
    positives = [k for k in keys if votes[k] == 1]
    missed = [k for k in positives if predicted[k] == 0]
    tp = len(positives) - len(missed)
    result.update(human_advances=len(positives), true_positives=tp, false_negatives=len(missed),
                  false_positives=result["predicted_advances"]-tp, missed_keys=missed,
                  recall=tp/len(positives) if positives else None)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--packets", type=Path, nargs=2, metavar=("REVIEWER_1", "REVIEWER_2"))
    parser.add_argument("--resolutions", type=Path)
    parser.add_argument("--models", type=Path)
    args = parser.parse_args()
    if hashlib.sha256(FROZEN.read_bytes()).hexdigest() != TRIAGE_SHA256:
        raise ValueError("The frozen triage input has changed.")
    with FROZEN.open(encoding="utf-8", newline="") as file:
        triage = list(csv.DictReader(file))
    keys = {row["record_key"] for row in triage}
    votes, conflicts = reference(keys, args.packets, args.resolutions)
    predictors = {
        label: {r["record_key"]: int(r["recommendation"] in levels) for r in triage}
        for label, levels in (("advance", {"advance"}), ("advance_or_clarify", {"advance", "clarify"}))
    }
    if args.models:
        predictors.update(model_votes(args.models, keys))
    output = {}
    for group in sorted({r["inventory"] for r in triage}):
        subset = [r["record_key"] for r in triage if r["inventory"] == group]
        output[group] = {"unresolved_disagreements": len(conflicts.intersection(subset)),
                         "comparisons": {name: score(subset, votes, p) for name, p in predictors.items()}}
    print(json.dumps(output, indent=2))


if __name__ == "__main__":
    main()
