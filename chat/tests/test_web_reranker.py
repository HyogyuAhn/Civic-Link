"""No network or model download during tests."""
from pathlib import Path

import pytest

from civic_link.web_reranker import ARTIFACTS, CompactReranker, _thread_count
from prepare_web_reranker import prepare

CACHE = Path(__file__).resolve().parents[1] / ".cache/web-models/reranker"


@pytest.mark.parametrize("system,arch,cores,expected", [
    ("Darwin", "arm64", 24, 16),
    ("Darwin", "arm64", 18, 16),
    ("Darwin", "arm64", 12, 10),
    ("Darwin", "arm64", 8, 4),
    ("Darwin", "x86_64", 16, 4),
    ("Windows", "AMD64", 16, 4),
    ("Windows", "AMD64", 2, 2),
    ("Windows", "AMD64", None, 1),
])
def test_reranker_thread_budget(monkeypatch, system, arch, cores, expected):
    monkeypatch.setattr("os.cpu_count", lambda: cores)
    monkeypatch.setattr("platform.system", lambda: system)
    monkeypatch.setattr("platform.machine", lambda: arch)
    assert _thread_count(None) == expected
    assert _thread_count(1) == 1
    assert _thread_count(32) == (cores or 1)


def test_offline_prepare_does_not_create_missing_model(tmp_path):
    with pytest.raises(FileNotFoundError, match="--download"):
        prepare(tmp_path / "model")
    assert not (tmp_path / "model").exists()


def test_corrupt_model_rejected_before_creating_inference_session(tmp_path):
    path = tmp_path / "model_quantized.onnx"
    path.write_bytes(b"truncated")
    with pytest.raises(ValueError, match=path.name):
        CompactReranker(tmp_path)
    with pytest.raises(ValueError, match=path.name):
        prepare(tmp_path, download=True)
    assert path.read_bytes() == b"truncated"


def test_bad_input_hash_does_not_publish_partial_files(tmp_path):
    source = tmp_path / "source"
    source.mkdir()
    (source / "model_quantized.onnx").write_bytes(b"unexpected")
    with pytest.raises(ValueError, match="original.onnx"):
        prepare(tmp_path / "dest", source=source)
    assert not list((tmp_path / "dest").iterdir())


@pytest.mark.parametrize("options", [{"max_length": 7}, {"max_length": 8193}, {"threads": 0}])
def test_reject_invalid_runtime_limits(tmp_path, options):
    with pytest.raises(ValueError):
        CompactReranker(tmp_path, **options)


@pytest.mark.skipif(not all((CACHE / name).is_file() for name in ARTIFACTS),
                    reason="Offline INT8 BGE weights are not installed")
def test_real_cpu_logits_order_truncation_and_query_limit():
    pytest.importorskip("onnxruntime")
    pytest.importorskip("tokenizers")
    model = CompactReranker(CACHE, max_length=64)
    query = "주민등록등본 발급"
    docs = ["주민등록등본 인터넷 발급 무료", "휴대전화 수리 방법"]
    scores = model.score(query, docs)
    assert scores[0] > scores[1]
    assert model.score(query, docs[::-1]) == pytest.approx(scores[::-1])
    assert model.score(query, []) == []
    assert len(model.score(query, [docs[0] * 100])) == 1
    with pytest.raises(ValueError, match="query"):
        model.score(query * 100, docs)
    with pytest.raises(ValueError, match="passage"):
        model.score(query, [" "])
