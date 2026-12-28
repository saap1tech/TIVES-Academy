#!/usr/bin/env bash
set -euo pipefail

docker info >/dev/null
compose_version=$(docker compose version --short | sed -E 's/^v//;s/[-+].*$//')
if [[ $(printf '2.35.0\n%s\n' "$compose_version" | sort -V | head -n1) != 2.35.0 ]]; then
  echo 'Dify 1.20.0 requires Docker Compose 2.35.0 or newer.' >&2
  exit 1
fi

checkout="$HOME/dify-tives"
if [[ ! -d "$checkout/.git" ]]; then
  git clone --depth 1 --branch 1.20.0 https://github.com/langgenius/dify.git "$checkout"
fi
cd "$checkout/docker"
[[ $(git rev-parse HEAD) == 7bef4e1b2dc21b2c694d3243425dd3fa6288f916 ]]
umask 077
if [[ ! -f .env ]]; then
  # All the application containers consume the same generated keys through .env.
  cat > .env <<EOF
COMPOSE_PROFILES=postgresql,qdrant,collaboration
DB_TYPE=postgresql
VECTOR_STORE=qdrant
QDRANT_URL=http://qdrant:6333
DB_PASSWORD=$(openssl rand -hex 24)
REDIS_PASSWORD=$(openssl rand -hex 24)
SECRET_KEY=$(openssl rand -hex 32)
QDRANT_API_KEY=$(openssl rand -hex 32)
PLUGIN_DAEMON_KEY=$(openssl rand -hex 32)
PLUGIN_DIFY_INNER_API_KEY=$(openssl rand -hex 32)
SANDBOX_API_KEY=$(openssl rand -hex 32)
DIFY_AGENT_LOCAL_SANDBOX_AUTH_TOKEN=$(openssl rand -hex 32)
EOF
else
  grep -qx 'VECTOR_STORE=qdrant' .env || {
    echo 'The existing .env is not configured for Qdrant. Inspect it before continuing.' >&2
    exit 1
  }
fi

if [[ ! -f compose.tives.yaml ]]; then
  cat > compose.tives.yaml <<'YAML'
services:
  nginx:
    ports: !override
      - "127.0.0.1:8180:80"
  plugin_daemon:
    ports: !reset []
  ollama:
    image: ollama/ollama:latest
    restart: unless-stopped
    environment:
      OLLAMA_HOST: 0.0.0.0:11434
    ports:
      - "127.0.0.1:11435:11434"
    volumes:
      - tives-embeddings:/root/.ollama
volumes:
  tives-embeddings:
YAML
fi

compose=(docker compose -p tives_rag -f docker-compose.yaml -f compose.tives.yaml)
"${compose[@]}" config -q
"${compose[@]}" up -d
ready=false
for attempt in $(seq 1 45); do
  if "${compose[@]}" exec -T ollama ollama list >/dev/null 2>&1; then
    ready=true
    break
  fi
  sleep 2
done
if [[ $ready != true ]]; then
  "${compose[@]}" logs --tail 40 ollama
  exit 1
fi
"${compose[@]}" exec -T ollama ollama pull bge-m3
"${compose[@]}" ps qdrant ollama api nginx
curl -fsS --max-time 120 http://127.0.0.1:11435/api/embed \
  -H 'Content-Type: application/json' \
  -d '{"model":"bge-m3","input":"TIVES PDF retrieval test"}' |
  python3 -c 'import json,sys; print("Embedding dimensions:",len(json.load(sys.stdin)["embeddings"][0]))'
echo 'Open http://127.0.0.1:8180/install through the SSH forward.'
