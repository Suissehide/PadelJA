import { createHash } from 'node:crypto'
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common'
import * as Sentry from '@sentry/nestjs'
import { PgBoss, type SendOptions, type UpdateQueueOptions } from 'pg-boss'

/** UUID stable tiré d'une clé (format v4 sur un SHA-256). */
const uuidOf = (key: string) => {
  const h = createHash('sha256').update(key).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

/** Tâches épuisées : gardées par pg-boss pour comprendre et relancer. */
export const DEAD_LETTER_QUEUE = 'jobs.failed'

/** 3 nouveaux essais espacés de 30 s, 1 min, 2 min (avec un peu d'aléa), puis la file des échecs. */
export const QUEUE_DEFAULTS = {
  retryLimit: 3,
  retryDelay: 30,
  retryBackoff: true,
  deadLetter: DEAD_LETTER_QUEUE,
} satisfies UpdateQueueOptions

/**
 * File de tâches pg-boss (PJA-48), stockée dans Postgres (schéma `pgboss`, créé au premier démarrage) :
 * convocations différées, rappels de la veille, purge RGPD. Un module déclare ses tâches avec `handle()`
 * dans son `onModuleInit` et les programme avec `send()`. pg-boss ne démarre qu'à la première utilisation.
 */
@Injectable()
export class JobsService implements OnModuleDestroy {
  private readonly logger = new Logger('Jobs')
  private started?: Promise<PgBoss>

  private start() {
    this.started ??= (async () => {
      const boss = new PgBoss({
        connectionString: process.env.DATABASE_URL ?? '',
        max: process.env.VITEST ? 2 : 10,
      })
      boss.on('error', (error) => {
        this.logger.error(error)
        Sentry.captureException(error, { tags: { job: 'pg-boss' } })
      })
      await boss.start()
      await boss.createQueue(DEAD_LETTER_QUEUE)
      return boss
    })()
    return this.started
  }

  /**
   * Déclare une tâche et son traitement (une erreur levée = nouvel essai par pg-boss).
   * Avec `cron`, la tâche est aussi planifiée, à l'heure de Paris (ex. `'0 18 * * *'`).
   */
  async handle<T extends object>(
    name: string,
    handler: (data: T) => Promise<void>,
    options: { cron?: string } = {},
  ) {
    const boss = await this.start()
    await boss.createQueue(name)
    await boss.updateQueue(name, QUEUE_DEFAULTS)
    await boss.work<T>(name, async (jobs) => {
      for (const job of jobs) {
        try {
          await handler(job.data)
        } catch (error) {
          // Jamais `job.data` dans les logs : données des joueurs
          this.logger.error(
            `${name} ${job.id} en échec`,
            error instanceof Error ? error.stack : error,
          )
          Sentry.captureException(error, { tags: { job: name }, extra: { jobId: job.id } })
          throw error
        }
      }
    })
    if (options.cron) await boss.schedule(name, options.cron, null, { tz: 'Europe/Paris' })
  }

  /**
   * Programme une tâche : `startAfter` pour plus tard. `key` (idempotence, ex. `convocation:{paire}:{créneau}`)
   * donne un identifiant fixe à la tâche : la même demande deux fois n'en crée qu'une.
   */
  async send(name: string, data: object, options: SendOptions & { key?: string } = {}) {
    const { key, ...rest } = options
    return (await this.start()).send(
      name,
      data,
      key ? { ...rest, id: uuidOf(`${name}:${key}`) } : rest,
    )
  }

  /** Tâches prêtes et échecs retenus, pour GET /health. */
  async stats() {
    const queues = await (await this.start()).getQueues()
    return {
      ready: queues.reduce((sum, q) => sum + q.readyCount, 0),
      failed: queues.reduce((sum, q) => sum + q.failedCount, 0),
    }
  }

  async onModuleDestroy() {
    if (this.started) await (await this.started).stop({ graceful: true })
  }
}
