import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRemoteDecoder, type RemoteAction } from './remote'

describe('bouton Bluetooth (PJA-108)', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('clic, double-clic, appui long, touche tenue répétée', () => {
    const got: RemoteAction[] = []
    const r = createRemoteDecoder((a) => got.push(a))
    const click = (hold = 80) => {
      r.down()
      vi.advanceTimersByTime(hold)
      r.up()
    }
    click()
    vi.advanceTimersByTime(400)
    expect(got).toEqual(['a'])
    click()
    vi.advanceTimersByTime(100)
    click()
    vi.advanceTimersByTime(400)
    expect(got).toEqual(['a', 'b'])
    r.down()
    r.down() // répétition clavier
    vi.advanceTimersByTime(700)
    r.up()
    vi.advanceTimersByTime(400)
    expect(got).toEqual(['a', 'b', 'undo'])
  })
})
