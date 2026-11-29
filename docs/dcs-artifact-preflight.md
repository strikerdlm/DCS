# DCS artifact custody preflight

Before downloading or parsing a report again, compare the exact PDF rendition
and the expected parser configuration against trusted exports. Drive remains the
authoritative custody registry; Zotero can supply additional evidence, not
replace the registry. This command consumes JSON inventories prepared by the
operator from those stores. It does not connect to them, infer matches from
filenames, read PDF or text files, create reports on disk, download, parse,
upload, or change any screening or scientific counts.

## Run locally

From the repository root, with Python 3.10 or later and no extra dependencies:

```sh
python scripts/dcs_artifact_preflight.py \
  --curation data/chamber/publication-review/curation.json \
  --targets /path/to/targets.json \
  --drive /path/to/drive-export.json \
  --zotero /path/to/zotero-export.json
```

Omit inventory arguments when you do not have an export. Use `--format csv` for
row-only output; JSON also shows the source access states and per-status totals.
Both print only to stdout. The exit code is 0 for a valid comparison (even if it
reports a conflict or unknown result), 2 for invalid input. Do not use exit 0
alone to decide on reuse.

## Input contract

All files are UTF-8 JSON. The targets object contains:

- `parser`: an object with `name`, exact `version`, and `config_sha256` (the
  SHA-256 of the exact saved parser configuration bytes). Use a versioned
  configuration even when it explicitly encodes the defaults.
- `targets`: an array of rows with `report_ref` and `pdf_sha256` for the
  expected rendition. Identify a known report by canonical report ID or an
  exact curated `record_key` alias. Do not substitute a filename, an unverified
  DOI, a study ID or a cohort-overlap annotation.

Each supplied inventory must be a JSON object with `access` (`available`,
`restricted`, or `unavailable`) and optional `artifacts`. Only an available inventory may
include rows; availability does **not** assert completeness. Each row has:

| Kind | Fields |
| --- | --- |
| `pdf` | `report_ref`, `kind`, `sha256` (observed from PDF bytes) |
| `parse` | `report_ref`, `kind`, `sha256` (independently observed from text output bytes), `receipt_output_sha256` (recorded at parse time), `source_pdf_sha256` (input recorded in that receipt), and `parser` (name/version/config hash recorded in that receipt) |

Encode SHA-256 as 64 hexadecimal characters; omit or use null for an unknown
checksum. A Drive ID, URL, claimed PDF hash from a citation, ETag, MD5, or Zotero
attachment key is not a byte SHA-256. Prepare the export so observed hashes come
from the actual intended PDF/text versions; do not copy the receipt's output hash
into the observed field. Keep the export and any private paths/text outside Git.
The command compares the supplied observations and receipts; it cannot attest
their provenance or recompute hashes independently. Artifact filenames and
any extra export fields are not used or returned. Opaque curated report IDs
that contain location-like text are emitted as deterministic redacted tokens;
unmapped target references are not echoed. Relative paths are redacted too.
Curated DOI and Handle identifiers can retain their bibliographic slashes.

## Interpret the states

| State | Meaning |
| --- | --- |
| `pdf_and_parse_reusable` | Drive links the exact PDF hash to the curated report. A parse from either export matches the source PDF, parser configuration and observed/receipt output hashes. |
| `pdf_reusable_parse_unverified` | Drive verifies the exact linked PDF. The supplied exports lack a verified compatible parse. |
| `parse_stale` | Drive verifies the exact linked PDF. Fully specified parse receipts refer to a different PDF or parser configuration, and the exports contain no compatible candidate. |
| `conflict` | Exact expected PDF hash appears on another curated report, a compatible receipt disagrees with its observed output hash, or distinct output hashes are claimed for the same current parse pairing. Resolve before reuse. |
| `not_verified` | Unmapped identity, unknown expected bytes, or missing Drive confirmation of the exact PDF. A Zotero-only match is identified in the reason field. |

One report may have multiple legitimate scans or editions. If one exact
rendition is independently verified, other renditions alone do not invalidate
it. Repeated copies with identical hashes do not give duplicate confirmation
or change the number of target rows. A status reports artifact custody, not
extraction quality, full-text rights, study eligibility, or clinical evidence.

Fixity reference: [RFC 8493, The BagIt File Packaging Format](https://www.rfc-editor.org/rfc/rfc8493).
