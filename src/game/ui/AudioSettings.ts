import type { SoundSettings } from '../core/SoundPreferences';

type AudioVolumes = Pick<SoundSettings, 'musicVolume' | 'sfxVolume'>;

export interface AudioSettingsController {
  getVolumes(): AudioVolumes;
  setVolumes(patch: Partial<AudioVolumes>): void;
  play?(sound: 'ui-click'): unknown;
}

const VOLUME_FIELDS = [
  { channel: 'musicVolume', label: 'Music' },
  { channel: 'sfxVolume', label: 'Sound effects' }
] as const;

export function createAudioSettings(audio: AudioSettingsController): HTMLFieldSetElement {
  const volumes = audio.getVolumes();
  const settings = document.createElement('fieldset');
  settings.className = 'audio-settings';
  settings.innerHTML = `<legend>Audio</legend>${VOLUME_FIELDS.map(({ channel, label }) => {
    const percent = Math.round(volumes[channel] * 100);
    return `<label class="audio-volume">
      <span>${label}</span>
      <input name="${channel}" type="range" min="0" max="100" step="1" value="${percent}">
      <output aria-hidden="true">${percent}%</output>
    </label>`;
  }).join('')}`;

  for (const { channel } of VOLUME_FIELDS) {
    const input = settings.querySelector<HTMLInputElement>(`input[name="${channel}"]`)!;
    const percent = input.parentElement!.querySelector('output')!;
    input.addEventListener('input', () => {
      audio.setVolumes({ [channel]: Number(input.value) / 100 });
      percent.textContent = `${input.value}%`;
    });
    input.addEventListener('keydown', event => {
      // Let the range handle its movement keys before Phaser's gameplay capture.
      if (event.key.startsWith('Arrow') || ['Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
        event.stopPropagation();
      }
    });
    if (channel === 'sfxVolume') input.addEventListener('change', () => audio.play?.('ui-click'));
  }
  return settings;
}
