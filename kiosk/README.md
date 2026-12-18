# Civic-Link 키오스크

[web/index.html](web/index.html)을 브라우저로 열면 설치 없이 예시 답변으로 발급 절차를 체험할 수 있습니다. 실제 행정망과 연결되지 않습니다.

## 채팅과 함께 실행하기

[채팅 실행 준비](../chat/README.md)를 마치고 로컬 모델 서버를 켠 뒤 `kiosk/`에서 다음 명령을 실행하세요. 채팅 서버와 검색 자료는 `../chat/`에서 함께 사용합니다.

```sh
../chat/.venv-web/bin/python -B scripts/run_local.py --check-runtime
../chat/.venv-web/bin/python -B scripts/run_local.py
```

브라우저에서 [채팅](http://127.0.0.1:8126/) 또는 [키오스크](http://127.0.0.1:8126/kiosk-local/)를 여세요. 통합 실행에서는 외부 도로 거리 조회를 차단합니다. 종료하려면 터미널에서 Ctrl+C를 누르세요.
