#!/bin/sh
set -eu
name=shop-ci-smoke
volume=shop-ci-smoke-data
cleanup(){ docker rm -f "$name" >/dev/null 2>&1 || true; docker volume rm "$volume" >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker build -t shop-factory-ci .
docker volume create "$volume"
start(){ docker run -d --name "$name" -p 127.0.0.1:18080:8000 -e SHOP_REQUIRE_AUTH=1 -e SHOP_PASSWORD=ci-only-secret -v "$volume":/app/data shop-factory-ci >/dev/null
  for i in $(seq 1 30); do if curl -fsS http://127.0.0.1:18080/health >/dev/null; then return; fi; sleep 1; done; docker logs "$name"; exit 1; }
start
test "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:18080/api/projects)" = 401
curl -fsS -u shop:ci-only-secret -H 'Content-Type: application/json' -d '{}' http://127.0.0.1:18080/api/pilot/home >/tmp/shop-ci-created.json
docker rm -f "$name" >/dev/null
start
curl -fsS -u shop:ci-only-secret http://127.0.0.1:18080/api/projects >/tmp/shop-ci-loaded.json
python -c 'import json; a=json.load(open("/tmp/shop-ci-created.json")); b=json.load(open("/tmp/shop-ci-loaded.json")); assert len(b)==1 and b[0]["id"]==a["id"]'
