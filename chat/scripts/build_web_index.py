"""Build the portable E5 index. Model preparation requires onnx==1.19.1."""
from __future__ import annotations

import argparse
import hashlib
from pathlib import Path
import tempfile
import time
import urllib.request

import _bootstrap
import numpy as np

from civic_link.agent.index import DenseIndex, build_dense_index, load_corpus, normalized_vectors
from civic_link.common import ROOT
from civic_link.web_embed import LocalEmbedder, ARTIFACTS, REVISION, REPOSITORY


SOURCE_SHA256 = "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193"


def _sha256(path: Path) -> str:
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def _externalize(directory: Path) -> None:
    """Move the same quantized tensors out of the graph, leaving the encoder unchanged."""
    import onnx

    with tempfile.TemporaryDirectory(dir=directory) as temp:
        staging = Path(temp)
        onnx.save_model(
            onnx.load(directory / "model_quantized.onnx"), staging / "model_quantized.onnx",
            save_as_external_data=True, all_tensors_to_one_file=True,
            location="model_quantized.data", size_threshold=64 * 1024,
        )
        for name in ("model_quantized.onnx", "model_quantized.data"):
            if _sha256(staging / name) != ARTIFACTS[name]:
                raise ValueError(f"unexpected {name} after conversion; check onnx==1.19.1")
        # Keep the original graph usable until the new weights are in place.
        (staging / "model_quantized.data").replace(directory / "model_quantized.data")
        (staging / "model_quantized.onnx").replace(directory / "model_quantized.onnx")


def download(directory: Path) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    origin = f"https://huggingface.co/{REPOSITORY}/resolve/{REVISION}"
    graph = directory / "model_quantized.onnx"
    data = directory / "model_quantized.data"
    if data.exists() and _sha256(data) != ARTIFACTS[data.name]:
        raise ValueError(f"unexpected checksum for {data.name}")
    split = graph.is_file() and _sha256(graph) == ARTIFACTS[graph.name]
    if split and not data.is_file():
        raise FileNotFoundError("Missing model_quantized.data. Prepare a new --model directory.")
    urls = {f"{origin}/tokenizer.json": ARTIFACTS["tokenizer.json"]}
    if not split:
        urls[f"{origin}/onnx/model_quantized.onnx"] = SOURCE_SHA256
    # The intfloat model card specifies MIT but does not include a LICENSE file.
    # Include the upstream E5 project's MIT license and attribution verbatim.
    license_url = "https://raw.githubusercontent.com/microsoft/unilm/0e31c7c09737df491e7ff74ded19614b884c52b4/LICENSE"
    urls[license_url] = "904dc4d8749877f1dba1cda48200d2462dccbeb7c134d5e4ef6fa75e0198c8fe"
    for url, sha256 in urls.items():
        target = directory / url.rsplit("/", 1)[-1]
        if target.is_file():
            if _sha256(target) == sha256:
                continue
            raise ValueError(f"{target.name} has an unexpected checksum; choose a new directory")
        print(f"Downloading {target.name}", flush=True)
        with tempfile.NamedTemporaryFile(dir=directory, delete=False) as stream:
            temp = Path(stream.name)
        try:
            digest = hashlib.sha256()
            with urllib.request.urlopen(url, timeout=120) as response, temp.open("wb") as stream:
                while block := response.read(1024 * 1024):
                    digest.update(block)
                    stream.write(block)
            if digest.hexdigest() != sha256:
                raise ValueError(f"checksum mismatch for {target.name}")
            temp.replace(target)
        finally:
            temp.unlink(missing_ok=True)
    if not split:
        _externalize(directory)
    notice = directory / "NOTICE"
    if not notice.exists():
        notice.write_text(
            "Multilingual E5 Small (MIT)\n"
            "Model card: https://huggingface.co/intfloat/multilingual-e5-small/tree/"
            "614241f622f53c4eeff9890bdc4f31cfecc418b3\n"
            f"ONNX conversion and tokenizer: https://huggingface.co/{REPOSITORY}/tree/{REVISION}\n"
            f"E5 project license: {license_url}\n",
            encoding="utf-8",
        )
    description = "Civic-Link stores the unchanged INT8 tensors in an ONNX external data file."
    if description not in notice.read_text(encoding="utf-8"):
        with notice.open("a", encoding="utf-8", newline="\n") as stream:
            stream.write(description + "\n")


class Resumable:
    """Small checkpoints keyed by exact text, model revision and batch order."""

    def __init__(self, model: LocalEmbedder, cache_dir: Path):
        self.embedder = model
        self.fingerprint = model.fingerprint
        self.model = model.model
        self.cache_dir = cache_dir
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    def embed(self, texts, *, query=False):
        if query:
            raise ValueError("Only corpus passages are cached")
        digest = hashlib.sha256(self.fingerprint.encode())
        for text in texts:
            digest.update(hashlib.sha256(text.encode()).digest())
        target = self.cache_dir / (digest.hexdigest() + ".npy")
        if target.exists():
            return normalized_vectors(np.load(target, allow_pickle=False), rows=len(texts))
        # Single-row inference avoids cross-document dynamic quantization effects
        # and padding short sections to the length of adjacent legal articles.
        vectors = normalized_vectors([self.embedder.embed([text])[0] for text in texts], rows=len(texts))
        with tempfile.NamedTemporaryFile(dir=self.cache_dir, delete=False) as stream:
            temp = Path(stream.name)
            np.save(stream, vectors, allow_pickle=False)
        temp.replace(target)
        return vectors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=ROOT / "data/corpus/civic.sqlite")
    parser.add_argument("--output", type=Path, default=ROOT / "outputs/agent-index/civic-local.npz")
    parser.add_argument("--model", type=Path, default=ROOT / ".cache/web-models/embedder")
    parser.add_argument("--download", action="store_true", help="Fetch missing pinned files, verifying SHA-256")
    args = parser.parse_args()
    if args.download:
        download(args.model)
    model = LocalEmbedder(args.model)
    start = time.monotonic()

    def progress(done, total):
        if done % 160 == 0 or done == total:
            print(f"{done}/{total} ({time.monotonic()-start:.1f}s)", flush=True)

    if not args.output.exists():
        cached = Resumable(model, args.output.parent / ".embedding-batches")
        with tempfile.TemporaryDirectory(dir=args.output.parent) as staging:
            temp = Path(staging) / "index.npz"
            build_dense_index(args.db, temp, cached, batch_size=32, progress=progress)
            DenseIndex.load(temp, load_corpus(args.db), model)
            if args.output.exists():
                raise FileExistsError(args.output)
            temp.replace(args.output)
    index = DenseIndex.load(args.output, load_corpus(args.db), model)
    print(f"Verified {args.output.name}: {index.vectors.shape}, {index.metadata['vectors_sha256']}")


if __name__ == "__main__":
    main()
