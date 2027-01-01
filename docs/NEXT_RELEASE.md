# Investigation reliability — next release

## Reported transfer tracing

The dynamic endpoint accepts an optional `reported_transaction_id`. It must
identify an outgoing transfer of the investigated account in the selected ledger.
If present, this transfer is the sole seed; tracing starts regardless of any
automatic flag or score, with normal graph limits and observed history context.
Unknown IDs and IDs belonging to other accounts return a structured 404.
The AI explanation endpoint checks the same constraint, even when the analyst
is disabled.

The existing advanced settings expose an optional field and shareable
`transaction` URL parameter. Existing account investigations continue to work
without this field. A report is treated as an allegation and does not itself
become a risk flag, a finding, or authorisation for action.

Example:
```json
{"account_id":"ACC-000001","dataset_id":"demo-ledger","reported_transaction_id":"TXN-0062181"}
```

## Model training and promotion

Future account-model training (v3-account-1.2.0) selects the operating threshold
on complete equal-score groups rather than partial isotonic plateaus. The
promotion checks additionally require realised validation precision to meet the
target and reject increased flag rates for long-history negatives, victims or
innocent counterparties. The existing served model and historical artifacts
remain unchanged. A candidate still needs independent fresh hold-out evaluation
before release; validation alone is insufficient to establish generalisation.
No deep-learning dependency has been added to production.

## Deployment

The reported-transfer change itself requires no schema migration, dependency
upgrade, configuration change or external AI call. The saved-case migration
below is separate. Deploy the backend before the frontend so the new optional
request field is accepted. Existing requests remain compatible. Keep public
writes disabled and the AI analyst behind its existing policy gate.

## Saved investigation cases

An investigator who selects a reported outgoing transfer can save the live
synthetic investigation as a case (local write-enabled browser, or authenticated
API caller). The server recomputes the supplied investigation settings, compares
the report digest, and stores the evidence snapshot, complaint and creation
audit entry atomically. Repeating the same save request returns the same case
instead of duplicating records. A changed digest requires a fresh review.

- `POST /api/v2/dynamic-investigations/save-case`: accepts the original
  investigation settings, expected digest, reported amount, description and
  self-reported reviewer. It does not accept client-generated evidence.
- `GET /api/cases/{case_id}/investigation-snapshot`: retrieves the captured
  report, including original model evidence. Case review decisions remain
  separate from that snapshot, and their evidence must be within its scope.
- A migration creates the snapshot table. Back up the case database before
  migration. The stored report does not depend on the live ledger remaining
  unchanged; no separate AI explanation is saved or requested on save.
- Public browser writes remain disabled by design; an authenticated browser
  workflow and durable production storage are separate future deployment work.
  Only synthetic data is supported. No restriction or bank action is executed.

## CPU-friendly deployment and release gate

- Heavy dynamic investigations (including saves and explanation recomputation)
  share a bounded per-process concurrency budget. Saturation returns a structured
  429 instead of starting an unbounded number of CPU-heavy requests. The Render
  free-tier blueprint sets the budget to one; local default is two, configurable
  via `FRAUDSHIELD_MAX_CONCURRENT_INVESTIGATIONS` (clamped to 1–4).
- XGBoost uses at most two inference threads. Compact ReLU MLPs are supported as
  validated numeric JSON, using existing NumPy runtime dependencies (no GPU,
  PyTorch, TensorFlow, new serving dependency or pickle).
- The GitHub quality workflow runs the frontend tests/build and the same
  artifact-checksum, seed regeneration, regression and startup check as Render.
  It does not train models, call Gemini, merge a PR or deploy a preview.
- Public demo: keep production writes closed; use Render's existing deployment
  branch (`v2-rebuild`) and Vercel's existing frontend configuration. After a
  reviewed merge into main, fast-forward the deployment branch separately in
  accordance with the existing release workflow. No live service settings were
  changed in this release.
- Private synthetic-case API: use a durable case database (`DATABASE_URL` on
  persistent storage), back it up, run `alembic upgrade head` from `backend/`,
  restrict network access, and store the API key only on the server/authorized
  client. Do not embed keys in `VITE_*` variables. The existing browser remains
  read-only on a hosted server. SQLite on an ephemeral free-tier disk is not
  durable case storage. Real-bank data is not supported by this demo.

### Reproduce the model benchmark (offline only)

```bash
OPENBLAS_NUM_THREADS=2 OMP_NUM_THREADS=2 PYTHONPATH=.:backend \
  python -m ml.forensics.benchmark_deployment_models --output /tmp/fraudshield-benchmark-reproduction.json
```

The benchmark compares the currently served model, regularized logistic
regression, two gradient-boosted tree configurations and two deep ReLU MLPs
on the same validation rows per task. Each fresh candidate uses training-only
preprocessing, validation-only calibration and a tie-aware operating point.
The predeclared selection gate requires an average-precision improvement of
at least 0.005, precision of at least 50%, recall within 0.02 of the champion,
no increase in false-positive rate, no increase in protected account-group
flag counts, and a CPU/artifact budget (5 MB, 100 ms p95 raw scoring of 128 rows).
A held-out scenario ledger (seed 707, includes held-out variants) is evaluated
only after choices freeze, and can veto a promotion; it cannot select a new
winner. Downstream role/trace and distribution validation are also required
before replacing a served artifact. Benchmark metrics are synthetic only, not
evidence of real-bank performance. The report is in
`ml/reports/deployment_model_benchmark.json`.

### Measured result and release decision

Training used 450,424 ledger transactions (307,255 fit / 82,339 validation,
with the remaining days excluded from fitting) and 40,768 point-in-time
account snapshots (28,613 fit / 9,656 usable validation). The independent
120-day ledger (seed 707) contained 120,729 evaluated transactions (454
positives) and 10,206 usable account snapshots (412 positives). No held-out
labels steered model choice or operating thresholds. The final validation
freeze hash was independently recomputed and matched the report.

| Task / model | Fresh PR-AUC | Precision | Recall | False-positive rate |
|---|---:|---:|---:|---:|
| Transaction: served XGBoost | 93.32% | 70.80% | 91.85% | 0.14% |
| Transaction: new XGBoost depth 5 | 94.28% | 67.68% | 93.17% | 0.17% |
| Transaction: deep MLP 32–16 | 76.41% | 51.36% | 79.30% | 0.28% |
| Transaction: deep MLP 64–32–16 | 84.06% | 71.43% | 80.40% | 0.12% |
| Transaction: logistic regression | 41.57% | 46.49% | 39.43% | 0.17% |
| Account: served XGBoost | 76.68% | 19.25% | 91.26% | 16.10% |
| Account: new XGBoost depth 5 | 88.06% | 64.36% | 85.92% | 2.00% |
| Account: new XGBoost depth 3 | 87.52% | 64.40% | 87.38% | 2.03% |
| Account: deep MLP 32–16 | 82.72% | 58.74% | 81.55% | 2.41% |
| Account: deep MLP 64–32–16 | 83.31% | 63.71% | 80.10% | 1.92% |
| Account: logistic regression | 74.99% | 82.70% | 58.01% | 0.51% |

PR-AUC is average precision on raw ranking scores; operating precision,
recall and FPR use each artifact's validation-chosen threshold. This is
a highly imbalanced task; plain accuracy is not a useful selection metric.

**Retain the current served XGBoost artifacts for both tasks.** The strongest
new transaction tree was marginally better in ranking but fell below the
validation precision/FPR gate. The best new account tree substantially
reduces false alarms and raises precision, but loses more than the allowed
two percentage points of recall on validation and the fresh ledger. Neither
deep network met the full promotion policy. The account candidate is a
strong research result, not a released model; do not silently exchange
detection recall for fewer alerts. A separate policy review, a new genuinely
unseen ledger and downstream role/distribution checks would be necessary
before making that trade-off a production decision.

The benchmark records local CPU p95 inference times and text-artifact sizes
for all candidates; these are model-only microbenchmarks and not hosted API
latency guarantees. Graph time-window optimizations were checked for exact
feature equality against the pre-change implementation at three historical
cutoffs. The current served model bytes and UI design have not changed.
