# Déploiement (Dokploy)

Même chaîne que Lucko : un serveur Dokploy, un service **Compose** par environnement, construit depuis le dépôt.

| Environnement | Branche suivie | Déclencheur |
|---|---|---|
| staging | `main` | CI verte sur `main` (workflow Deploy, job `staging`) |
| prod | `production` | tag `v*` : le workflow avance `production` sur le tag puis déploie |

## Mise en place (une fois)

1. **Dokploy › Projects › Padel JA**, deux services *Compose* : `padelja-staging` (branche `main`) et `padelja-prod` (branche `production`).
   - Compose Path : `./deploy/dokploy/docker-compose.dokploy.yml`.
   - Environment : copier [`deploy/.env.example`](../deploy/.env.example) et remplir les vraies valeurs (secrets générés avec `openssl rand -base64 32`).
   - Domains : `site` → port 3000, `app` → port 80, `api` → port 3000, HTTPS Let's Encrypt.
     - Staging : `staging.padelja.qwetle.fr` (site), `app.staging.padelja.qwetle.fr` (app), `api.staging.padelja.qwetle.fr`.
     - Prod : `padelja.qwetle.fr` (site), `app.padelja.qwetle.fr` (app), `api.padelja.qwetle.fr`.
     - Sous-domaines des clubs en marque blanche (PJA-99) : `<club>.padelja.qwetle.fr` → `app`.
   - La base n'est publiée sur aucun port du serveur. Pour une console : `docker exec -it <conteneur postgres> psql -U <POSTGRES_USER> <POSTGRES_DB_NAME>`.
2. **GitHub › Settings › Environments** : créer `staging` et `production`, chacun avec :
   - variable `DOKPLOY_URL` ;
   - variable `DOKPLOY_COMPOSE_ID` (l'identifiant du service correspondant) ;
   - secret `DOKPLOY_API_KEY` (Dokploy › Settings › API).
3. **DNS** : les six sous-domaines en A/AAAA vers le serveur.
4. **Uptime Kuma** : sonde HTTP sur `https://api.padelja.qwetle.fr/health` (et la même sur staging).

## Compte démo (relecture des stores, démonstrations)

Un code fixe connecte le compte démo sans e-mail : on saisit l'adresse sur l'écran de connexion, on touche « Recevoir le lien », puis on tape le code. Aucun e-mail ne part pour cette adresse. Le code reste à usage unique et bloqué après 3 essais faux : il suffit de redemander un code pour qu'il remarche.

1. **Environment** du service Compose (staging et prod) :
   - `DEMO_EMAIL=jap@padelja.dev` (le JAP du jeu de démonstration) ;
   - `DEMO_CODE=` 6 chiffres, par exemple `shuf -i 100000-999999 -n 1` ; c'est lui qu'on donne à Apple, Google ou à un club.
   - Redéployer. Laisser l'une des deux vide désactive l'accès.
2. **Créer le compte et ses données** une fois par environnement : Dokploy › service Compose › onglet *Docker* (ou *Terminal*), conteneur `tools`, puis :
   ```bash
   padelja-demo
   ```
   Le script fait le seed puis le jeu de démonstration complet dans la base de cet environnement. Il ne touche qu'aux données de démonstration (club `club-demo`, comptes `@padelja.dev`, licences 61…) et se relance sans risque. Les dates suivent le jour du lancement (tournoi en cours « aujourd'hui ») : le relancer à la main avant une démonstration ou une soumission aux stores ; rien ne le relance automatiquement. Aucun e-mail ne part (pas de `SMTP_URL` dans `tools`).

   Sans le conteneur `tools` (depuis un poste avec le dépôt), par un tunnel SSH vers la base :
   ```bash
   ssh <serveur> "docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' <conteneur postgres>"
   ssh -N -L 5433:<adresse>:5432 <serveur>
   DATABASE_URL='postgresql://<POSTGRES_USER>:<mot de passe encodé>@localhost:5433/<POSTGRES_DB_NAME>' \
     pnpm --filter @padelja/api db:demo
   ```
3. **Stores** : dans App Store Connect (App Review Information › Sign-in required) et la Play Console (Accès aux applications), donner l'adresse, le code, et la marche à suivre ci-dessus.

Ce compte s'ouvre pour qui connaît le code : n'y mettre que des données fictives.

## Ce qui se passe à chaque déploiement

- L'image `api` applique `prisma migrate deploy` au démarrage, puis lance l'API. Une migration en échec fait échouer le conteneur, et l'ancienne version reste en ligne.
- L'image `site` est le site vitrine Next.js (serveur Node autonome). `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL` et `NEXT_PUBLIC_API_URL` y sont figés au build.
- L'image `app` est l'export web d'Expo, servi par nginx. `EXPO_PUBLIC_API_URL` (= `BETTER_AUTH_URL`) et `EXPO_PUBLIC_SITE_URL` y sont figés au build.
- L'image `tools` (dépendances de dev, scripts Prisma) attend sans rien faire : on y lance à la main les scripts ponctuels, comme `padelja-demo`.
- `postgres-backup` fait un `pg_dump` quotidien, conservé 7 jours, 4 semaines et 6 mois, dans le volume `postgres-backups`.

## Mettre en prod

```bash
git tag v0.1.0 && git push origin v0.1.0
```

## Revenir en arrière (moins de 5 min)

Ouvrir **Actions › Deploy › Run workflow** et saisir le tag précédent (ex. `v0.0.9`). La branche `production` revient sur ce tag, puis Dokploy reconstruit.

Une migration déjà appliquée n'est pas annulée. Si le retour arrière doit défaire un changement de schéma, il faut écrire une migration inverse et sortir un nouveau tag.

## Restaurer une sauvegarde (test de restauration)

1. Récupérer le dump de la veille. Dans Dokploy, ouvrir le terminal du conteneur `postgres-backup` : les fichiers sont dans `/backups/daily/`. Copier le fichier en local, par exemple avec `docker cp` en SSH.
2. **Sur staging**, couper l'API, puis restaurer depuis le conteneur postgres :

   ```bash
   pg_restore --clean --if-exists -U padelja -d padelja < dump.sql.gz
   ```

   Les fichiers `.sql.gz` de postgres-backup-local sont au format custom : utiliser `pg_restore`, pas `psql`.
3. En local, [`deploy/scripts/restore-db-dump.sh`](../deploy/scripts/restore-db-dump.sh) fait la même chose dans le conteneur `padelja-postgres` (`pnpm db:up`).

## Exploitation

Suivi des erreurs, alertes de panne, mesure d'usage, copie chiffrée hors serveur et test mensuel de restauration : voir [exploitation.md](exploitation.md).
