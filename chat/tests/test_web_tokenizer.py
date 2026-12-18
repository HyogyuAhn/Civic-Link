"""Exact parity of the installed E5 and BGE tokenizer profiles, in both orders."""
from pathlib import Path
import hashlib

import pytest

from civic_link.web_embed import ARTIFACTS as E5
from civic_link.web_reranker import ARTIFACTS as BGE
from civic_link.web_tokenizer import WebTokenizer


BASE = Path(__file__).resolve().parents[1] / ".cache/web-models"
FILES = {"embedder": E5["tokenizer.json"], "reranker": BGE["tokenizer.json"]}
SAMPLES = ["두  칸과   끝 공백 \n", "발급 <mask> 수수료", "\t가  나\n\n", "한글 ① 👍"]


def profile(tokenizer):
    # Compare every serialized setting (including vocabulary scores), as well
    # as inputs for which E5 and BGE are known to produce different token IDs.
    digest = hashlib.sha256(tokenizer.to_str().encode()).hexdigest()
    return digest, [tokenizer.encode(s).ids for s in SAMPLES]


@pytest.mark.skipif(not all((BASE / folder / "tokenizer.json").exists() for folder in FILES),
                    reason="Both pinned tokenizer files must be installed")
def test_shared_vocabulary_preserves_distinct_tokenizers():
    Tokenizer = pytest.importorskip("tokenizers").Tokenizer
    expected = {}
    for folder, digest in FILES.items():
        path = BASE / folder / "tokenizer.json"
        assert hashlib.sha256(path.read_bytes()).hexdigest() == digest
        expected[folder] = profile(Tokenizer.from_file(str(path)))
    assert expected["embedder"][1] != expected["reranker"][1]
    for left, right in (("embedder", "reranker"), ("reranker", "embedder")):
        first = WebTokenizer(BASE / left / "tokenizer.json", FILES[left])
        assert profile(first.tokenizer) == expected[left]
        first.tokenizer.enable_truncation(max_length=8)
        first.tokenizer.enable_padding(length=8, pad_id=1, pad_token="<pad>")
        second = WebTokenizer(BASE / right / "tokenizer.json", FILES[right])
        assert profile(second.tokenizer) == expected[right]
        assert len(first.tokenizer.encode("발급").ids) == 8
        del first, second
