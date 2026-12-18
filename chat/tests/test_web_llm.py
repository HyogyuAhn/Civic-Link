import io
import json
from urllib.error import HTTPError

import pytest

from civic_link import web_llm
from civic_link.agent.client import ModelError


TOKEN = 'fake_' + 'x' * 38
MESSAGES = [{'role': 'system', 'content': 'JSON으로 답변하세요.'}, {'role': 'user', 'content': '민원'}]
TEXT = '{"action":"respond"}'
SUCCESS = {'choices': [{'finish_reason': 'stop', 'message': {'content': TEXT}}],
           'usage': {'total_tokens': 50}}


@pytest.fixture(autouse=True)
def requests(monkeypatch):
    for name in ('CIVIC_CHAT_ENDPOINT', 'CIVIC_CHAT_MODEL',
                 'CIVIC_CONTEXT_LENGTH', 'CIVIC_MAX_TOKENS'):
        monkeypatch.delenv(name, raising=False)
    captured = []

    def send(request, timeout):
        assert 0 < timeout <= 120
        captured.append(request)
        reply = SUCCESS
        return io.BytesIO(json.dumps(reply).encode())

    monkeypatch.setattr(web_llm, '_open', send)
    return captured


def test_default_is_loopback_without_credentials(requests):
    client = web_llm.make_client()
    assert client.complete(MESSAGES) == TEXT
    assert client.last_usage == SUCCESS['usage']
    request, = requests
    assert request.full_url == 'http://127.0.0.1:1234/v1/chat/completions'
    assert not request.has_header('Authorization')
    body = json.loads(request.data)
    assert body['model'] == 'civic-chat' and body['messages'] == MESSAGES
    assert body['max_tokens'] == 1400 and not body['stream']
    assert not body['chat_template_kwargs']['enable_thinking']
    assert body['response_format']['type'] == 'json_schema'


def test_custom_local_model_and_schema(monkeypatch, requests):
    monkeypatch.setenv('CIVIC_CHAT_ENDPOINT', 'http://[::1]:5678/v1/chat/completions')
    monkeypatch.setenv('CIVIC_CHAT_MODEL', 'test-model')
    monkeypatch.setenv('CIVIC_CONTEXT_LENGTH', '8192')
    monkeypatch.setenv('CIVIC_MAX_TOKENS', '512')
    schema = {'type': 'object', 'required': ['action']}
    client = web_llm.make_client(schema=schema)
    client.complete(MESSAGES)
    assert client.context_length == 8192
    body = json.loads(requests[0].data)
    assert body['model'] == 'test-model' and body['max_tokens'] == 512
    assert body['response_format']['json_schema']['schema'] == schema


@pytest.mark.parametrize('setting,value', [
    ('CIVIC_CHAT_ENDPOINT', 'http://localhost:1234@external.org/v1/chat/completions'),
    ('CIVIC_CHAT_ENDPOINT', 'http://localhost:65536/v1/chat/completions'),
    ('CIVIC_CHAT_ENDPOINT', 'http://192.168.0.1:1234/v1/chat/completions'),
    ('CIVIC_MAX_TOKENS', 'bad'), ('CIVIC_CONTEXT_LENGTH', '100'),
])
def test_invalid_settings_do_not_send(monkeypatch, requests, setting, value):
    monkeypatch.setenv(setting, value)
    with pytest.raises(ModelError):
        web_llm.make_client()
    assert not requests


@pytest.mark.parametrize('reply', [
    HTTPError('https://example.org', 401, 'test-secret', {}, None), TimeoutError('test-secret'),
    {'choices': []}, {'choices': [{'finish_reason': 'length', 'message': {'content': '일부'}}]},
    {'choices': [{'finish_reason': 'stop', 'message': {'content': None}}]},
])
def test_safe_failures_clear_usage(monkeypatch, reply):
    client = web_llm.make_client()
    client.complete(MESSAGES)

    def fail(*args, **kwargs):
        if isinstance(reply, Exception):
            raise reply
        return io.BytesIO(json.dumps(reply).encode())

    monkeypatch.setattr(web_llm, '_open', fail)
    with pytest.raises(ModelError) as caught:
        client.complete(MESSAGES)
    assert client.last_usage is None and 'test-secret' not in str(caught.value)


def test_sensitive_input():
    assert TOKEN not in web_llm.mask_input(TOKEN)
    text = '민원 010-0000-1111 user@example.org 900101-1234567 API_KEY=example Bearer example sk-examplekey123'
    assert web_llm.mask_input(text).split(web_llm.MASK)[0] == '민원 '
    assert web_llm.mask_input(text).replace(web_llm.MASK, '').strip() == '민원'
    assert web_llm.mask_input('2020년 출생, 1000원인가요?') == '2020년 출생, 1000원인가요?'


def test_local_generation_preflight_checks_exact_identifier(monkeypatch, requests):
    def local_names(names):
        def query(request, timeout):
            assert request.full_url == 'http://127.0.0.1:1234/v1/models'
            assert request.data is None and not request.has_header('authorization')
            return io.BytesIO(json.dumps({'data': [{'id': value} for value in names]}).encode())
        monkeypatch.setattr(web_llm, '_open', query)
    local_names(['unrelated'])
    assert not web_llm.make_client().available()
    local_names(['civic-chat'])
    assert web_llm.make_client().available()
