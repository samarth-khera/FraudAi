"""Export parity, explanations and the fail-closed deployment selection policy."""
import json

import numpy as np
import pandas as pd
import pytest

from backend.app.intelligence import models
from backend.app.intelligence.explain import contributions
from ml.forensics.benchmark_deployment_models import fit_mlp, gates, operating_metrics
from ml.forensics.modeling import export


def test_compact_deep_network_exports_exact_cpu_scores_and_finite_explanations(tmp_path):
    rng = np.random.default_rng(21)
    X = pd.DataFrame(rng.normal(size=(150, 4)), columns=["a", "b", "c", "d"])
    y = (X.a + X.b * X.c > 0).astype(int).to_numpy()
    X.loc[::11, "b"] = np.nan
    fitted = fit_mlp(X, y, list(X.columns), (16, 8))
    export(fitted, tmp_path / "candidate", {"model_version": "test", "threshold": {"value": .5}})
    m = models.load("candidate", tmp_path)
    np.testing.assert_allclose(m.raw_scores(X), fitted.predict(X), atol=1e-10)
    c = contributions(m, X.iloc[:20])
    assert c.shape == (20, 4) and np.isfinite(c).all()
    # Approximate integrated gradients should sum to the logit difference from the reference input.
    def logit(z):
        for w, b in zip(m._weights[:-1], m._biases[:-1]):
            z = np.maximum(z @ w + b, 0)
        return (z @ m._weights[-1] + m._biases[-1]).ravel()
    z = m.standardized(X.iloc[:20])
    np.testing.assert_allclose(c.sum(1), logit(z) - logit(np.zeros_like(z)), atol=.1)
    assert (tmp_path / "candidate" / "model.json").stat().st_size < 100_000


def test_invalid_mlp_artifact_is_unavailable(tmp_path):
    d = tmp_path / "invalid"
    d.mkdir()
    (d / "metadata.json").write_text(json.dumps({"features": ["x"], "model_version": "invalid", "format": "mlp_relu_json", "threshold": {"value": .5}}))
    (d / "model.json").write_text(json.dumps({"weights": [[[1.]], [[2.]]], "biases": [[0], [0]], "impute": [0.],
                                               "mean": [0.], "scale": [0.], "indicator_columns": []}))
    with pytest.raises(models.ModelArtifactUnavailable):
        models.load("invalid", tmp_path)


def test_selection_requires_improvement_and_no_protected_role_regression():
    baseline = {"metrics": {"raw_pr_auc": .65, "precision": .55, "recall": .6, "fpr": .1},
                "safety_slices": {"victim": {"rows": 10, "flagged": 1}}}
    candidate = {"metrics": {"raw_pr_auc": .7, "precision": .6, "recall": .65, "fpr": .08},
                 "safety_slices": {"victim": {"rows": 10, "flagged": 1}},
                 "deployment": {"artifact_bytes": 1000, "p95_batch_128_ms": 2}}
    assert all(gates(candidate, baseline, validation=True).values())
    candidate["safety_slices"]["victim"]["flagged"] = 2
    assert not gates(candidate, baseline, validation=False)["victim_not_worse"]
    candidate["metrics"]["precision"] = .49
    assert not gates(candidate, baseline, validation=False)["precision_target"]
    candidate["safety_slices"]["victim"]["rows"] = 0
    assert not gates(candidate, baseline, validation=False)["victim_not_worse"]


def test_operating_metrics_keep_equal_scores_together():
    m = operating_metrics([1, 0, 1, 0], [.8, .8, .2, .1], [.8, .8, .2, .1], .8)
    assert (m["tp"], m["fp"], m["precision"]) == (1, 1, .5)


def test_graph_windows_keep_exact_boundaries_and_as_of_filter():
    from backend.app.intelligence.features import graph_features

    t = pd.Timestamp("2026-01-04")
    tx = pd.DataFrame([
        ("root", t, "A", "B"), ("reach", t + pd.Timedelta(days=3), "B", "C"),
        ("late", t + pd.Timedelta(days=3, seconds=1), "B", "D"),
        ("shared", t - pd.Timedelta(days=3), "E", "B"),
        ("early", t - pd.Timedelta(days=3, seconds=1), "F", "B"),
        ("before", t - pd.Timedelta(seconds=1), "B", "G"),
    ], columns=["transaction_id", "timestamp", "sender_account_id", "receiver_account_id"])
    tx["amount"] = 1000.
    tx["sender_balance_before"] = 5000.
    f = graph_features(tx, ["A"])
    assert f.loc["A", "two_hop_out_reach_log"] == np.log1p(1)
    assert f.loc["A", "shared_recipient_senders_log"] == np.log1p(1)
    before = graph_features(tx, ["A"], as_of=t)
    assert before.loc["A", "two_hop_out_reach_log"] == 0.


def test_incomplete_metadata_is_unavailable_not_a_crash(tmp_path):
    d = tmp_path / "broken"
    d.mkdir()
    (d / "metadata.json").write_text(json.dumps({"format": "mlp_relu_json", "features": ["x"]}))
    with pytest.raises(models.ModelArtifactUnavailable):
        models.load("broken", tmp_path)
