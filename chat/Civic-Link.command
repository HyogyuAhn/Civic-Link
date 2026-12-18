#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ ! -x .venv-web/bin/python ]; then
    echo "Set up .venv-web with requirements.txt first." >&2
    exit 1
fi
exec .venv-web/bin/python scripts/launch_web.py "$@"
