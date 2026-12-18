from contextlib import closing
from pathlib import Path
import sqlite3

import pytest

from civic_link.web_omissions import omission_hint, omissions


GUIDE = 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD='
CHECK = '민원인이 제출하지 않아도 되는 서류 (담당공무원이 확인)'
REQUEST = '민원인이 제출하지 않아도 되는 서류(본인정보제공 요구)'


def guide(body, code='13100000056', title='지방세 납세증명서 발급'):
    return {'title': title, 'source': GUIDE + code, 'text': body}


def test_group_documents_by_name_not_by_applicant_or_source_chunk():
    first = guide(f'{CHECK}\n1. 본인이 신청하는 경우\n주민등록등(초)본\n'
                  f'2. 대리인이 신청하는 경우\n유형 [대리인]에 대한 서류가 등록되어 있지 않습니다.\n'
                  f'{REQUEST}\n가족관계증명서(상세)', title='지방세 납세증명서 발급 / 제출 서류')
    duplicate = {**first, 'source': first['source'].replace('www.', 'm.') + '&tp_seq=01'}
    second = guide(f'{CHECK}\n주민등록등(초)본', '13100000084', '지방세 세목별 과세증명서 발급')
    assert omissions([first, duplicate, second]) == [
        {'document': '주민등록등(초)본', 'services': [
            {'title': '지방세 납세증명서 발급', 'url': first['source'], 'condition': '본인 신청 · 담당 공무원 확인'},
            {'title': second['title'], 'url': second['source'], 'condition': '담당 공무원 확인'},
        ]},
        {'document': '가족관계증명서(상세)', 'services': [
            {'title': '지방세 납세증명서 발급', 'url': first['source'], 'condition': '본인정보 제공 요구'},
        ]},
    ]
    assert omission_hint(first) == '본인 신청 · 담당 공무원 확인 → 주민등록등(초)본 / 본인정보 제공 요구 → 가족관계증명서(상세)'


@pytest.mark.parametrize('url', [
    'https://www.gov.kr/guide', GUIDE + '13100000056&contact=test@example.org',
    GUIDE + '13100000056&CappBizCD=13100000084', GUIDE.replace('www.gov.kr', 'www.gov.kr.example') + '13100000056',
    GUIDE.replace('https:', 'http:') + '13100000056',
])
def test_no_unsupported_sources_or_identity_data(url):
    row = guide(f'{CHECK}\n주민등록등본')
    assert omissions([{**row, 'source': url}, {**row, 'title': '개인정보 010-0000-0000'}, {}]) == []


def test_exclude_required_documents_prose_unknown_conditions_and_trailing_text():
    row = guide(f'민원인이 제출해야하는 서류\n여권\n{CHECK}\n1. 본인이 신청하는 경우\n'
                '가족관계증명서(인정되지 않은 조건)\n주민등록등본\n2. 대리인이 신청하는 경우\n'
                '유형 [대리인]에 대한 민원인이 제출하지 않아도 되는 서류가 등록되어 있지 않습니다.\n'
                '홍길동의 확인서\n010-0000-0000\n참고\n본인이 신청하는 경우\n주민등록초본')
    assert omissions([row, guide('주민등록표 등·초본'), guide('민원인이 제출하지 않아도 되는 서류\n여권'),
                      guide(f'{CHECK}\n여권 - 영문 신청자에 한함')]) == []
    assert omission_hint(row) == ''


def test_retain_inline_conditions_and_role_without_guessing_from_other_roles():
    row = guide(f'{CHECK}\n본인이 신청하는 경우\n해외이주신고확인서(해외이주일 경우) 1부\n'
                '(영문증명을 신청하는 경우) 여권\n대리인이 신청하는 경우\n영문증명을 신청하는 경우 여권')
    assert omission_hint(row) == ('본인 신청 · 해외이주 시 1부 · 담당 공무원 확인 → 해외이주신고확인서 / '
                                  '본인·대리인 신청 · 영문증명 신청 시 · 담당 공무원 확인 → 여권')


def test_actual_guides_and_search_chunks_have_equivalent_conditions():
    path = Path(__file__).resolve().parents[1] / 'data/corpus/civic.sqlite'
    if not path.is_file():
        pytest.skip('restored local corpus not installed')
    with closing(sqlite3.connect(path.as_uri() + '?mode=ro', uri=True)) as db:
        db.row_factory = sqlite3.Row
        rows = db.execute("SELECT document_id, title, source_url AS source, body AS text FROM documents "
                          "WHERE source_type='service_guide' AND body LIKE '%민원인이 제출하지 않아도 되는%'")
        hints = {}
        for row in rows:
            chunks = db.execute('SELECT title, text FROM chunks WHERE document_id=? ORDER BY ordinal',
                                (row['document_id'],))
            evidence = [dict(chunk, source=row['source']) for chunk in chunks]
            assert omissions(evidence) == omissions([dict(row)])
            hints[row['title']] = omission_hint(dict(row))
    assert all(hints.values())
    assert hints['사업자등록증명 발급'] == '영문증명 신청 시 · 담당 공무원 확인 → 여권'
    assert '이해관계인의 초본 발급·열람 시' in hints['자동차 등록원부등본(초본) 발급(열람)']
    assert '본인·대리인 신청 · 본인정보 제공 요구 → 가족관계증명서(상세)' in hints['지방세 납세증명서 발급']
    assert '영문 표기 병적증명서 신청 시 · 담당 공무원 확인 → 여권정보' in hints['병적증명서 발급']
    assert '한부모가족증명서' in hints['주민등록표 등본(초본) 발급']
