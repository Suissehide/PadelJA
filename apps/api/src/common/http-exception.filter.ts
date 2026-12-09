import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common'
import * as Sentry from '@sentry/nestjs'
import type { Response } from 'express'

/** Format unique des erreurs de l'API, lu tel quel par l'app. */
export type ApiError = { code: string; message: string; details?: unknown }

const DEFAULT_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'AUTH_REQUIRED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  429: 'TOO_MANY_REQUESTS',
}

export function toApiError(exception: unknown): { status: number; body: ApiError } {
  if (!(exception instanceof HttpException)) {
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { code: 'INTERNAL_ERROR', message: 'Erreur interne' },
    }
  }
  const status = exception.getStatus()
  const response = exception.getResponse()
  const raw = (typeof response === 'string' ? { message: response } : response) as Partial<
    ApiError & { message: string | string[] }
  >
  const message = Array.isArray(raw.message) ? raw.message.join(', ') : raw.message
  return {
    status,
    body: {
      code: raw.code ?? DEFAULT_CODES[status] ?? 'ERROR',
      message: message ?? exception.message,
      ...(raw.details !== undefined && { details: raw.details }),
    },
  }
}

/** Filtre global : toute erreur sort en `{ code, message, details? }` ; les 500 sont journalisées et envoyées à Sentry sans fuiter. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Erreur')

  catch(exception: unknown, host: ArgumentsHost) {
    const { status, body } = toApiError(exception)
    if (status >= 500) {
      this.logger.error(exception)
      // Erreurs inattendues seules (pas les 4xx voulues) ; sans DSN, ne fait rien
      Sentry.captureException(exception)
    }
    host.switchToHttp().getResponse<Response>().status(status).json(body)
  }
}
