import type { BossId } from '../core/BossSchedule';

const tracks = import.meta.glob<string>(['../../assets/music/*.ogg', '../../assets/music/*.mp3'], {
  eager: true,
  import: 'default',
  query: '?url'
});
const extension = typeof Audio === 'function' && !new Audio().canPlayType('audio/ogg; codecs="vorbis"')
  ? 'mp3'
  : 'ogg';

export function recordedTrack(mode: string, bossId?: BossId): string | undefined {
  if (mode === 'woods') return tracks[`../../assets/music/woods.${extension}`];
  if (mode === 'boss') {
    return (bossId ? tracks[`../../assets/music/${bossId}.${extension}`] : undefined)
      ?? tracks[`../../assets/music/boss.${extension}`];
  }
  return undefined;
}
