#!/bin/sh
# Crée ou remet à neuf le compte démo et ses données (seed + jeu de démonstration), dans la base
# de cet environnement. Ne touche qu'aux données de démonstration ; se relance sans risque.
set -e
DATABASE_URL="$(node -e '
const e = process.env, u = encodeURIComponent
console.log(`postgresql://${u(e.POSTGRES_USER)}:${u(e.POSTGRES_PASSWORD)}@${e.POSTGRES_HOST || "postgres"}:${e.POSTGRES_PORT || 5432}/${u(e.POSTGRES_DB)}?schema=public`)
')"
export DATABASE_URL
cd /app/apps/api
exec pnpm db:demo
