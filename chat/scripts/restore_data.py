"""Restore or verify the pinned application corpus without contacting a service."""
import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import tempfile

from _bootstrap import ROOT


def sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def member(root, name):
    path = root / name
    if Path(name).is_absolute() or '..' in Path(name).parts or path.is_symlink():
        raise ValueError('unsafe shared path: ' + name)
    if not path.resolve().is_relative_to(root.resolve()):
        raise ValueError('shared path escapes root: ' + name)
    return path


def verify_corpus(path, expected):
    from civic_link.graph.build import corpus_identity
    with sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True) as db:
        if db.execute('pragma integrity_check').fetchone()[0] != 'ok':
            raise ValueError('corpus integrity failed')
        if corpus_identity(db) != expected['fingerprint']:
            raise ValueError('corpus contents differ')
        value = db.execute("select value from metadata where key='corpus_hash'").fetchone()
        if value is None or json.loads(value[0]) != expected['corpus_hash']:
            raise ValueError('corpus identity differs')


def restore_asset(root, item):
    source, target = member(root, item['archive']), member(root, item['target'])
    if sha(source) != item['archive_sha256']:
        raise ValueError('compressed input differs')
    if target.exists():
        if sha(target) != item['sha256']:
            raise ValueError('existing input differs; refusing overwrite')
        return False
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=target.parent, prefix='.restore-', delete=False) as dst:
            temporary = Path(dst.name)
            count = 0
            with gzip.open(source, 'rb') as src:
                while block := src.read(1024 * 1024):
                    count += len(block)
                    if count > item['bytes']:
                        raise ValueError('expanded input exceeds recorded size')
                    dst.write(block)
        if count != item['bytes'] or sha(temporary) != item['sha256']:
            raise ValueError('restored input differs')
        os.link(temporary, target)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)
    return True


def verify(root=ROOT, *, restore=False):
    root = Path(root)
    manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
    item, = manifest['assets']
    if (item['kind'] != 'corpus' or item['target'] != 'data/corpus/civic.sqlite'
            or item['archive'] != 'data/corpus/corpus.sqlite.gz'):
        raise ValueError('Unexpected corpus manifest')
    if restore:
        restore_asset(root, item)
    elif (sha(member(root, item['archive'])) != item['archive_sha256']
            or sha(member(root, item['target'])) != item['sha256']):
        raise ValueError('Corpus checksum mismatch')
    verify_corpus(member(root, item['target']), item)
    return {'status': 'passed', 'corpus': item['target']}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=('restore', 'verify'))
    print(json.dumps(verify(restore=parser.parse_args().command == 'restore')))
