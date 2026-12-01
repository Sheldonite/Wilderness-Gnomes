import type { BossId } from '../core/BossSchedule';

const tracks = import.meta.glob<string>('../../assets/music/*.mp3', {
  eager: true,
  import: 'default',
  query: '?url'
});

export function recordedTrack(mode: string, bossId?: BossId): string | undefined {
  if (mode === 'woods') return tracks['../../assets/music/woods.mp3'];
  if (mode === 'boss') {
    return (bossId ? tracks[`../../assets/music/${bossId}.mp3`] : undefined)
      ?? tracks['../../assets/music/boss.mp3'];
  }
  return undefined;
}
