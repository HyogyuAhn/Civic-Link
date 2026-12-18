"""Serve the original Civic Link chat and kiosk on one loopback API."""
import argparse
from pathlib import Path
import shutil
import socket
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
PROGRAM = ROOT.parent / 'chat'


def prepare_kiosk(dist):
    target = dist / 'kiosk-local'
    target.mkdir()
    for name in ('index.html', 'style.css', 'agent.js', 'app.js', 'welfare-graph.js',
                 'identity.css', 'mark.svg', 'ieumi.png', 'recipient.png', 'pretendard.woff2', 'OFL.txt'):
        shutil.copyfile(ROOT / 'web' / name, target / name)
    entry = target / 'index.html'
    html = entry.read_text(encoding='utf-8').replace("connect-src 'none'", "connect-src 'self'")
    html = html.replace('<span>민원 안내</span>', '<span><a href="/">민원 채팅 열기 ↗</a></span>')
    entry.write_text(html.replace('</html>', '<script src="agent.js"></script></html>'), encoding='utf-8')


def prepare_chat(dist):
    source = PROGRAM / 'web/dist'
    (dist / 'assets').mkdir(parents=True)
    for name in ('mark.svg', 'chat.css'):
        shutil.copyfile(ROOT / 'web' / name, dist / name)
    for name in ('ieumi.png', 'licenses.txt'):
        shutil.copyfile(source / name, dist / name)
    for pattern in ('index-*.js', 'index-*.css', 'Pretendard*.woff2', 'offices-*.json'):
        files = list((source / 'assets').glob(pattern))
        if not files:
            raise SystemExit(f'기존 채팅 빌드에 {pattern} 파일이 없습니다.')
        for path in files:
            shutil.copyfile(path, dist / 'assets' / path.name)
    html = (source / 'index.html').read_text(encoding='utf-8')
    html = html.replace('</head>', '''<link rel="stylesheet" href="/kiosk-local/identity.css">
    <link rel="stylesheet" href="/chat.css">
  </head>''')
    local_note = """
      <span class="mode-note">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 4c1 6 2 8 8 9-6 1-7 3-8 9-1-6-2-8-8-9 6-1 7-3 8-9ZM19 2v6m-3-3h6"/>
        </svg>
        <span>이 기기에서만 대화</span>
      </span>"""
    tools = f"""
    <nav class="chat-links" aria-label="화면 전환">
      {local_note}
      <a href="/kiosk-local/">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="2" width="14" height="18" rx="2"/>
          <path d="M8.5 6h7v6h-7zM10 16h4M4 22h16"/>
        </svg>
        키오스크 열기
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
      </a>
    </nav>
    <script src="/chat-links.js" defer></script>"""
    # The existing React build mounts the same composer dock on the welcome and chat screens.
    (dist / 'chat-links.js').write_text("""
    const links = document.querySelector('.chat-links')
    const root = document.getElementById('root')
    const observer = new MutationObserver(placeLinks)
    function placeLinks() {
      const dock = root.querySelector('main .dock')
      if (!dock) return
      observer.disconnect()
      dock.append(links)
    }
    observer.observe(root, {childList: true, subtree: true})
    placeLinks()
    """, encoding='utf-8')
    (dist / 'index.html').write_text(html.replace('</body>', tools + '</body>'), encoding='utf-8')
    prepare_kiosk(dist)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check-runtime', action='store_true', help='서버 시작 없이 검색 자료만 점검')
    args = parser.parse_args()
    sys.path.insert(0, str(PROGRAM / 'scripts'))
    from launch_web import HOST, check_runtime, configure_runtime, corpus_path
    import uvicorn
    from civic_link.web_retrieval import Retrieval
    from civic_link.webapp import create_app

    with TemporaryDirectory(prefix='civic-kiosk-') as work:
        temporary = Path(work)
        configure_runtime(PROGRAM, temporary)
        database = corpus_path(PROGRAM, temporary)
        graph = PROGRAM / 'data/graph'
        if args.check_runtime:
            check_runtime(database, graph)
            return
        Retrieval(database, graph).validate()
        dist = temporary / 'dist'
        prepare_chat(dist)
        app = create_app(dist, database, graph_dir=graph, state_dir=temporary, allow_location=False)
        port = 8126
        config = uvicorn.Config(app, host=HOST, port=port, proxy_headers=False, loop='asyncio',
                                http='h11', ws='none', access_log=False)
        with socket.socket() as sock:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                sock.bind((HOST, port))
            except OSError as error:
                parser.error(f'{HOST}:{port}에서 시작할 수 없습니다. {error}')
            print(f'민원 채팅  http://{HOST}:{port}/\n키오스크  http://{HOST}:{port}/kiosk-local/', flush=True)
            uvicorn.Server(config).run(sockets=[sock])


if __name__ == '__main__':
    main()
