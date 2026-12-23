import type { CurrentHit } from '@/domain/groovebox-state.interface.ts'
import { tempoSpeed } from '@/domain/tempo.ts'

/** How many seconds of its sound a hit has played at `now`, counted at its preset's tempo. */
export function playedSeconds(
  { playedBefore, speed, speedSince }: CurrentHit,
  now: number,
): number {
  return playedBefore + (Math.max(0, now - speedSince) / 1000) * speed
}

/** Lets the hit play on from `now` at the speed of a new tempo, from where it was. */
export function changeTempo(hit: CurrentHit, tempo: number, now: number): void {
  hit.playedBefore = playedSeconds(hit, now)
  hit.speedSince = now
  hit.speed = tempoSpeed(hit.presetTempo, tempo)
}
