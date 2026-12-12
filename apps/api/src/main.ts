import './instrument'
import 'reflect-metadata'
import { Logger } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { SwaggerModule } from '@nestjs/swagger'
import { AppModule } from './app.module'
import { AuthService } from './auth/auth.service'
import { loadEnv } from './config/env'
import { createOpenApiDocument } from './openapi'

async function bootstrap() {
  const env = loadEnv()
  // Corps brut conservé : la signature des webhooks Stripe se vérifie dessus
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true })
  // Derrière Traefik (Dokploy) : l'IP du client vient de X-Forwarded-For. Sans ce réglage, la limite
  // de débit des routes publiques compte toutes les visites comme une seule IP (celle du proxy).
  app.set('trust proxy', 1)
  app.enableCors({ origin: env.CORS_ORIGINS, credentials: true })
  app.enableShutdownHooks()
  // Photos de matchs (PJA-100) : JPEG en base64 jusqu'à 2 Mo
  app.useBodyParser('json', { limit: '3mb' })
  // Better Auth lit lui-même le corps : monté après CORS mais avant le body parser de Nest
  app.getHttpAdapter().getInstance().all('/api/auth/*splat', app.get(AuthService).handler)
  if (env.NODE_ENV !== 'production') {
    SwaggerModule.setup('docs', app, createOpenApiDocument(app), {
      jsonDocumentUrl: 'openapi.json',
    })
  }
  await app.listen(env.API_PORT)
  Logger.log(`API Padel JA sur http://localhost:${env.API_PORT} (docs : /docs)`, 'Bootstrap')
}

void bootstrap()
