"""Build and verify the compact lexical index with the pinned Kiwi tokenizer."""
from __future__ import annotations

import argparse
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory

from _bootstrap import ROOT
from kiwipiepy import __version__ as kiwi_version
from restore_data import sha, verify

from civic_link.agent.bm25 import BM25Index
from civic_link.agent.index import corpus_fingerprint, load_corpus, passage
from civic_link.tokenization import TOKENIZER_NAME, tokenize
from civic_link.web_retrieval import _LEXICON_VERSION


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--db', type=Path, default=ROOT / 'data/corpus/civic.sqlite')
    parser.add_argument('--output', type=Path, default=ROOT / 'outputs/agent-index/civic-local.bm25.npz')
    parser.add_argument('--restore-corpus', action='store_true', help='Restore the pinned SQLite snapshot')
    parser.add_argument('--verify', action='store_true', help='Recompute and compare without replacing the index')
    args = parser.parse_args()
    if f'{TOKENIZER_NAME}:{kiwi_version}:' != _LEXICON_VERSION:
        parser.error('Kiwi or tokenizer version differs from the version pinned by web_retrieval.py.')
    if not args.verify and args.output.exists():
        parser.error('Output exists. Use --verify or choose another --output.')
    if args.restore_corpus:
        if args.db.resolve() != (ROOT / 'data/corpus/civic.sqlite').resolve():
            parser.error('--restore-corpus requires the program corpus path.')
        verify(restore=True)
    chunks = load_corpus(args.db)
    fingerprint = corpus_fingerprint(chunks)
    counts = (Counter(tokenize(passage(chunk))) for chunk in chunks)
    index = BM25Index.build(len(chunks), counts)
    args.output.parent.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=args.output.parent) as folder:
        staged = Path(folder) / args.output.name
        index.save(staged, fingerprint, _LEXICON_VERSION)
        BM25Index.load(staged, len(chunks), fingerprint, _LEXICON_VERSION)
        if args.verify:
            if sha(staged) != sha(args.output):
                parser.error('Stored BM25 index differs from the corpus and tokenizer.')
        else:
            staged.rename(args.output)
    print(f"{'Verified' if args.verify else 'Built'} {args.output.name}: {len(chunks)} chunks, {len(index.terms)} terms")


if __name__ == '__main__':
    main()
