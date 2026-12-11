#!/usr/bin/env bash
# نشر منصة دفعة الـ100% على Vercel مع متغيرات البيئة.
# الاستخدام: VERCEL_TOKEN=xxx ADMIN_PASSWORD=yyy RECORDS_TOKEN=zzz ./tools/deploy-vercel.sh
set -euo pipefail
cd "$(dirname "$0")/.."

: "${VERCEL_TOKEN:?لازم VERCEL_TOKEN}"
: "${ADMIN_PASSWORD:?لازم ADMIN_PASSWORD (كلمة سر Amer و Ziad)}"
: "${RECORDS_TOKEN:?لازم RECORDS_TOKEN (توكن يقرأ ويكتب في مستودع السجلات)}"
OWNER="${RECORDS_OWNER:-amerkarim996}"
REPO="${RECORDS_REPO:-dafaa-100-records}"
PROJECT="${PROJECT:-dafaa-100}"

echo "1/4 ربط المشروع $PROJECT"
npx vercel link --yes --project "$PROJECT" --token "$VERCEL_TOKEN" >/dev/null

echo "2/4 ضبط متغيرات البيئة"
add_env() {
  local key="$1" value="$2"
  printf '%s' "$value" | npx vercel env add "$key" production --force --token "$VERCEL_TOKEN" >/dev/null 2>&1 || \
  printf '%s' "$value" | npx vercel env add "$key" production --token "$VERCEL_TOKEN" >/dev/null
  echo "   ✓ $key"
}
add_env RECORDS_OWNER "$OWNER"
add_env RECORDS_REPO "$REPO"
add_env RECORDS_TOKEN "$RECORDS_TOKEN"
add_env ADMIN_PASSWORD "$ADMIN_PASSWORD"

echo "3/4 نشر للإنتاج"
npx vercel deploy --prod --yes --token "$VERCEL_TOKEN" | tail -3

echo "4/4 فحص سريع"
URL=$(npx vercel ls "$PROJECT" --token "$VERCEL_TOKEN" 2>/dev/null | grep -oE 'https://[a-z0-9.-]+\.vercel\.app' | head -1)
echo "الرابط: $URL"
curl -s "$URL/api/health" | head -c 300; echo
