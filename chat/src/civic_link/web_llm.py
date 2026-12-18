"""Chat client for loopback model servers."""
from __future__ import annotations

from dataclasses import dataclass
from http.client import HTTPException
import json
import os
import re
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from .agent.clarify import MASK, mask_personal
from .agent.client import ModelError

_LOCAL_URL = 'http://127.0.0.1:1234/v1/chat/completions'
_CONFIG_ERROR = '상담 연결 설정을 확인해 주세요.'
_RESPONSE_ERROR = '답변을 받지 못했습니다. 잠시 후 다시 시도해 주세요.'
_MAX_BYTES = 1024 * 1024
_SENSITIVE = re.compile(
    r'(?<![\w.+-])[\w.+-]+@[\w.-]+\.\w+|(?<!\d)(?:\d[- ]?){9,18}\d(?!\d)'
    r'|[A-Za-z0-9_-]{43,}|(?:sk-|AIza|ghp_|github_pat_)[A-Za-z0-9_-]{8,}'
    r'|(?:Bearer\s+|(?:api[_ -]?key|password|비밀번호|인증번호|token)\s*[:=]\s*)[^\s,;]+',
    re.IGNORECASE,
)


class ModelConfigError(ModelError):
    """Operator configuration needs attention."""


class ModelFormatError(ModelError):
    """The reply was structurally invalid. Only the bounded civic loop may retry it."""


class ModelConnectionError(ModelError):
    """No usable response arrived over the network."""


class ModelBusyError(ModelError):
    """The generation service has limited concurrent use."""


def mask_input(text: str) -> str:
    """Best effort for structured identifiers. Apply to user input, not evidence IDs."""
    return _SENSITIVE.sub(MASK, mask_personal(text)[0])


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


_open = build_opener(ProxyHandler({}), _NoRedirect()).open


@dataclass
class _ChatClient:
    endpoint: str
    model: str = 'civic-chat'
    max_tokens: int = 1400
    context_length: int = 16384
    schema: dict | None = None
    last_usage: dict | None = None
    last_error: ModelError | None = None

    def available(self) -> bool:
        """Never send a draft to an unrelated service that happens to use the dev port."""
        try:
            endpoint = self.endpoint.removesuffix('/chat/completions') + '/models'
            with _open(Request(endpoint), timeout=1.2) as response:
                rows = json.loads(response.read(256 * 1024))['data']
            return any(row.get('id') == self.model for row in rows)
        except (OSError, HTTPException, ValueError, TypeError, KeyError, AttributeError, RecursionError):
            return False

    def complete(self, messages: list[dict]) -> str:
        self.last_usage = self.last_error = None
        try:
            return self._send(messages)
        except ModelError as exc:
            self.last_error = type(exc)(str(exc))
            raise

    def _send(self, messages: list[dict]) -> str:
        payload = {
            'model': self.model, 'messages': messages, 'stream': False, 'temperature': 0,
            'max_tokens': self.max_tokens, 'chat_template_kwargs': {'enable_thinking': False},
            'response_format': {'type': 'json_schema', 'json_schema': {
                'name': 'decision', 'schema': self.schema or {'type': 'object', 'additionalProperties': True},
            }},
        }
        try:
            data = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode()
            request = Request(self.endpoint, data, headers={'Content-Type': 'application/json'})
            with _open(request, timeout=90) as response:
                raw = response.read(_MAX_BYTES + 1)
                if len(raw) > _MAX_BYTES:
                    raise ModelError(_RESPONSE_ERROR)
                result = json.loads(raw)
            choice = result['choices'][0]
            if choice['finish_reason'] != 'stop':
                raise ModelError(_RESPONSE_ERROR)
            text = choice['message']['content']
            if not isinstance(text, str) or not text.strip():
                raise ModelFormatError(_RESPONSE_ERROR)
        except HTTPError as exc:
            exc.close()
            if exc.code == 429:
                raise ModelBusyError(_RESPONSE_ERROR) from None
            raise ModelError(_RESPONSE_ERROR) from None
        except (OSError, HTTPException):
            raise ModelConnectionError(_RESPONSE_ERROR) from None
        except (ValueError, TypeError, KeyError, IndexError, RecursionError):
            raise ModelFormatError(_RESPONSE_ERROR) from None
        if isinstance(result.get('usage'), dict):
            self.last_usage = result['usage']
        return text.strip()


def make_client(schema: dict | None = None) -> _ChatClient:
    endpoint = os.getenv('CIVIC_CHAT_ENDPOINT', _LOCAL_URL)
    local = re.fullmatch(r'http://(?:127\.0\.0\.1|localhost|\[::1\]):([1-9][0-9]{0,4})/v1/chat/completions',
                         endpoint)
    if not local or int(local[1]) > 65535:
        raise ModelConfigError(_CONFIG_ERROR)
    model = os.getenv('CIVIC_CHAT_MODEL', 'civic-chat').strip()
    try:
        max_tokens = int(os.getenv('CIVIC_MAX_TOKENS', '1400'))
        context = int(os.getenv('CIVIC_CONTEXT_LENGTH', '16384'))
    except ValueError:
        raise ModelConfigError(_CONFIG_ERROR) from None
    if not model or not 0 < max_tokens < context:
        raise ModelConfigError(_CONFIG_ERROR)
    return _ChatClient(endpoint, model, max_tokens, context, schema)
