export const RECORDED_CROSSFADE_MS = 1750;
export const RECORDED_HANDOFF_MS = 550;

export type MusicElement = Pick<HTMLAudioElement,
  'loop' | 'muted' | 'volume' | 'preload' | 'onerror' | 'play' | 'pause' | 'load' | 'removeAttribute'>;

export interface MusicFade {
  from: number;
  to: number;
  startedAt: number;
  duration: number;
}

export function musicFadeLevel(fade: MusicFade, fraction: number): number {
  if (fraction >= 1) return fade.to;
  if (fraction <= 0) return fade.from;
  const incoming = Math.sin(fraction * Math.PI / 2);
  const power = incoming * incoming;
  return Math.sqrt((1 - power) * fade.from ** 2 + power * fade.to ** 2);
}

export interface MusicPlayback {
  readonly clock: object;
  now(): number;
  preload(): void;
  play(): Promise<void> | void;
  pause(at?: number): void;
  release(): void;
  setVolume(volume: number): void;
  setLevel(level: number): void;
  scheduleFade?(fade: MusicFade): void;
}

interface Track {
  url: string;
  player: MusicPlayback;
  rememberPosition: boolean;
  state: 'paused' | 'pending' | 'playing' | 'blocked';
  attempt: number;
  fade?: MusicFade;
  level: number;
}

function mediaPlayback(audio: MusicElement, onError: () => void): MusicPlayback {
  audio.preload = 'auto';
  audio.loop = true;
  audio.onerror = onError;
  let volume = 0;
  let level = 0;
  return {
    clock: performance,
    now: () => performance.now(),
    preload: () => audio.load(),
    play: () => audio.play(),
    pause: () => audio.pause(),
    release() {
      audio.onerror = null;
      audio.removeAttribute('src');
      audio.load();
    },
    setVolume(value) {
      volume = value;
      audio.muted = volume <= 0;
      audio.volume = volume * level;
    },
    setLevel(value) {
      level = value;
      audio.volume = volume * level;
    }
  };
}

/** Coordinates loop playback and keeps the current recording audible until its replacement is ready. */
export class RecordedMusic {
  private readonly tracks = new Map<string, Track>();
  private readonly failed = new Set<string>();
  private requested?: Track;
  private active?: Track;
  private prefetched?: Track;
  private timer?: ReturnType<typeof setInterval>;
  private volume = 0;

  constructor(
    private readonly createAudio: (url: string) => MusicElement | null,
    private readonly onPlaying: () => void,
    private readonly onFailure: (crossfade: boolean) => void,
    private readonly createBuffered?: (url: string) => MusicPlayback | null
  ) {}

  get hasActiveTrack(): boolean {
    return this.active !== undefined;
  }

  setVolume(volume: number): void {
    this.volume = volume;
    for (const track of this.tracks.values()) track.player.setVolume(volume);
  }

  select(url: string, rememberPosition: boolean, fromGesture: boolean): boolean {
    if (this.requested?.url !== url) this.discardRequest();
    const track = this.getTrack(url, rememberPosition);
    if (!track) return false;
    if (track === this.prefetched) this.prefetched = undefined;
    this.requested = track;
    if (track.state === 'playing') {
      this.promote(track);
      return true;
    }
    if (track.state === 'pending') return true;
    if (track.state === 'blocked' && !fromGesture) return false;
    return this.start(track);
  }

  private start(track: Track): boolean {
    track.state = 'pending';
    const attempt = ++track.attempt;
    try {
      void Promise.resolve(track.player.play()).then(() => {
        if (track.attempt !== attempt || this.requested !== track) return;
        track.state = 'playing';
        this.promote(track);
      }, (error: unknown) => {
        if (track.attempt === attempt) this.handlePlayError(track, error);
      });
    } catch (error) {
      return this.handlePlayError(track, error);
    }
    return true;
  }

  prefetch(url: string, rememberPosition: boolean): void {
    if (this.tracks.has(url) || this.failed.has(url)) return;
    if (this.prefetched) this.release(this.prefetched);
    const track = this.getTrack(url, rememberPosition);
    if (!track) return;
    this.prefetched = track;
    track.player.preload();
  }

  fadeOut(): boolean {
    const wasAudible = this.active !== undefined;
    this.active = undefined;
    if (wasAudible) this.crossfade(undefined, RECORDED_HANDOFF_MS);
    return wasAudible;
  }

  clear(): boolean {
    this.discardRequest();
    return this.fadeOut();
  }

  pause(): void {
    this.active = undefined;
    this.stopTimer();
    if (this.prefetched) this.release(this.prefetched);
    for (const track of this.tracks.values()) {
      if (track === this.requested || track.rememberPosition) this.pauseTrack(track);
      else this.release(track);
    }
  }

  destroy(): void {
    this.requested = undefined;
    this.active = undefined;
    this.stopTimer();
    for (const track of this.tracks.values()) this.release(track);
    this.failed.clear();
  }

  private discardRequest(): void {
    const track = this.requested;
    this.requested = undefined;
    if (!track || track.state === 'playing') return;
    if (track.rememberPosition) this.pauseTrack(track);
    else this.release(track);
  }

  private getTrack(url: string, rememberPosition: boolean): Track | undefined {
    if (this.failed.has(url)) return;
    const existing = this.tracks.get(url);
    if (existing) return existing;
    try {
      const onError = () => this.fail(track);
      const player = this.createBuffered?.(url) ?? this.getMediaPlayback(url, onError);
      if (!player) return;
      const track: Track = { url, player, rememberPosition, state: 'paused', attempt: 0, level: 0 };
      this.tracks.set(url, track);
      track.player.setVolume(this.volume);
      return track;
    } catch {
      this.failed.add(url);
    }
  }

  private promote(track: Track): void {
    if (track === this.active) return;
    const duration = this.active ? RECORDED_CROSSFADE_MS : RECORDED_HANDOFF_MS;
    this.active = track;
    this.crossfade(track, duration);
    this.onPlaying();
  }

  private crossfade(incoming: Track | undefined, duration: number): void {
    const times = new Map<object, number>();
    for (const track of this.tracks.values()) {
      if (track.state !== 'playing') continue;
      const clock = track.player.clock;
      const now = times.get(clock) ?? track.player.now();
      times.set(clock, now);
      this.fadeTo(track, track === incoming ? 1 : 0, duration, now);
    }
  }

  private getMediaPlayback(url: string, onError: () => void): MusicPlayback | undefined {
    const audio = this.createAudio(url);
    return audio ? mediaPlayback(audio, onError) : undefined;
  }

  private handlePlayError(track: Track, error: unknown): boolean {
    if (track.player.scheduleFade) {
      try {
        const fallback = this.getMediaPlayback(track.url, () => this.fail(track));
        if (fallback) {
          track.player.release();
          track.player = fallback;
          fallback.setVolume(this.volume);
          return this.start(track);
        }
      } catch {
        // Report the original buffered playback failure if media could not be created either.
      }
    }
    this.fail(track, error);
    return false;
  }

  private fail(track: Track, error?: unknown): void {
    const requested = track === this.requested;
    const blocked = !!error && typeof error === 'object' && 'name' in error && error.name === 'NotAllowedError';
    if (blocked) {
      this.pauseTrack(track);
      track.state = 'blocked';
    } else {
      this.failed.add(track.url);
      this.release(track);
      if (requested) this.requested = undefined;
    }
    if (requested) this.onFailure(this.fadeOut());
    else if (track === this.active) this.active = undefined;
  }

  private fadeTo(track: Track, to: number, duration: number, startedAt: number): void {
    const previous = track.fade;
    if (previous) {
      const fraction = (startedAt - previous.startedAt) / previous.duration;
      track.level = musicFadeLevel(previous, fraction);
    }
    if (track.level === to) {
      if (to === 0) {
        const completedAt = previous?.to === 0 ? previous.startedAt + previous.duration : undefined;
        this.retire(track, completedAt);
      }
      else {
        track.fade = undefined;
        track.player.setLevel(to);
      }
      return;
    }
    track.fade = { from: track.level, to, startedAt, duration };
    if (track.player.scheduleFade) track.player.scheduleFade(track.fade);
    else track.player.setLevel(track.level);
    this.timer ??= setInterval(() => this.advance(), 16);
  }

  private advance(): void {
    let fading = false;
    for (const track of this.tracks.values()) {
      const fade = track.fade;
      if (!fade) continue;
      const fraction = (track.player.now() - fade.startedAt) / fade.duration;
      track.level = musicFadeLevel(fade, fraction);
      if (!track.player.scheduleFade) track.player.setLevel(track.level);
      if (fraction >= 1) {
        track.fade = undefined;
        if (fade.to === 0) this.retire(track, fade.startedAt + fade.duration);
      } else {
        fading = true;
      }
    }
    if (!fading) this.stopTimer();
  }

  private retire(track: Track, at?: number): void {
    if (track.rememberPosition) this.pauseTrack(track, at);
    else this.release(track);
  }

  private pauseTrack(track: Track, at?: number): void {
    track.attempt++;
    track.state = 'paused';
    track.fade = undefined;
    track.level = 0;
    track.player.setLevel(0);
    track.player.pause(at);
  }

  private release(track: Track): void {
    if (track === this.prefetched) this.prefetched = undefined;
    this.pauseTrack(track);
    track.player.release();
    this.tracks.delete(track.url);
  }

  private stopTimer(): void {
    if (this.timer !== undefined) clearInterval(this.timer);
    this.timer = undefined;
  }
}
