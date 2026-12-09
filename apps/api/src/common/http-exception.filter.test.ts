import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { describe, expect, it } from 'vitest'
import { toApiError } from './http-exception.filter'

describe('toApiError', () => {
  it('garde code et détails fournis', () => {
    expect(
      toApiError(new BadRequestException({ code: 'VALIDATION_ERROR', message: 'x', details: [1] })),
    ).toEqual({ status: 400, body: { code: 'VALIDATION_ERROR', message: 'x', details: [1] } })
  })
  it('code par défaut selon le statut', () => {
    expect(toApiError(new ForbiddenException('Non')).body).toEqual({
      code: 'FORBIDDEN',
      message: 'Non',
    })
  })
  it('erreur inattendue : 500 sans fuite', () => {
    expect(toApiError(new Error('secret'))).toEqual({
      status: 500,
      body: { code: 'INTERNAL_ERROR', message: 'Erreur interne' },
    })
  })
})
