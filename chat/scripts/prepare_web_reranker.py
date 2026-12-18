"""Prepare pinned INT8 weights for offline CPU use. Build-only dependency: onnx==1.19.1."""
from __future__ import annotations

import argparse
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import urllib.request

import _bootstrap
from civic_link.web_reranker import ARTIFACTS, verify_file


REPOSITORY = "onnx-community/bge-reranker-v2-m3-ONNX"
REVISION = "6f5ff65298512715a1e669753bc754d2bc8f367b"
BASE = f"https://huggingface.co/{REPOSITORY}/resolve/{REVISION}"
INPUTS = {
    "model_quantized.onnx": (
        f"{BASE}/onnx/model_quantized.onnx",
        "912fc1215c2dbff6499700534bd8d31253af01573861abbfc43afd1fab6cce5d",
    ),
    "tokenizer.json": (f"{BASE}/tokenizer.json", ARTIFACTS["tokenizer.json"]),
    "LICENSE": (
        "https://www.apache.org/licenses/LICENSE-2.0.txt",
        "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30",
    ),
}
NOTICE = f"""BGE Reranker v2-m3 by Beijing Academy of Artificial Intelligence (BAAI).
Source: https://huggingface.co/BAAI/bge-reranker-v2-m3 (Apache License 2.0)
INT8 conversion: https://huggingface.co/{REPOSITORY}/tree/{REVISION}
Civic-Link stores the same INT8 tensors in an ONNX external data file.
The tokenizer is unchanged. See LICENSE for the full terms.
"""


def prepare(directory: Path, *, download: bool = False, source: Path | None = None) -> None:
    expected = {**ARTIFACTS, "LICENSE": INPUTS["LICENSE"][1]}
    missing = []
    for name, digest in expected.items():
        if (directory / name).is_file():
            verify_file(directory / name, digest)
        else:
            missing.append(name)
    if missing and not download and source is None:
        raise FileNotFoundError("Missing reranker files. Use --download or --source DIR.")
    directory.mkdir(parents=True, exist_ok=True)
    if missing:
        with TemporaryDirectory(dir=directory) as temp:
            staging = Path(temp)
            convert = bool({"model_quantized.onnx", "model_quantized.data"} & set(missing))
            for name, (url, digest) in INPUTS.items():
                if name not in missing and not (convert and name == "model_quantized.onnx"):
                    continue
                path = staging / ("original.onnx" if name == "model_quantized.onnx" else name)
                if source:
                    shutil.copyfile(source / name, path)
                else:
                    print(f"Downloading {name}", flush=True)
                    with urllib.request.urlopen(url, timeout=120) as response, path.open("wb") as out:
                        shutil.copyfileobj(response, out, length=1024 * 1024)
                verify_file(path, digest)
            if convert:
                import onnx
                # Keep only the graph and small constants inline. The runtime can
                # load large tensors directly from disk without parsing a 570 MB proto.
                onnx.save_model(
                    onnx.load(staging / "original.onnx"), staging / "model_quantized.onnx",
                    save_as_external_data=True, all_tensors_to_one_file=True,
                    location="model_quantized.data", size_threshold=64 * 1024,
                )
            for name in missing:
                verify_file(staging / name, expected[name])
            for name in missing:
                (staging / name).replace(directory / name)
    notice = directory / "NOTICE"
    if not notice.exists() or notice.read_text(encoding="utf-8") != NOTICE:
        notice.write_text(NOTICE, encoding="utf-8", newline="\n")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=_bootstrap.ROOT / ".cache/web-models/reranker")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--download", action="store_true", help="Fetch missing pinned files")
    group.add_argument("--source", type=Path, help="Folder containing original ONNX, tokenizer.json and LICENSE")
    args = parser.parse_args()
    prepare(args.output, download=args.download, source=args.source)
    print(f"Verified BGE INT8 files in {args.output}")


if __name__ == "__main__":
    main()
