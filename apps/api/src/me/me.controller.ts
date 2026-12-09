import { Controller, Delete, Get, Header, HttpCode, Patch } from '@nestjs/common'
import { ApiTags } from '@nestjs/swagger'
import { meSchema, type UpdateMeInput, updateMeSchema } from '@padelja/shared'
import { CurrentUser } from '../auth/auth.decorators'
import type { AuthUser } from '../auth/auth.types'
import { ZodBody, ZodResponse } from '../common/zod'
import { MeService } from './me.service'

/** Compte connecté. Sessions actives et déconnexion à distance : routes Better Auth (/api/auth/list-sessions, /revoke-session). */
@ApiTags('me')
@Controller('me')
export class MeController {
  constructor(private readonly me: MeService) {}

  @Get()
  @ZodResponse(meSchema)
  get(@CurrentUser() user: AuthUser) {
    return this.me.get(user.id)
  }

  @Patch()
  @ZodResponse(meSchema)
  update(@CurrentUser() user: AuthUser, @ZodBody(updateMeSchema) body: UpdateMeInput) {
    return this.me.update(user.id, body)
  }

  /** Export des données du compte (RGPD), téléchargé en JSON. */
  @Get('export')
  @Header('Content-Disposition', 'attachment; filename="padelja-mes-donnees.json"')
  export(@CurrentUser() user: AuthUser) {
    return this.me.export(user.id)
  }

  @Delete()
  @HttpCode(204)
  async delete(@CurrentUser() user: AuthUser) {
    await this.me.delete(user.id)
  }
}
