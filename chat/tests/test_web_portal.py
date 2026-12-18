"""Compare the first model input with and without the direct portal lookup."""
import gzip
from unittest.mock import Mock

import pytest

from civic_link.common import ROOT
from civic_link.web_retrieval import Retrieval
from test_web_agent import CLARIFY, decision, respond, run


@pytest.fixture(scope='module')
def graph(tmp_path_factory):
    db = tmp_path_factory.mktemp('portal') / 'corpus.sqlite'
    db.write_bytes(gzip.decompress((ROOT / 'data/corpus/corpus.sqlite.gz').read_bytes()))
    return Retrieval(db, ROOT / 'data/graph').graph


@pytest.mark.parametrize('question,count', [
    ('주민등록등본을 집에서 발급받을 수 있나요?', 1),
    ('건축물대장 온라인과 방문 수수료 차이가 뭔가요?', 1),
    ('한부모가족증명서 발급 준비물이 뭔가요?', 1),
    ('지방세 납세증명서와 지방세 세목별 과세증명서를 같이 발급받을 때 등본이 필요한가요?', 2),
])
def test_same_guides_fields_links_and_actions_without_ranking(run, graph, monkeypatch, question, count):
    refs = tuple(str(i + 1) for i in range(count))
    fast, client = run.create(respond(refs=refs))
    fast.retrieval.graph = graph
    reply = fast.chat(question)
    run.search.assert_not_called()
    assert [s['tool'] for s in reply['steps']] == ['graph'] * count
    assert len(reply['sources']) == count
    assert 'rerank' not in run.steps and run.steps.count('graph') == count
    assert len(client.sent) == 1
    actual = client.prompt()
    assert len(actual['발급 안내']) == len(actual['자료']) == count
    assert [r['행동'] for r in actual.pop('조회 이력')] == ['graph'] * count

    monkeypatch.setattr(graph, 'portal_services', lambda _: [])
    original, script = run.create(respond(refs=refs))
    baseline = original.chat(question)
    run.search.assert_called_once()
    expected = script.prompt()
    expected.pop('조회 이력')
    assert actual == expected
    assert reply['sources'] == baseline['sources']


@pytest.mark.parametrize('question', [
    '주민등록등본 발급의 법적 근거는?',
    '대리인이 지방세 납세증명서를 신청하려면?',
    '납세증명서 발급 비용을 알려줘',
    '주민등록등본과 주민등록초본 발급은 어떻게 해요?',
    '건축물대장과 주민등록등본과 병적증명서를 함께 발급받으려면?',
])
def test_general_search_kept_for_laws_exceptions_and_ambiguous_records(run, graph, question):
    agent, _ = run.create(respond())
    agent.retrieval.graph = graph
    agent.chat(question)
    run.search.assert_called_once()


def test_graph_first_does_not_consume_the_followup_search(run, graph):
    q = '주민등록등본 발급'
    agent, script = run.create(decision('search', query=q), respond())
    agent.retrieval.graph = graph
    reply = agent.chat(q)
    assert [s['tool'] for s in reply['steps']] == ['graph', 'search']
    assert len(script.sent) == 2
    run.search.assert_called_once()


def test_single_supplement_has_no_pairwise_order_to_compute(run, graph):
    agent, script = run.create(respond())
    agent.retrieval.graph = graph
    agent.retrieval.score_passages = pytest.fail
    reply = agent.chat('대학교 졸업증명서는 어디서 발급하나요?')
    run.search.assert_not_called()
    assert len(script.prompt()['자료']) == 1
    assert '대학' in reply['sources'][0]['title']


@pytest.mark.parametrize('question,count', [
    ('대학 성적증명서는 어디서 발급하나요?', 1),
    ('혼인관계증명서는 인터넷 발급 되나요?', 1),
    ('가족관계증명서 온라인 발급 수수료가 궁금해요', 2),
    ('근로계약서 필수 기재 항목이 궁금해요', 1),
    ('민원에서 탄소중립을 실천하려면?', 2),
    ('확정일자 신청 비용은 얼마인가요?', 4),
    ('이사하고 전입신고랑 확정일자 같이 받을 수 있나요?', 5),
])
def test_only_rank_supplied_guides_preserving_first_prompt(run, graph, question, count):
    fast, client = run.create(respond())
    fast.retrieval.graph = graph
    score = fast.retrieval.score_passages = Mock(return_value=list(range(count)))
    reply = fast.chat(question)
    run.search.assert_not_called()
    assert run.steps.count('rerank') == int(count > 1)
    assert reply['steps'][0]['candidates'] == count
    if count > 1:
        assert len(score.call_args.args[1]) == count
    else:
        score.assert_not_called()

    original, script = run.create(respond())
    original.tools['search']._focused = lambda *_: False
    baseline = original.chat(question)
    run.search.assert_called_once()
    assert client.prompt() == script.prompt()
    assert reply['sources'] == baseline['sources']


@pytest.mark.parametrize('question', [
    '가족관계증명서 인터넷 발급이 불가능한 예외는?',
    '확정일자 신청 비용에 관한 법적 근거가 궁금해요',
    '대학 졸업증명서를 대리인이 받으려면?',
    '기본증명서와 주민등록등본 발급 방법은?',
    '근로계약서 필수 기재 항목과 혼인관계증명서 발급 방법은?',
])
def test_supplement_does_not_skip_general_search_for_other_conditions(run, graph, question):
    agent, _ = run.create(respond())
    agent.retrieval.graph = graph
    agent.retrieval.score_passages = lambda q, rows: [1.] * len(rows)
    agent.chat(question)
    run.search.assert_called_once()


def test_model_can_still_request_another_search_after_focused_lookup(run, graph):
    agent, client = run.create(decision('search', query='졸업증명서 발급 관련 근거'), respond())
    agent.retrieval.graph = graph
    agent.chat('대학교 졸업증명서 발급 방법은?')
    assert len(client.sent) == 2
    run.search.assert_called_once()
    assert run.search.call_args.args[0]['query'] == '졸업증명서 발급 관련 근거'


def test_resume_after_direct_guide_still_searches_with_clarification(run, graph):
    agent, _ = run.create(decision('ask_user', question=CLARIFY))
    agent.retrieval.graph = graph
    first = agent.chat('주민등록등본 발급')
    run.search.assert_not_called()
    second, _ = run.create(respond())
    reply = second.chat('본인이에요', first['sessionId'])
    assert reply['status'] == 'responded'
    run.search.assert_called_once()
    assert '본인이에요' in run.search.call_args.args[0]['query']
