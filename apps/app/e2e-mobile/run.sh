#!/usr/bin/env bash
# Parcours mobile Maestro (PJA-47) sur émulateur Android : API et Metro lancés en local,
# build de développement installé (pnpm --filter @padelja/app android:build).
# OFFLINE_SEC : durée de la coupure (600 pour les 10 min du ticket ; 5 par défaut en local).
set -euo pipefail
cd "$(dirname "$0")"
ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
MAESTRO="${MAESTRO:-$HOME/.maestro/bin/maestro}"
OFFLINE_SEC="${OFFLINE_SEC:-5}"
# Port de l'API côté ordinateur (si un autre service tient déjà 127.0.0.1:3000) ; l'app vise toujours localhost:3000.
API_HOST_PORT="${API_HOST_PORT:-3000}"
export E2E_API_URL="http://127.0.0.1:$API_HOST_PORT"

"$ADB" reverse tcp:8081 tcp:8081
"$ADB" reverse tcp:3000 tcp:$API_HOST_PORT
DATA="pnpm --silent --filter @padelja/api exec tsx scripts/mobile-e2e.mts"
TID=$($DATA setup | tail -1)
trap '$DATA cleanup || true; "$ADB" reverse tcp:3000 tcp:$API_HOST_PORT || true' EXIT

open() { "$ADB" shell am start -a android.intent.action.VIEW -d "$1" fr.padelja.app >/dev/null; }
open "exp+padelja://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081"
"$MAESTRO" test 1-demarrer.yaml
open "padelja://pointage/$TID"
"$MAESTRO" test 2-pointage.yaml
"$ADB" reverse --remove tcp:3000
"$MAESTRO" test 3-pointer-hors-ligne.yaml
sleep "$OFFLINE_SEC"
"$ADB" reverse tcp:3000 tcp:$API_HOST_PORT
"$MAESTRO" test 4-retour-reseau.yaml
$DATA verify "$TID"
