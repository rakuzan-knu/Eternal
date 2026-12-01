#!/bin/sh
set -eu

required_vars="CORE_HOST CORE_PORT MESSENGER_HOST MESSENGER_PORT REELS_HOST REELS_PORT MUSIC_HOST MUSIC_PORT"

for name in $required_vars; do
  eval "value=\${$name:-}"
  if [ -z "$value" ]; then
    echo "gateway: missing required environment variable: $name" >&2
    exit 1
  fi
done

if [ -z "${JWT_ACCESS_PUBLIC_KEY:-}" ] && [ -z "${JWT_ACCESS_SECRET:-}" ]; then
  echo "gateway: missing required environment variable: JWT_ACCESS_PUBLIC_KEY or JWT_ACCESS_SECRET" >&2
  exit 1
fi

: "${PORT:=10000}"
: "${UPSTREAM_SCHEME:=https}"
export PORT UPSTREAM_SCHEME

substitutions='${PORT} ${UPSTREAM_SCHEME} ${CORE_HOST} ${CORE_PORT} ${MESSENGER_HOST} ${MESSENGER_PORT} ${REELS_HOST} ${REELS_PORT} ${MUSIC_HOST} ${MUSIC_PORT}'

mkdir -p /run /var/lib/nginx/tmp
envsubst "$substitutions" \
  < /etc/nginx/templates/default.conf.template \
  > /etc/nginx/conf.d/default.conf

nginx -t

exec "$@"
