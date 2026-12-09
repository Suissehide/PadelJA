import type { INestApplication } from '@nestjs/common'
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger'

/** Document OpenAPI : servi sur /docs en dev, et source du client typé (@padelja/api-client). */
export function createOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('API Padel JA')
    .setVersion('0.1.0')
    // Comptes du seed dans /docs (bouton Authorize) : jap-demo, adjoint-demo, admin-demo
    .addApiKey({ type: 'apiKey', in: 'header', name: 'x-dev-user-id' }, 'dev-user')
    .addSecurityRequirements('dev-user')
    .build()
  return SwaggerModule.createDocument(app, config)
}
