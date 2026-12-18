"""Build the instructions for each local conversation mode."""
from functools import lru_cache
import json
from pathlib import Path


@lru_cache(maxsize=3)
def system_prompt(mode: str) -> str:
    if mode not in ('civic', 'dialogue', 'route'):
        raise ValueError('unknown conversation mode')
    source = json.loads(Path(__file__).with_name('prompts.json').read_text(encoding='utf-8'))
    return '\n'.join([*source['common'], *source[mode]])


def messages(mode: str, data: dict) -> list[dict]:
    return [{'role': 'system', 'content': system_prompt(mode)},
            {'role': 'user', 'content': json.dumps(data, ensure_ascii=False, separators=(',', ':'))}]
