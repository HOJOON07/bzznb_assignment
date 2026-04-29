#!/usr/bin/env bash
set -euo pipefail

ENDPOINT="${ENDPOINT:-http://localhost:5110/graphql}"
CONTAINER="${MONGO_CONTAINER:-bzznb-mongo}"

PASS=0
FAIL=0

call() {
  curl -sS -XPOST "$ENDPOINT" \
    -H 'Content-Type: application/json' \
    -d "$1"
}

extract() {
  python3 -c "
import json, sys
r = json.load(sys.stdin)
errs = r.get('errors')
if errs:
    print('ERROR:', errs[0].get('message'))
    sys.exit(2)
d = r['data']
key = next(iter(d))
print(json.dumps(d[key], ensure_ascii=False, sort_keys=True))
"
}

normalize() {
  python3 -c "
import json, sys
print(json.dumps(json.loads(sys.stdin.read()), ensure_ascii=False, sort_keys=True))
"
}

expect_data() {
  local name="$1"; local actual="$2"; local expected="$3"
  local expected_norm
  expected_norm=$(printf '%s' "$expected" | normalize)
  if [ "$actual" = "$expected_norm" ]; then
    echo "PASS: $name"
    PASS=$((PASS+1))
  else
    echo "FAIL: $name"
    echo "  expected: $expected_norm"
    echo "  actual:   $actual"
    FAIL=$((FAIL+1))
  fi
}

if command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q "^${CONTAINER}$"; then
  echo "===== Cleanup DB (${CONTAINER}) ====="
  docker exec "$CONTAINER" mongosh --quiet exchange --eval 'db.exchange_rates.deleteMany({})' >/dev/null
else
  echo "WARN: container '${CONTAINER}' not found; skipping cleanup"
fi

echo "===== SETUP: post usd->krw 1342.11 ====="
call '{"query":"mutation { postExchangeRate(info:{src:\"usd\",tgt:\"krw\",rate:1342.11,date:\"2022-11-28\"}){src tgt rate date} }"}' >/dev/null

echo
echo "===== 8 SPEC TESTS ====="

R=$(call '{"query":"{ getExchangeRate(src:\"krw\",tgt:\"usd\"){src tgt rate date} }"}' | extract)
expect_data "SPEC1 get krw->usd" "$R" '{"src":"krw","tgt":"usd","rate":0.0007450954094671824,"date":"2022-11-28"}'

R=$(call '{"query":"{ getExchangeRate(src:\"usd\",tgt:\"krw\"){src tgt rate date} }"}' | extract)
expect_data "SPEC2 get usd->krw" "$R" '{"src":"usd","tgt":"krw","rate":1342.11,"date":"2022-11-28"}'

R=$(call '{"query":"{ getExchangeRate(src:\"usd\",tgt:\"usd\"){src tgt rate date} }"}' | extract)
expect_data "SPEC3 get usd->usd" "$R" '{"src":"usd","tgt":"usd","rate":1,"date":"2022-11-28"}'

R=$(call '{"query":"{ getExchangeRate(src:\"krw\",tgt:\"krw\"){src tgt rate date} }"}' | extract)
expect_data "SPEC4 get krw->krw" "$R" '{"src":"krw","tgt":"krw","rate":1,"date":"2022-11-28"}'

R=$(call '{"query":"mutation { postExchangeRate(info:{src:\"usd\",tgt:\"krw\",rate:1342.11,date:\"2022-11-28\"}){src tgt rate date} }"}' | extract)
expect_data "SPEC5 post usd->krw" "$R" '{"src":"usd","tgt":"krw","rate":1342.11,"date":"2022-11-28"}'

R=$(call '{"query":"mutation { postExchangeRate(info:{src:\"krw\",tgt:\"krw\",rate:2.0,date:\"2022-11-28\"}){src tgt rate date} }"}' | extract)
expect_data "SPEC6 post krw->krw" "$R" '{"src":"krw","tgt":"krw","rate":1,"date":"2022-11-28"}'

R=$(call '{"query":"mutation { deleteExchangeRate(info:{src:\"usd\",tgt:\"krw\",date:\"2022-11-28\"}){src tgt rate date} }"}' | extract)
expect_data "SPEC7 delete usd->krw" "$R" '{"src":"usd","tgt":"krw","rate":1342.11,"date":"2022-11-28"}'

call '{"query":"mutation { postExchangeRate(info:{src:\"usd\",tgt:\"krw\",rate:1342.11,date:\"2022-11-28\"}){rate} }"}' >/dev/null

R=$(call '{"query":"mutation { deleteExchangeRate(info:{src:\"krw\",tgt:\"krw\",date:\"2022-11-28\"}){src tgt rate date} }"}' | extract)
expect_data "SPEC8 delete krw->krw" "$R" '{"src":"krw","tgt":"krw","rate":1,"date":"2022-11-28"}'

echo
echo "===== RESULT: PASS=$PASS  FAIL=$FAIL ====="

if [ "$FAIL" -ne 0 ]; then
  exit 1
fi
