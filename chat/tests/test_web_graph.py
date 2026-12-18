import pytest
from pathlib import Path
from urllib.parse import urlsplit

from civic_link.web_graph import PASSPORT_GUIDES, PASSPORT_HOSTS, passport_guides, related_laws, law_index
from civic_link.graph.build import load_graph


GRAPH = Path(__file__).resolve().parents[1] / 'data/graph'
GUIDE = 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD='
RESIDENT = {'url': GUIDE + '13100000015&HighCtgCD=A01010001&Mcode=1020&tp_seq=01'}


@pytest.fixture(scope='module')
def citations():
    return law_index(*load_graph(GRAPH / 'graph.json'))


def test_direct_grounding_and_unique_statutes(citations):
    links = related_laws([RESIDENT, RESIDENT], citations)
    assert len(links) == len({item['url'] for item in links}) == 3
    assert links[0]['title'].startswith('주민등록법 제29조(')
    assert links[1]['title'].startswith('주민등록법 시행령 제47조(')
    assert all(item['url'].startswith('https://www.law.go.kr/LSW/') for item in links)
    mobile = {'url': GUIDE.replace('www.', 'm.') + '13100000015'}
    assert links == related_laws([mobile], citations)
    assert related_laws([RESIDENT, links[0]], citations) == links[1:]


def test_issuance_articles_take_precedence_over_incidental_citations(citations):
    result = related_laws([{'url': GUIDE + '13100000056'}], citations)
    assert result[0]['title'].startswith('지방세징수법 제5조(')
    assert all('납세증명서' in item['title'] for item in result)


def test_no_inferred_laws_from_other_sources(citations):
    assert related_laws([], citations) == []
    for url in ('https://www.seongnam.go.kr/cn020403', GUIDE + '0',
                GUIDE.replace('www.gov.kr', 'example.org') + '13100000015',
                GUIDE + '13100000015&CappBizCD=13100000056'):
        assert related_laws([{'url': url}], citations) == []


def test_mismatched_data_never_produces_links():
    graph, evidence = load_graph(GRAPH / 'graph.json')
    assert law_index(graph, {**evidence, 'corpus_fingerprint': 'mismatch'}) == {}
    assert related_laws([RESIDENT], {}) == []


@pytest.mark.parametrize(('question', 'topics'), [
    ('여권 첫 발급 준비물', ['first']),
    ('성인 여권을 처음 만들려는데 어떻게 해?', ['first', 'locator', 'mail']),
    ('여권을 처음 만드는데 온라인도 돼요?', ['first']),
    ('여권 갱신하고 싶어요', ['renew', 'online']),
    ('여권 처음 재발급해요', ['renew', 'online']),
    ('여권이 만료됐어요. 정부24에서 신청할 수 있어요?', ['online', 'pickup']),
    ('여권 발급 비용이 얼마야?', ['fees']),
    ('여권 만드는데 얼마나 드나요?', ['fees']),
    ('6살 아이 여권 갱신 수수료', ['fees']),
    ('여권 재발급 준비물과 비용', ['fees', 'renew']),
    ('여권 최초 발급 전체 과정', ['fees', 'first', 'locator', 'mail']),
    ('어린이 7세 여권 재발급', ['minor', 'renew', 'online']),
    ('미성년 자녀 여권 온라인 재발급', ['online', 'pickup']),
    ('엄마가 미성년 자녀 여권 대리 신청', ['minor']),
    ('성인 여권을 가족이 대신 신청해도 될까요?', ['proxy']),
    ('여권을 잃어버렸어요', ['lost', 'replace']),
    ('여권 분실신고 취소할 수 있어?', ['lost']),
    ('온라인으로 분실 여권 재발급', ['lost', 'replace', 'online', 'pickup']),
    ('해외여행 중 여권 분실', ['abroad', 'lost', 'replace']),
    ('여권이 찢어졌어요', ['replace']),
    ('여권 사진 규격', ['photo']),
    ('여권 사진 크기가 얼마야?', ['photo']),
    ('온라인 여권 사진 파일은 몇 KB?', ['upload', 'photo']),
    ('여권 발급 얼마나 걸려요?', ['delivery']),
    ('성남에서 여권을 신청하려면?', ['office']),
    ('여권 야간 접수처는 어디인가요?', ['locator']),
    ('온라인 여권 재발급도 우편 배송 가능?', ['mail', 'pickup']),
    ('여권 우편 수령 비용', ['mail']),
])
def test_passport_queries_only_offer_relevant_sources(question, topics):
    ids = passport_guides(question)
    assert ids == ['passport-' + topic for topic in topics]
    assert len(ids) == len(set(ids)) <= 4
    assert set(ids) <= {key for key, *_ in PASSPORT_GUIDES}


@pytest.mark.parametrize('question', [
    '등본 뗄 때 신분증으로 여권 가능?', '주민등록등본 받을 때 여권도 되나요?',
    '여권으로 신분 확인이 되나요?', '여권정보증명서 발급 수수료', '여권발급기록증명서를 무인발급기에서 떼나요?',
    '여권 신장 운동', '주민등록증을 분실했어요', '인터넷 재발급',
])
def test_passport_as_id_or_other_service_does_not_override_search(question):
    assert passport_guides(question) == []


def test_passport_sources_are_official_and_not_graph_citations(citations):
    rows = {key: (title, body, url) for key, title, body, url in PASSPORT_GUIDES}
    assert len(rows) == len(PASSPORT_GUIDES)
    for title, body, url in rows.values():
        assert title and body
        assert urlsplit(url).scheme == 'https' and urlsplit(url).netloc in PASSPORT_HOSTS
        assert not related_laws([{'url': url}], citations)
    assert rows['passport-online'][2] == 'https://www.gov.kr/portal/service/serviceInfo/126200000030'
    assert rows['passport-lost'][2] == 'https://www.gov.kr/portal/service/serviceInfo/126200000028'
    assert all(term in rows['passport-online'][1] for term in ('법정대리인', '수령 시 한 번 방문', '분실신고'))
    assert all(term in rows['passport-fees'][1] for term in ('26면 49,000원', '58면 52,000원', '8세 미만'))
    assert rows['passport-mail'][2].endswith('menuPos=45')
    assert all(term in rows['passport-mail'][1] for term in ('온라인 재발급', '5,500원', '카드', '신분증'))
    assert rows['passport-locator'][2].endswith('menuPos=28')
    assert rows['passport-proxy'][2].endswith('menuPos=2')
