# Image « outils » de Padel JA : scripts ponctuels lancés à la main depuis la console Dokploy
# (jeu de démonstration, reprises de données). Ne sert aucun trafic : le conteneur attend, sans rien faire.
# Build depuis la racine du dépôt : docker build -f deploy/tools/Dockerfile .
FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

FROM base AS pruner
COPY . .
RUN pnpm dlx turbo@2.11.6 prune @padelja/api --docker

# Comme l'image de l'API, mais en gardant les dépendances de dev (tsx, @nestjs/testing, scripts Prisma)
FROM base
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
COPY --from=pruner /app/out/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=pruner /app/out/full/ .
COPY tsconfig.base.json ./
RUN pnpm turbo run build --filter=@padelja/api
ENV DATABASE_URL=
# Le jeu de démonstration passe par l'API en mode dev (en-tête x-dev-user-id), refusé en production
ENV NODE_ENV=development
COPY deploy/tools/padelja-demo.sh /usr/local/bin/padelja-demo
RUN chmod +x /usr/local/bin/padelja-demo
WORKDIR /app/apps/api
CMD ["sleep", "infinity"]
