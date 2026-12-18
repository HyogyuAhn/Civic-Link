"""Portable encoder behavior and reproducible index assembly, without network access."""
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest

from build_web_index import Resumable
from civic_link.web_embed import ARTIFACTS, DIMENSION, LocalEmbedder, _pool


def test_masked_pooling_and_invalid_rows():
    states = np.array([[[1, 0], [2, 4], [99, -99]], [[0, 2], [4, 0], [0, 1]]], dtype=np.float32)
    mask = np.array([[1, 1, 0], [1, 1, 1]])
    np.testing.assert_allclose(_pool(states, mask), [[0.6, 0.8], [0.8, 0.6]], atol=1e-6)
    with pytest.raises(ValueError, match="empty"):
        _pool(states, mask * 0)
    with pytest.raises(ValueError, match="shape"):
        _pool(states, mask[:, :2])


def test_no_auto_download_and_reject_bad_files(tmp_path):
    model = LocalEmbedder(tmp_path)
    assert model._session is None
    with pytest.raises(FileNotFoundError):
        model.embed(["질문"], query=True)
    assert not list(tmp_path.iterdir())
    for key in ARTIFACTS:
        (tmp_path / Path(key).name).write_bytes(b"changed")
    with pytest.raises(ValueError, match="모델 파일"):
        _ = model.fingerprint
    with pytest.raises(ValueError, match="non-empty"):
        model.embed(["   "])


def test_distinct_prefixes_and_mask_inputs(tmp_path):
    seen = []

    def encode(texts):
        seen.extend(texts)
        return [SimpleNamespace(ids=[0, 2, 1], attention_mask=[1, 1, 0], type_ids=[0, 0, 0])
                for _ in texts]

    def run(outputs, inputs):
        assert outputs == ["last_hidden_state"]
        assert all(array.dtype == np.int64 for array in inputs.values())
        assert inputs["attention_mask"].tolist() == [[1, 1, 0]]
        assert inputs["token_type_ids"].tolist() == [[0, 0, 0]]
        return [np.ones((1, 3, DIMENSION), dtype=np.float32)]

    model = LocalEmbedder(tmp_path)
    model._tokenizer = SimpleNamespace(encode_batch=encode)
    model._session = SimpleNamespace(run=run)
    model.embed(["등본"], query=True)
    model.embed(["민원 안내"])
    assert seen == ["query: 등본", "passage: 민원 안내"]


def test_checkpoint_reuse_checks_order_and_identity(tmp_path):
    calls = []

    def encode(texts):
        calls.extend(texts)
        return [[1, 0]]

    model = SimpleNamespace(model="fixture", fingerprint="one", embed=encode)
    first = Resumable(model, tmp_path).embed(["A", "B"])
    np.testing.assert_equal(Resumable(model, tmp_path).embed(["A", "B"]), first)
    assert calls == ["A", "B"]
    Resumable(model, tmp_path).embed(["B", "A"])
    model.fingerprint = "two"
    Resumable(model, tmp_path).embed(["A", "B"])
    assert calls == ["A", "B", "B", "A", "A", "B"]


def test_external_weights_verified_without_changing_encoder_identity(tmp_path, monkeypatch):
    import hashlib

    for name in ARTIFACTS:
        data = name.encode()
        (tmp_path / name).write_bytes(data)
        monkeypatch.setitem(ARTIFACTS, name, hashlib.sha256(data).hexdigest())
    model = LocalEmbedder(tmp_path)
    # Existing civic-local.npz and resumable checkpoints identify this encoder.
    assert model.fingerprint == "73086f4b4bbde597f1729cbbb8dbf7f5ba894df1bd5c85a9b706f82a4f6b893d"
    (tmp_path / "model_quantized.data").write_bytes(b"truncated")
    with pytest.raises(ValueError, match="model_quantized.data"):
        _ = model.fingerprint


def test_conversion_checks_outputs_before_replacing_original(tmp_path, monkeypatch):
    import sys
    from build_web_index import _externalize

    graph = tmp_path / "model_quantized.onnx"
    graph.write_bytes(b"original")

    def save_invalid(model, path, **kwargs):
        path.write_bytes(b"unexpected")

    monkeypatch.setitem(sys.modules, "onnx", SimpleNamespace(load=lambda path: None, save_model=save_invalid))
    with pytest.raises(ValueError, match="after conversion"):
        _externalize(tmp_path)
    assert graph.read_bytes() == b"original"
    assert not (tmp_path / "model_quantized.data").exists()
