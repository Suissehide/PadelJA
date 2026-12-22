# Padel JA

L'outil du juge-arbitre de padel, de l'import MOJA au classement final, et le tournoi en direct pour les joueurs et le club.

Monorepo TypeScript, même socle que Lucko : une seule app Expo (iOS, Android et web), une API NestJS, des packages purs partagés.

```
padelja/
├── apps/
│   ├── app/    → Expo + Expo Router : app iOS / Android et site web (rendu serveur)   http://localhost:8081
│   └── api/    → API NestJS (OpenAPI sur /docs)                                        http://localhost:3000
├── packages/
│   ├── shared/          → schémas Zod, types, constantes (API ↔ app)
│   ├── fft-rules/       → référentiel FFT par saison + moteurs purs (tableaux, poules, points)
│   ├── scheduler/       → moteur de programmation des matchs (pur)
│   ├── moja/            → lecture des exports MOJA, écriture du classement
│   ├── fft-connectors/  → interface des sources de données externes (Ten'Up désactivé par défaut)
│   ├── api-client/      → client typé généré depuis l'OpenAPI
│   └── design-system/   → tokens et composants React Native (maquettes dans docs/design)
├── biome.json           → lint + format (remplace ESLint et Prettier, comme Lucko)
├── turbo.json           → orchestration des tâches et cache
└── lefthook.yml         → hooks Git (Biome + Conventional Commits)
```

Les packages purs (`shared`, `fft-rules`, `scheduler`, `moja`, `fft-connectors`) n'ont ni base ni réseau : ils tournent côté serveur **et** dans l'app hors ligne. Biome interdit qu'un package importe une app.

## Prérequis

- **Node.js 22+** (`nvm use` lit `.nvmrc`)
- **pnpm 12** (`npm i -g pnpm` ou Corepack ; version fixée dans `package.json`)
- **Caddy** (`brew install caddy`) pour les adresses locales en HTTPS (voir « Démarrer »)
- Pour l'app sur téléphone : un build de développement (voir « App mobile ») ou un simulateur iOS / émulateur Android

## Démarrer

```bash
pnpm install          # installe tout + les hooks Git
cp .env.example .env  # variables locales (ne jamais committer .env)
cp apps/app/.env.example apps/app/.env
pnpm db:up            # PostgreSQL dans Docker (port 5470)
pnpm db:migrate       # applique les migrations
pnpm db:seed          # club démo, 4 pistes, saison 2026-2027, tournoi K7M2QP
pnpm db:demo          # + démo complète : tournoi terminé, en cours, à venir, ligue (API compilée requise : pnpm dev ou pnpm build)
pnpm dev              # API + app Expo + site Next.js : https://padelja.localhost (site), https://app.padelja.localhost (app), https://api.padelja.localhost (API)
```

Une seule app : `pnpm dev:api`, `pnpm dev:app` ou `pnpm dev:site`.

Les adresses en `.localhost` passent par le Caddy global du poste (`brew services start caddy`, une fois : `caddy trust`). Sa config `/opt/homebrew/etc/Caddyfile` importe `deploy/local/Caddyfile` de chaque projet, avec une ligne `import /chemin/vers/PadelJA/deploy/local/Caddyfile` ; après une modification : `brew services restart caddy`.

Site et app sont séparés, comme Lucko : `apps/site` (Next.js, rendu serveur pour le référencement) sert la vitrine, les outils gratuits et l'académie sur `padelja.qwetle.fr` ; `apps/app` (Expo) sert l'espace JA/club et les pages joueurs (`/t/…`, `/inscription/…`, `/c/…`) sur `app.padelja.qwetle.fr`. Les écrans du site sont en React Native (react-native-web) et partagent le design system ; `src/shims/expo-router.tsx` envoie les liens de l'app vers `NEXT_PUBLIC_APP_URL`, et le site redirige les anciens liens d'app vers ce domaine. Vérifier : http://localhost:3000/health répond `{"status":"ok","database":"up"}`.

## Connexion

Better Auth (`apps/api/src/auth/better-auth.ts`), routes sous `/api/auth/*` : lien magique par e-mail (15 min, usage unique), Google et Apple (actifs si leurs variables sont renseignées), sessions de 30 jours prolongées à l'usage. Côté app, `authClient` (`apps/app/src/lib/auth.ts`) : cookie dans le stockage sécurisé sur téléphone, cookie du navigateur sur le web.

- En dev, les e-mails arrivent dans Mailpit : http://localhost:8028 (comptes du seed : `jap@padelja.dev`, `adjoint@padelja.dev`, `admin@padelja.dev`).
- En dev, l'en-tête `x-dev-user-id: jap-demo` vaut connexion (`DEV_AUTH_HEADER=true`, refusé en production) ; l'app l'envoie si `EXPO_PUBLIC_DEV_USER_ID` est renseigné.

## Base de données

- Schéma : `apps/api/prisma/schema.prisma` ; client Prisma généré dans `apps/api/src/generated/` (non versionné, `pnpm db:generate`).
- Toute modification du schéma passe par une migration committée : `pnpm db:migrate --name ma_modif`.
- `Match.version` : concurrence optimiste, toute écriture passe par `updateMatchVersioned` (409 si version obsolète). `MatchEvent` est en ajout seul.
- Toute donnée importée porte `source` (MANUAL, MOJA, TENUP, ONLINE) et `fetchedAt`.
- Les tests d'intégration utilisent la base de `DATABASE_URL` (un service Postgres en CI) et sont sautés sans elle.

## Commandes

| Commande | Rôle |
|---|---|
| `pnpm check` / `pnpm check:fix` | Lint + format Biome |
| `pnpm typecheck` | TypeScript strict sur tous les workspaces |
| `pnpm test` | Tests Vitest |
| `pnpm build` | Build de tout le monorepo (dont l'export web de l'app) |
| `pnpm db:reset` | Repartir d'une base vide (migrations + seed) |
| `pnpm db:studio` | Explorer la base |
| `pnpm api:generate` | Régénère l'OpenAPI et le client typé après un changement de route (la CI vérifie qu'il est à jour) |

## App mobile (EAS)

Profils `development`, `preview`, `production` dans `apps/app/eas.json`. Une seule fois, depuis `apps/app` :

```bash
npx eas-cli login
npx eas-cli init                                            # lie le projet Expo
npx eas-cli build --profile development --platform ios      # build de dev installable
npx eas-cli build --profile development --platform android
```

## Ajouter une dépendance

```bash
pnpm --filter @padelja/api add nom-du-paquet
cd apps/app && npx expo install --pnpm nom-du-paquet   # côté Expo : toujours via expo install
```

## Travailler

Tickets : Notion « Padel JA » › 🎫 Tickets (`PJA-n`). Commits en Conventional Commits avec l'identifiant du ticket, ex. `feat(api): import MOJA (PJA-18)`. Maquettes : `docs/design/` (copie de l'artifact « PadelJA — Design »).
