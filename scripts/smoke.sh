#!/usr/bin/env bash
# Smoke test of a running stack (for example `docker compose --profile app up`): health, then one
# real flow through the API and the server-rendered gift page.
#   scripts/smoke.sh [api-url] [web-url]
set -euo pipefail
API="${1:-http://localhost:4000}"
WEB="${2:-http://localhost:3000}"
json() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s)$1))"; }

echo "health: $(curl -fsS "$API/health")"
created=$(curl -fsS -X POST "$API/gifts" -H 'Content-Type: application/json' -d '{"locale":"en"}')
id=$(echo "$created" | json '.gift.id')
token=$(echo "$created" | json '.editToken')
call() { curl -fsS -X "$1" "$API/gifts/$id$2" -H "x-edit-token: $token" -H 'Content-Type: application/json' ${3:+-d "$3"}; }

call POST /cards '{"type":"PHOTO_TEXT","payload":{"text":"Smoke test card"}}' >/dev/null
call PATCH '' '{"recipientName":"Smoke","reveal":{"headline":"It works"}}' >/dev/null
url=$(call POST /publish | json '.publicUrl')
slug="${url##*/}"
echo "published: $url"

page=$(curl -fsS "$WEB/$slug")
echo "$page" | grep -q 'For Smoke' || { echo "FAIL: gift page does not show the recipient"; exit 1; }
echo "gift page: rendered on the server with the gift"

# A recording is measured in the background by what the API image carries (ffmpeg) and gets its
# voice curve; a photo gets its size on upload.
draft=$(curl -fsS -X POST "$API/gifts" -H 'Content-Type: application/json' -d '{"locale":"en"}')
draft_id=$(echo "$draft" | json '.gift.id')
draft_token=$(echo "$draft" | json '.editToken')
grant=$(echo "$draft" | json '.gift.grant')
fixtures="$(dirname "$0")/../apps/api/test/fixtures"
send() {
  local answer
  answer=$(curl -sS -X POST "$API/media/$1" -H "Authorization: Bearer $grant" -F "file=@$fixtures/$2")
  echo "$answer" | grep -q '"url"' || { echo "FAIL: uploading $2 was refused: $answer" >&2; exit 1; }
  echo "$answer" | json '.url'
}
audio=$(send audio voice.m4a)
image=$(send images portrait.jpg)
curl -fsS -X POST "$API/gifts/$draft_id/cards" -H "x-edit-token: $draft_token" -H 'Content-Type: application/json' \
  -d "{\"type\":\"AUDIO_NOTE\",\"payload\":{\"audioUrl\":\"$audio\",\"imageUrl\":\"$image\"}}" >/dev/null
# The portrait is 330 pixels wide.
expected='true 330'
measured=''
for attempt in $(seq 1 30); do
  measured=$(curl -fsS "$API/gifts/$draft_id" -H "x-edit-token: $draft_token" |
    json '.cards.map((c) => `${c.payload.voiceCurve?.levels.length > 30} ${c.payload.imageMeta?.width}`)[0]')
  [ "$measured" = "$expected" ] && break
  sleep 1
done
curl -s -o /dev/null -X DELETE "$API/gifts/$draft_id" -H "x-edit-token: $draft_token"
[ "$measured" = "$expected" ] || { echo "FAIL: uploaded files were not measured (voice curve, width: got '$measured', expected '$expected')"; exit 1; }
echo "media: uploaded files measured (voice curve, width: $measured)"

status=$(curl -s -o /dev/null -w '%{http_code}' -X DELETE "$API/gifts/$id" -H "x-edit-token: $token")
[ "$status" = 204 ] || { echo "FAIL: cleanup returned $status"; exit 1; }
[ "$(curl -s -o /dev/null -w '%{http_code}' "$WEB/$slug")" = 404 ] || { echo "FAIL: deleted gift still served"; exit 1; }
echo "cleanup: gift deleted, page answers 404"
echo "OK"
