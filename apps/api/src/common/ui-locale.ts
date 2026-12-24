import { createParamDecorator, type ExecutionContext } from '@nestjs/common'
import { pickLocale } from '@padelja/shared'

/** Langue de l'interface qui appelle, lue dans Accept-Language ; absente du contrat OpenAPI (l'app l'ajoute partout). */
export const UiLocale = createParamDecorator((_: unknown, ctx: ExecutionContext) =>
  pickLocale(ctx.switchToHttp().getRequest().headers['accept-language']),
)
