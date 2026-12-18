# Civic-Link 채팅

React와 FastAPI로 만든 민원 안내 챗봇입니다. BM25와 E5로 문서를 찾고 BGE로 후보를 재정렬한 뒤 그래프에서 구비서류와 법령 근거를 확인합니다.

## 실행 준비

Python 3.12와 Node.js 24를 사용합니다. 다음은 macOS에서 `chat/` 폴더를 기준으로 실행하는 명령입니다. 첫 준비에는 모델 다운로드와 색인 생성이 필요합니다.

```sh
python3.12 -m venv .venv-web
.venv-web/bin/python -m pip install -r requirements-dev.txt
.venv-web/bin/python scripts/prepare_web_bm25.py --restore-corpus
python3.12 -m venv .venv-quant
.venv-quant/bin/python -m pip install numpy==1.26.4 networkx==3.4.2 onnxruntime==1.23.2 tokenizers==0.22.1 onnx==1.19.1 ml_dtypes==0.5.4
.venv-quant/bin/python scripts/prepare_web_reranker.py --download
.venv-quant/bin/python scripts/build_web_index.py --download
npm --prefix web ci
npm --prefix web run build
.venv-web/bin/python scripts/launch_web.py --check-runtime
```

## 대화 시작

LM Studio에서 JSON Schema를 지원하는 모델을 `civic-chat`이라는 이름으로 불러오고 로컬 서버를 1234번 포트에서 실행하세요. 그다음 `./Civic-Link.command`를 실행하면 채팅이 열립니다. 다른 로컬 서버를 사용하려면 `CIVIC_CHAT_ENDPOINT`와 `CIVIC_CHAT_MODEL`을 지정하세요. 기본 주소는 `http://127.0.0.1:1234/v1/chat/completions`입니다.

질문과 검색 결과는 로컬 모델에서 처리합니다. 채팅 단독 실행 시 도로 거리 조회에 동의하면 경로 서비스에 위치 좌표가 전송됩니다. 실제 개인정보는 입력하지 마세요.

테스트는 `.venv-web/bin/python -m pytest -q`와 `node --test web/tests/*.test.mjs`로 실행합니다.
