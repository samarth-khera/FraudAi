"""CPU-only ML vs DL benchmark. No labels/IDs enter the model, no training in serving.

Run: OPENBLAS_NUM_THREADS=2 OMP_NUM_THREADS=2 python -m ml.forensics.benchmark_deployment_models
Optional --trusted-cache uses a private, locally generated training snapshot cache.
Fresh ledger 707 is read only after all validation choices are frozen. No tuning on it.
"""
from __future__ import annotations

import argparse
import atexit
from dataclasses import asdict, replace
import hashlib
import json
from pathlib import Path
import tempfile
import shutil
import time
import warnings

import numpy as np
import pandas as pd
from sklearn.exceptions import ConvergenceWarning
from sklearn.impute import SimpleImputer
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import average_precision_score, brier_score_loss
from threadpoolctl import threadpool_limits

from backend.app.intelligence import models as served
from backend.app.intelligence.features import ACCOUNT_FEATURES, GRAPH_FEATURES, TXN_FEATURES, FORBIDDEN_INPUTS, transaction_features
from ml.forensics import train_account_model as account
from ml.forensics.evaluation import pick_operating_threshold, threshold_record
from ml.forensics.generator import LEDGERS
from ml.forensics.modeling import Fitted, SEED, choose_calibration, environment, export, fit_logistic, fit_xgb, undersample, training_ranges

REPORT = Path("ml/reports/deployment_model_benchmark.json")
ART = Path("ml/artifacts/v3")
MIN_AP_GAIN = .005
RECALL_TOLERANCE = .02
PROTECTED = ("victim", "innocent_counterparty", "lookalike_legitimate", "ordinary", "secondary_victim")
FRESH_SEED = 707
BATCH = 128
MAX_ARTIFACT_BYTES = 5_000_000
MAX_BATCH_MS = 100.0


def build_tables(name: str):
    ledger = account.Ledger(name)
    tx = ledger.df.reset_index(drop=True)
    feats = transaction_features(tx)
    snapshots = ledger.snapshots()
    return tx, feats, snapshots


def fit_mlp(X, y, feats, hidden) -> Fitted:
    t = time.perf_counter()
    # Cap the negatives retained for CPU training; the original prevalence is unchanged on validation/test.
    X, y = undersample(X, y, 45)
    ratio = (y == 0).sum() / max(y.sum(), 1)
    weights = np.where(y == 1, np.sqrt(ratio), 1.0)
    pipe = Pipeline([
        ("impute", SimpleImputer(strategy="median", add_indicator=True, keep_empty_features=True)),
        ("scale", StandardScaler()),
        ("mlp", MLPClassifier(hidden_layer_sizes=hidden, max_iter=40, batch_size=256, alpha=.001,
                              early_stopping=False, random_state=SEED, learning_rate_init=.001)),
    ])
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always", ConvergenceWarning)
        pipe.fit(X[feats].to_numpy(dtype=float), y, mlp__sample_weight=weights)
    return Fitted("deep_mlp", {"hidden_layers": list(hidden), "train_negative_positive_cap": 45,
                                "weighting": "sqrt(negative/positive)", "max_epochs": 40,
                                "epochs": int(pipe.named_steps["mlp"].n_iter_),
                                "convergence_warning": any(issubclass(w.category, ConvergenceWarning) for w in caught)},
                  pipe, feats, time.perf_counter() - t)


def operating_metrics(y, raw, probability, threshold):
    y, raw, p = np.asarray(y, int), np.asarray(raw), np.asarray(probability)
    flagged = p >= threshold
    tp, fp = int((flagged & (y == 1)).sum()), int((flagged & (y == 0)).sum())
    pos, neg = int(y.sum()), int((y == 0).sum())
    return {"rows": len(y), "positives": pos, "tp": tp, "fp": fp, "fn": pos - tp, "tn": neg - fp,
            "raw_pr_auc": float(average_precision_score(y, raw)) if pos and neg else None,
            "calibrated_pr_auc": float(average_precision_score(y, p)) if pos and neg else None,
            "precision": tp / (tp + fp) if tp + fp else 0., "recall": tp / pos if pos else 0.,
            "fpr": fp / neg if neg else 0., "brier": float(brier_score_loss(y, p))}


def slices(rows, p, threshold):
    if "role" not in rows:
        return {}
    masks = {r: rows.role == r for r in PROTECTED}
    masks["short_history_negatives"] = (rows.y == 0) & (rows.history_days < 60)
    masks["long_history_negatives"] = (rows.y == 0) & (rows.history_days >= 90)
    # Secondary victims and in-progress rows are excluded from model training, not from safety reporting.
    return {k: {"rows": int(v.sum()), "flagged": int((p[v.to_numpy()] >= threshold).sum())} for k, v in masks.items()}


def gates(candidate, baseline, *, validation):
    c, b = candidate["metrics"], baseline["metrics"]
    checks = {"pr_auc_gain": c["raw_pr_auc"] is not None and b["raw_pr_auc"] is not None and c["raw_pr_auc"] >= b["raw_pr_auc"] + MIN_AP_GAIN,
              "precision_target": c["precision"] >= max(.5, b["precision"] - .02),
              "recall_not_materially_lower": c["recall"] >= b["recall"] - RECALL_TOLERANCE,
              "fpr_not_higher": c["fpr"] <= b["fpr"]}
    for key, value in baseline["safety_slices"].items():
        new = candidate["safety_slices"][key]
        checks[key + "_not_worse"] = value["rows"] > 0 and new["rows"] == value["rows"] and new["flagged"] <= value["flagged"]
    if validation:
        checks["cpu_latency_budget"] = candidate["deployment"]["p95_batch_128_ms"] <= MAX_BATCH_MS
        checks["artifact_budget"] = candidate["deployment"]["artifact_bytes"] <= MAX_ARTIFACT_BYTES
    return {k: bool(v) for k, v in checks.items()}


def scores(model, rows, X, mask):
    raw = model.raw_scores(X)
    calibrated = model.calibrated(raw)
    p = calibrated if calibrated is not None else raw
    decision = p if model.meta["threshold"].get("on") == "calibrated" else raw
    y = rows["y"].to_numpy() if "y" in rows else rows["label"].to_numpy()
    # Excluded account rows are scored only for safety slices; no insufficient-history decisions are counted.
    m = np.asarray(mask, dtype=bool)
    met = operating_metrics(y[m], raw[m], p[m], model.threshold) if model.meta["threshold"].get("on") == "calibrated" else operating_metrics(y[m], raw[m], raw[m], model.threshold)
    safe = rows if "role" not in rows else rows[rows.n_transactions >= account.MIN_ACCOUNT_TRANSACTIONS]
    d = decision if "role" not in rows else decision[(rows.n_transactions >= account.MIN_ACCOUNT_TRANSACTIONS).to_numpy()]
    return {"metrics": met, "safety_slices": slices(safe, d, model.threshold)}


def deploy_stats(model, X, path):
    sample = X.iloc[:BATCH]
    model.raw_scores(sample)
    ts = []
    for _ in range(12):
        t = time.perf_counter()
        model.raw_scores(sample)
        ts.append((time.perf_counter() - t) * 1000)
    return {"artifact_bytes": sum((path / f).stat().st_size for f in ("model.json", "metadata.json")),
            "p95_batch_128_ms": float(np.quantile(ts, .95)), "batch_rows": len(sample)}


def candidates(name, rows, X, work):
    acct = name == "account_model"
    features = list(ACCOUNT_FEATURES + GRAPH_FEATURES if acct else TXN_FEATURES)
    assert not (set(features) & FORBIDDEN_INPUTS)
    if acct:
        split = account.split_groups(rows["group"])
        usable = rows.usable.to_numpy()
        tr, vm = ~split & usable, split
        y = rows.y.to_numpy()
        calibration_groups = rows.loc[vm & usable, "group"].to_numpy()
        calibration_time = None
    else:
        day = (rows.timestamp - rows.timestamp.min()).dt.days.to_numpy()
        tr, vm = day < 84, (day >= 84) & (day < 102)
        usable = np.ones(len(rows), dtype=bool)
        y = rows.label.to_numpy()
        calibration_groups = None
        calibration_time = rows.loc[vm, "timestamp"].astype("int64").to_numpy()
    Xt, Xv = X.loc[tr, features], X.loc[vm & usable, features]
    yt, yv = y[tr], y[vm & usable]
    val_rows, val_X, val_mask = rows.loc[vm], X.loc[vm], usable[vm]
    print(name, "train", len(yt), "positives", int(yt.sum()), "validation", len(yv), "positives", int(yv.sum()), flush=True)
    champ = served.load(name)
    if champ._booster is not None:
        champ._booster.set_param({"nthread": 2})
    baseline = scores(champ, val_rows, val_X, val_mask)
    baseline["deployment"] = deploy_stats(champ, Xv, ART / name)
    entries = {"served_champion": {"version": champ.version, "family": champ.meta["family"], "validation": baseline}}
    models = {"served_champion": champ}
    ratio = float((yt == 0).sum() / yt.sum())
    fits = [
        ("logistic", lambda: fit_logistic(Xt, yt, .1, features)),
        ("xgboost_depth3", lambda: fit_xgb(Xt, yt, Xv, yv, {"max_depth": 3, "min_child_weight": 2, "scale_pos_weight": np.sqrt(ratio), "nthread": 2}, features, rounds=400)),
        ("xgboost_depth5", lambda: fit_xgb(Xt, yt, Xv, yv, {"max_depth": 5, "min_child_weight": 5, "scale_pos_weight": np.sqrt(ratio), "nthread": 2}, features, rounds=400)),
        ("deep_mlp_32_16", lambda: fit_mlp(Xt, yt, features, (32,16))),
        ("deep_mlp_64_32_16", lambda: fit_mlp(Xt, yt, features, (64,32,16))),
    ]
    for label, fit in fits:
        print("fitting", name, label, flush=True)
        f = fit()
        raw = f.predict(Xv)
        cal = choose_calibration(yv, raw, groups=calibration_groups, time_order=calibration_time)
        p = served.ScoringModel("calibration", {"calibration": cal}, features).calibrated(raw)
        threshold, rule = pick_operating_threshold(yv, p, .5)
        meta = {"model": name, "model_version": f"benchmark-{name}-{label}", "family": f.family,
                "calibration": cal, "threshold": threshold_record(threshold, rule, yv, p),
                "feature_schema_version": champ.meta["feature_schema_version"], "generator_version": champ.meta["generator_version"],
                "training_ranges": training_ranges(Xt, features), "params": f.params,
                "dataset": {"source": "synthetic forensic ledger", "train_ledger_seed": LEDGERS["train"].seed}}
        dest = work / f"{name}-{label}"
        export(f, dest, meta)
        model = served.load(dest.name, work)
        if model._booster is not None:
            model._booster.set_param({"nthread": 2})
        # Validate the actual serialized predictor, not just the training library.
        np.testing.assert_allclose(model.raw_scores(Xv), raw, atol=1e-6, rtol=1e-5)
        # Re-select only on the identical validation rows using exported numeric scores; never the holdout.
        exported_p = model.calibrated(model.raw_scores(Xv))
        threshold, rule = pick_operating_threshold(yv, exported_p, .5)
        model.meta["threshold"] = threshold_record(threshold, rule, yv, exported_p)
        (dest / "metadata.json").write_text(json.dumps(model.meta, indent=2))
        result = scores(model, val_rows, val_X, val_mask)
        result["deployment"] = deploy_stats(model, Xv, dest)
        result["gates"] = gates(result, baseline, validation=True)
        entries[label] = {"version": model.version, "family": f.family, "parameters": f.params,
                          "training_seconds": f.train_seconds, "validation": result}
        models[label] = model
        print(label, "AP", round(result["metrics"]["raw_pr_auc"],4), "precision", round(result["metrics"]["precision"],4),
              "failed gates", [k for k,v in result["gates"].items() if not v], flush=True)
    eligible = [key for key, entry in entries.items() if key != "served_champion" and all(entry["validation"]["gates"].values())]
    chosen = max(eligible, key=lambda key: entries[key]["validation"]["metrics"]["raw_pr_auc"]) if eligible else "served_champion"
    return {"candidates": entries, "selected_on_validation": chosen, "selection_frozen_before_fresh_holdout": True}, models


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--trusted-cache", type=Path)
    ap.add_argument("--output", type=Path, default=REPORT)
    ap.add_argument("--fresh-seed", type=int, default=FRESH_SEED, help="New untouched seed for a new experiment; use 707 only to reproduce this benchmark")
    ap.add_argument("--staging-dir", type=Path, help="Keep release-review-eligible artifacts here; never overwrite served files")
    args = ap.parse_args()
    if args.fresh_seed in {c.seed for c in LEDGERS.values()}:
        raise SystemExit("Fresh holdout seed must be independent of all previously registered ledgers.")
    if args.staging_dir and (args.staging_dir.resolve() == ART.resolve() or args.staging_dir.resolve().is_relative_to(ART.resolve())):
        raise SystemExit("Choose a staging directory outside the served artifact root.")
    if args.output.exists():
        raise SystemExit("Refusing to overwrite a completed holdout benchmark. Use a new report and a new holdout for new model choices.")
    t = time.perf_counter()
    if args.trusted_cache is not None:
        # Cache producer may still be building account snapshots; begin transaction training first.
        lock = args.trusted_cache / ".benchmark_running"
        try:
            with lock.open("x") as f:
                f.write(str(args.output.resolve()))
        except FileExistsError:
            raise SystemExit("A benchmark is already running on this trusted cache.")
        atexit.register(lock.unlink, missing_ok=True)
        rows = pd.read_pickle(args.trusted_cache / "train_tx_rows.pkl")
        tx = pd.read_pickle(args.trusted_cache / "train_tx_X.pkl")
        accounts = None
    else:
        rows, tx, accounts = build_tables("train")
    report = {"environment": environment(), "data": "synthetic only; not evidence of real-bank fraud performance",
              "training_ledger": asdict(LEDGERS["train"]), "fresh_holdout_seed": args.fresh_seed,
              "split": {"transactions": "days 0–83 fit, 84–101 validation", "accounts": "scenario/account-group disjoint validation; point-in-time snapshots"},
              "policy": {"min_ap_gain": MIN_AP_GAIN, "min_precision": .5, "recall_tolerance": RECALL_TOLERANCE,
                         "fpr_no_increase": True, "max_artifact_bytes": MAX_ARTIFACT_BYTES, "max_batch_128_ms": MAX_BATCH_MS,
                         "selection": "highest validation raw average precision among safety- and CPU-eligible candidates; fresh holdout may veto only"},
              "tasks": {}}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="fraud-model-bench-") as tmp, threadpool_limits(limits=2):
        work = Path(tmp)
        all_models = {}
        report["tasks"]["transaction_model"], all_models["transaction_model"] = candidates("transaction_model", rows, tx, work)
        del rows, tx
        if accounts is None:
            file = args.trusted_cache / "train_acct.pkl"
            deadline = time.monotonic() + 600
            while True:
                if file.exists():
                    try:
                        accounts = pd.read_pickle(file)
                        break
                    except (EOFError, OSError, ValueError):
                        pass  # local cache producer may not have closed the file yet
                if time.monotonic() >= deadline:
                    raise TimeoutError("Account snapshot cache did not finish.")
                time.sleep(2)
        report["tasks"]["account_model"], all_models["account_model"] = candidates("account_model", accounts, accounts, work)
        print("Validation choices frozen:", {k: v["selected_on_validation"] for k,v in report["tasks"].items()}, flush=True)
        # Freeze and record validation choices before generating any held-out account or transfer.
        frozen = json.dumps(report, sort_keys=True, default=str).encode()
        (work / "frozen_validation.json").write_bytes(frozen)
        report["frozen_validation_sha256"] = hashlib.sha256(frozen).hexdigest()
        del accounts
        LEDGERS["phase3-fresh"] = replace(LEDGERS["holdout_2026_11_roles"], seed=args.fresh_seed, days=120)
        report["fresh_holdout"] = asdict(LEDGERS["phase3-fresh"])
        print("Generating unseen holdout", args.fresh_seed, flush=True)
        rows, tx, accounts = build_tables("phase3-fresh")
        for name, r, X, mask in (("transaction_model", rows, tx, np.ones(len(rows), bool)),
                                  ("account_model", accounts, accounts, accounts.usable.to_numpy())):
            task = report["tasks"][name]
            models = all_models[name]
            baseline = scores(models["served_champion"], r, X, mask)
            for label, model in models.items():
                result = scores(model, r, X, mask)
                if label != "served_champion":
                    result["gates"] = gates(result, baseline, validation=False)
                task["candidates"][label]["fresh_holdout"] = result
            selected = task["selected_on_validation"]
            task["decision"] = ("eligible_for_release_review" if selected != "served_champion" and
                                all(task["candidates"][selected]["fresh_holdout"]["gates"].values()) else "retain_served_champion")
            # Never mutate the currently served artifacts automatically. Release also requires downstream role/trace
            # and distribution checks; the existing version stays intact until a verified release is ready.
            if task["decision"] == "eligible_for_release_review" and args.staging_dir:
                target = args.staging_dir / f"{name}-{selected}"
                shutil.copytree(work / f"{name}-{selected}", target)
            print(name, task["decision"], flush=True)
        report["runtime_seconds"] = round(time.perf_counter() - t, 2)
        args.output.write_text(json.dumps(report, indent=2, default=str, allow_nan=False) + "\n")
    print("Report", args.output, flush=True)


if __name__ == "__main__":
    main()
