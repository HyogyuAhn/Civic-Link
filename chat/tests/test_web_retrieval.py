"""Web tooling contracts without network calls, GPU use, or model downloads."""
import gzip
import json
import math
from pathlib import Path
import sqlite3
import sys
from types import SimpleNamespace

import pytest

pytest.importorskip('numpy')
pytest.importorskip('networkx')
pytest.importorskip('kiwipiepy')
import numpy as np

from civic_link import tokenization
from civic_link.agent.bm25 import BM25Index
from civic_link.agent.graph import GraphTool
from civic_link.agent.index import build_dense_index, corpus_fingerprint, load_corpus
from civic_link.agent.search import HybridSearchTool, SearchConfig
from civic_link.common import ROOT
from civic_link.web_retrieval import Retrieval, _device, _lexicon_tokenizer, _LEXICON_VERSION


@pytest.fixture
def runtime(monkeypatch, tmp_path):
    db = tmp_path / 'test.sqlite'
    with sqlite3.connect(db) as conn:
        conn.executescript("""
            CREATE TABLE documents(document_id TEXT PRIMARY KEY, source_url TEXT);
            CREATE TABLE chunks(chunk_id TEXT, document_id TEXT, title TEXT, text TEXT);
            INSERT INTO documents VALUES ('d','https://example.org');
            INSERT INTO chunks VALUES ('c1','d','등본','온라인 발급 비용');
            INSERT INTO chunks VALUES ('c2','d','초본','주민센터 방문 준비물');
        """)
    for filename in ('graph.json', 'graph.evidence.json', 'model.safetensors', 'config.json',
                     'tokenizer.json', 'model_quantized.onnx', 'model_quantized.data'):
        (tmp_path / filename).write_bytes(b'asset')
    for name, value in {
        'CIVIC_INDEX_PATH': tmp_path / 'index.npz',
        'CIVIC_EMBED_PATH': tmp_path,
        'CIVIC_RERANKER': 'compact',
        'CIVIC_TOKENIZER': 'kiwi',
        'CIVIC_CACHE_DIR': tmp_path / 'cache',
        'BGE_MODEL_PATH': tmp_path, 'BGE_DEVICE': 'cpu',
    }.items():
        monkeypatch.setenv(name, str(value))
    monkeypatch.delenv('CIVIC_CANDIDATE_K', raising=False)
    monkeypatch.delenv('CIVIC_RESULT_K', raising=False)

    class Encoder:
        model = 'test'
        fingerprint = 'sha-test'

        def __init__(self, model_path):
            assert model_path == tmp_path
            self.queries = []

        def embed(self, texts, *, query=False):
            if query:
                self.queries.extend(texts)
            return [[1., 0.] for _ in texts]

    monkeypatch.setitem(sys.modules, 'civic_link.web_embed', SimpleNamespace(LocalEmbedder=Encoder))
    def compact(model_path):
        assert model_path == tmp_path
        return SimpleNamespace(score=lambda query, texts: [float('등본' in text) for text in texts])

    monkeypatch.setitem(sys.modules, 'civic_link.web_reranker', SimpleNamespace(CompactReranker=compact))
    retrieval = Retrieval(db, tmp_path)
    build_dense_index(db, retrieval.index_path, Encoder(retrieval.embed_path))
    return retrieval


def test_asset_validation_is_lazy(runtime):
    runtime.validate()
    assert runtime._search is runtime._graph is None
    assert (runtime.config.candidate_k, runtime.config.result_k) == (12, 8)
    runtime.index_path.write_bytes(b'invalid')
    with pytest.raises(ValueError):
        runtime.validate()
    (runtime.embed_path / 'model_quantized.onnx').unlink()
    with pytest.raises(FileNotFoundError, match='model_quantized.onnx'):
        runtime.validate()


def test_only_passage_frequencies_are_cached(runtime, monkeypatch, tmp_path):
    calls = []
    monkeypatch.setattr(tokenization, 'tokenize', lambda text: calls.append(text) or text.split())
    args = {'query': 'private question'}
    first = runtime.search(args)
    assert isinstance(runtime._search, HybridSearchTool)
    assert first['status'] == 'ok' and first['evidence'][0]['id'] == 'c1'
    assert runtime.search(args) == first
    assert runtime._search.embedder.queries == [args['query']] * 2
    assert calls[-2:] == [args['query']] * 2
    cache = tmp_path / 'cache/index.bm25.json'
    assert 'private' not in cache.read_text(encoding='utf-8')
    assert len(json.loads(cache.read_text(encoding='utf-8'))) == 2
    cache.replace(tmp_path / 'index.bm25.json')
    calls.clear()
    assert Retrieval(runtime.db_path, tmp_path).search(args) == first
    assert calls == [args['query']]
    assert not cache.exists()  # Read-only, precomputed package counts suffice.
    (tmp_path / 'index.bm25.json').write_bytes(b'invalid')
    calls.clear()
    assert Retrieval(runtime.db_path, tmp_path).search(args) == first
    assert len(calls) == 3 and cache.is_file()


def test_lexicon_uses_longest_known_morph_and_keeps_exact_terms():
    tokenize = _lexicon_tokenizer({'m:등록', 'm:등록증', 'm:발급', 'm:재발급', 'm:주민'})
    tokens = tokenize('주민등록증은 재발급하나요? ABC 제 10 조의 2')
    assert {'m:주민', 'm:등록증', 'm:재발급', 's:주민등록증은', 'l:제10조의2', 's:abc'} <= set(tokens)
    assert 'm:등록' not in tokens and 'm:발급' not in tokens


def test_lexicon_search_needs_only_bundled_counts(runtime, monkeypatch, tmp_path):
    monkeypatch.setattr(tokenization, 'tokenize', lambda s: ['s:' + term for term in s.split()])
    first = runtime.search({'query': '등본'})
    assert first['status'] == 'ok'
    cache = tmp_path / 'index.bm25.json'
    (tmp_path / 'cache/index.bm25.json').replace(cache)
    monkeypatch.delenv('CIVIC_TOKENIZER')
    monkeypatch.setitem(sys.modules, 'kiwipiepy', None)
    monkeypatch.setitem(sys.modules, 'civic_link.tokenization', None)
    portable = Retrieval(runtime.db_path, tmp_path)
    portable.validate()
    assert portable.search({'query': '등본'}) == first
    cache.write_text('{}')
    result = Retrieval(runtime.db_path, tmp_path).search({'query': '등본'})
    assert result['status'] == 'error' and 'BM25' in result['error']['message']
    cache.unlink()
    with pytest.raises(FileNotFoundError, match='index.bm25.npz'):
        portable.validate()


def test_compact_bm25_preserves_scalar_scores_and_loads_without_pickle(tmp_path):
    rows = [{'A': 3, 'B': 4}, {'C': 3}, {'A': 1, 'B': 1}, {}]
    index = BM25Index.build(len(rows), rows)
    target = tmp_path / 'terms.npz'
    index.save(target, 'corpus', 'tokenizer')
    packed = BM25Index.load(target, len(rows), 'corpus', 'tokenizer')
    config = SearchConfig()
    expected = np.zeros(len(rows))
    lengths = [sum(row.values()) for row in rows]
    for term in ('A', 'B'):
        count = sum(term in row for row in rows)
        idf = math.log(1 + (len(rows) - count + .5) / (count + .5))
        for pos, row in enumerate(rows):
            freq = row.get(term, 0)
            norm = 1 - config.bm25_b + config.bm25_b * lengths[pos] / np.mean(lengths)
            expected[pos] += idf * freq * (config.bm25_k1 + 1) / (freq + config.bm25_k1 * norm)
    np.testing.assert_array_equal(packed.score(['B', 'A', 'A', 'unknown'], config), expected)
    with pytest.raises(ValueError, match='mismatch'):
        BM25Index.load(target, len(rows), 'different', 'tokenizer')
    with pytest.raises(ValueError, match='mismatch'):
        BM25Index.load(target, len(rows), 'corpus', 'different')


@pytest.mark.parametrize('positions', [[1, 1], [2, 1], [-1, 2], [0, 3]])
def test_compact_bm25_rejects_invalid_positions(positions):
    with pytest.raises(ValueError, match='BM25'):
        BM25Index(3, ['token'], np.array([0, 2], dtype='<i4'),
                  np.array(positions, dtype='<i4'), np.array([1, 1], dtype='<i4'))


def test_packed_lexicon_needs_neither_source_counts_nor_kiwi(runtime, monkeypatch, tmp_path):
    monkeypatch.setattr(tokenization, 'tokenize', lambda s: ['s:' + term for term in s.split()])
    expected = runtime.search({'query': '등본'})
    path = tmp_path / 'index.bm25.npz'
    runtime._search._bm25_index.save(path, corpus_fingerprint(load_corpus(runtime.db_path)), _LEXICON_VERSION)
    monkeypatch.delenv('CIVIC_TOKENIZER')
    monkeypatch.setitem(sys.modules, 'kiwipiepy', None)
    monkeypatch.setitem(sys.modules, 'civic_link.tokenization', None)
    portable = Retrieval(runtime.db_path, tmp_path)
    portable.validate()
    assert not (tmp_path / 'index.bm25.json').exists()
    assert portable.search({'query': '등본'}) == expected
    path.write_bytes(b'truncated')
    broken = Retrieval(runtime.db_path, tmp_path).search({'query': '등본'})
    assert broken['status'] == 'error' and 'BM25' in broken['error']['message']


def test_verified_graph_limits_large_catalogs_and_preserves_paging(tmp_path):
    db = tmp_path / 'civic.sqlite'
    db.write_bytes(gzip.decompress((ROOT / 'data/corpus/corpus.sqlite.gz').read_bytes()))
    runtime = Retrieval(db, ROOT / 'data/graph')
    graph = runtime.graph
    assert graph is runtime.graph and isinstance(graph, GraphTool)
    document = next(did for did, doc in graph.documents.items() if doc['title'] == '민법')
    catalog = graph.run({'mode': 'direct', 'target_type': 'document', 'target_id': document})
    assert catalog['metadata']['article_catalog_total'] > len(catalog['article_catalog']) == 12
    assert len(graph.observe('', [], [], [], catalog)) <= 18
    args = {'mode': 'traverse', 'target_type': 'node', 'target_id': 'SJ-SVC-001', 'relation': 'GROUNDED_BY'}
    result = graph.run(args)
    assert result['status'] == 'ok' and result['next_cursor']
    assert sum(len(row['text']) for row in result['evidence']) <= 5000
    page = graph.run({**args, 'cursor': result['next_cursor']})
    assert page['status'] == 'ok' and page['metadata']['offset'] > 0


def test_device_selection(monkeypatch):
    monkeypatch.setenv('BGE_DEVICE', 'auto')
    monkeypatch.setattr('platform.system', lambda: 'Darwin')
    monkeypatch.setattr('platform.machine', lambda: 'arm64')
    mps = SimpleNamespace(is_available=lambda: True)
    monkeypatch.setitem(sys.modules, 'torch', SimpleNamespace(backends=SimpleNamespace(mps=mps)))
    assert _device() == 'mps'
    mps.is_available = lambda: False
    assert _device() == 'cpu'
    monkeypatch.setenv('BGE_DEVICE', 'mps')
    with pytest.raises(ValueError, match='MPS'):
        _device()
    monkeypatch.setenv('BGE_DEVICE', 'auto')
    monkeypatch.setattr('platform.system', lambda: 'Windows')
    assert _device() == 'cpu'


def test_second_followup_keeps_service_only_when_supported_by_fresh_search(tmp_path):
    db = tmp_path / 'civic.sqlite'
    db.write_bytes(gzip.decompress((ROOT / 'data/corpus/corpus.sqlite.gz').read_bytes()))
    graph = Retrieval(db, ROOT / 'data/graph').graph
    original = '주민등록등본을 집에서 발급받을 수 있나요?'
    prior = ['대리인이 신청할 수 있어요?', original]
    question = '그럼 준비물은요?'
    context = graph.followup_context(question, prior)
    first = graph.matched_service(original, '', [])
    assert first['label'] in context and prior[0] in context
    assert graph.matched_service(question, context, []) is None
    assert graph.matched_service(question, context, [first]) == first
    assert graph.followup_context('가족관계증명서는요?', prior) == ''
    assert graph.followup_context('주민등록등본이랑 건축물대장을 함께 뗄 수 있나요?', prior) == ''
    assert graph.followup_context(question, ['건축물대장은요?', original]) == '건축물대장은요?'
    assert graph.followup_context(question, ['대리인이요?', '건축물대장과 주민등록등본']) == '대리인이요?'


def test_university_records_do_not_select_school_certificates(tmp_path):
    db = tmp_path / 'civic.sqlite'
    db.write_bytes(gzip.decompress((ROOT / 'data/corpus/corpus.sqlite.gz').read_bytes()))
    graph = Retrieval(db, ROOT / 'data/graph').graph
    original = '고등학교 졸업증명서는 어디서 발급받아요?'
    school = graph.matched_service(original, '', [])
    assert school['label'] == '초·중·고 졸업증명'
    for question in ('대학교 졸업증명서는 어디서 발급받아요?', '대학 졸업 예정 증명서',
                     '대학원 성적 증명서는요?', '대학(교) 졸업증명서'):
        assert graph.followup_context(question, [original]) == ''
        assert graph.matched_service(question, original, [school]) is None
        assert not [n for n in graph.observe(question, [], [school], []) if n['type'] == 'Service']
        assert graph.followup_context('비용은요?', [question, original]) == question
        assert graph.matched_service('비용은요?', question, [school]) is None

    assert graph.matched_service('대학에 제출할 고등학교 성적증명서', '', [])['label'] == '중·고 성적증명'
    assert graph.matched_service('대학원에 제출할 주민등록등본', '', [])['label'] == '주민등록표 등본'
    assert graph.matched_service('대학교 졸업할 때 필요한 주민등록등본', '', [])['label'] == '주민등록표 등본'
    assert graph.matched_service('졸업증명서', '', []) == school
    assert graph.matched_service('수수료는요?', original, [school]) == school


def test_guide_reranker_is_lazy_reused_and_released(runtime, monkeypatch):
    monkeypatch.setattr(tokenization, 'tokenize', lambda text: text.split())
    assert runtime.score_passages('등본', ['초본', '등본']) == [0., 1.]
    assert runtime._search is runtime._graph is None
    ranker = runtime._reranker
    assert runtime.search({'query': '등본'})['status'] == 'ok'
    assert runtime._search.reranker is ranker
    runtime.unload()
    assert runtime._reranker is None
    assert runtime.score_passages('등본', ['등본']) == [1.]
    assert runtime._reranker is not ranker
    runtime.unload()
    assert runtime._reranker is None


def test_explicit_unload_and_next_query(runtime, monkeypatch):
    monkeypatch.setattr(tokenization, 'tokenize', lambda text: text.split())
    args = {'query': '등본 발급'}
    first = runtime.search(args)
    assert first['status'] == 'ok'
    runtime._graph = object()
    runtime.unload()
    runtime.unload()
    assert runtime._search is None and runtime._graph is None
    assert runtime.search(args)['evidence'] == first['evidence']


def test_graph_uses_only_verified_rows_with_unique_explicit_aliases(tmp_path):
    db = tmp_path / 'civic.sqlite'
    db.write_bytes(gzip.decompress((ROOT / 'data/corpus/corpus.sqlite.gz').read_bytes()))
    graph = Retrieval(db, ROOT / 'data/graph').graph
    assert graph.explicit_nodes('주 민 등 록 등 본 발급') == graph.explicit_nodes('주민등록등본 발급')
    assert 'SJ-SVC-001' in graph.explicit_nodes('주민등록등본 발급')
    assert not graph.explicit_nodes('제29조')
    with sqlite3.connect(db) as connection:
        connection.execute("UPDATE services SET name = '다른 서비스' WHERE service_id = 'SJ-SVC-001'")
    with pytest.raises(ValueError, match='stale'):
        Retrieval(db, ROOT / 'data/graph').graph
