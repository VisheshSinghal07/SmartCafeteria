import React, { useEffect, useRef, useState } from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { playChime, soundBlocked, unlockSound } from '../../lib/chime';
import { Button } from '../ui/Button';

export interface SoundSetting {
  volume: number;
  muted: boolean;
}

/** The new-order sound setting, remembered on this computer. */
export const useSoundSetting = () => {
  const [sound, setSound] = useState<SoundSetting>(() => {
    const saved = Number(localStorage.getItem('order-volume') ?? 60);
    return { volume: Number.isFinite(saved) ? saved : 60, muted: localStorage.getItem('order-sound') === 'off' };
  });
  useEffect(() => {
    localStorage.setItem('order-volume', String(sound.volume));
    localStorage.setItem('order-sound', sound.muted ? 'off' : 'on');
  }, [sound]);
  useEffect(() => {
    window.addEventListener('pointerdown', unlockSound);
    window.addEventListener('keydown', unlockSound);
    return () => {
      window.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener('keydown', unlockSound);
    };
  }, []);
  return [sound, setSound] as const;
};

export const SoundControl: React.FC<{ sound: SoundSetting; onChange: (next: SoundSetting) => void; className?: string }> = ({
  sound,
  onChange,
  className,
}) => {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const silent = sound.muted || sound.volume === 0;
  const Icon = silent ? VolumeX : sound.volume < 50 ? Volume1 : Volume2;
  // Plays the chime so staff hear the level they just chose.
  const preview = (volume: number) => {
    unlockSound();
    playChime(volume);
  };

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={box} className={`relative ${className ?? ''}`}>
      <Button size="icon" variant="ghost" onClick={() => setOpen(v => !v)} aria-label={silent ? 'New order sound: muted' : 'New order sound'} aria-expanded={open}>
        <Icon className="w-4 h-4" />
      </Button>
      {open && (
        <div className="absolute right-0 top-full mt-2 z-30 w-60 rounded-xl border border-line bg-surface p-3 shadow-lg space-y-3">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-medium text-ink">New order sound</span>
            <span className="text-ink-3 tabular">{sound.muted ? 'Muted' : `${sound.volume}%`}</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            aria-label="Volume"
            className="w-full accent-current text-ink"
            value={sound.muted ? 0 : sound.volume}
            onChange={e => onChange({ volume: Number(e.target.value), muted: false })}
            onPointerUp={e => preview(Number(e.currentTarget.value))}
            onKeyUp={e => preview(Number(e.currentTarget.value))}
          />
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" className="flex-1" onClick={() => onChange({ volume: sound.volume || 60, muted: !silent })}>
              {silent ? 'Unmute' : 'Mute'}
            </Button>
            <Button size="sm" variant="secondary" className="flex-1" disabled={silent} onClick={() => preview(sound.volume)}>
              Test
            </Button>
          </div>
          {soundBlocked() && <p className="text-xs text-warn">The browser is blocking sound. Press Test once to allow it.</p>}
        </div>
      )}
    </div>
  );
};
