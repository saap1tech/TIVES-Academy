#!/bin/zsh
cd -- "${0:A:h}"
if curl -fsS --max-time 2 http://127.0.0.1:8784/api/status | grep -q '"product": "Fahim"'; then
  open http://127.0.0.1:8784/
else
  exec python3 serve.py --open
fi
