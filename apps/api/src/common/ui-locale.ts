import { createParamDecorator, type ExecutionContext } from '@nestjs/common'
import { pickLocale } from '@padelja/shared'

/** Langue de l'interface qui appelle, lue dans Accept-Language ; absente du contrat OpenAPI (l'app l'ajoute partout). */
/**
 * Langue d'une image ou d'un agenda ouvert par son adresse (`?lang=en`), sans en-tête possible ;
 * français par défaut. L'adresse la porte : le cache public garde une version par langue.
 */
export const UrlLocale = createParamDecorator((_: unknown, ctx: ExecutionContext) =>
  pickLocale(String(ctx.switchToHttp().getRequest().query.lang ?? '')),
)

export const UiLocale = createParamDecorator((_: unknown, ctx: ExecutionContext) =>
  pickLocale(ctx.switchToHttp().getRequest().headers['accept-language']),
)
