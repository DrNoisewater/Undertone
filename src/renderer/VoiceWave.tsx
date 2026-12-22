import { useEffect, useRef } from 'react';

export type WaveMode = 'voice' | 'working' | 'still';

const RIBBONS = [
  { color: '#ffbf8f', width: 1.8, cycles: 1.6, speed: 3.1, height: 1 },
  { color: '#ee9cc4', width: 1.4, cycles: 2.3, speed: -2.3, height: 0.72 },
  { color: '#a98bff', width: 1.4, cycles: 3.1, speed: 3.9, height: 0.5 },
];

/** Flowing ribbons: they follow the microphone while listening and roll gently while Undertone works. */
export function VoiceWave({ level, mode }: { level: number; mode: WaveMode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef({ level, mode });
  input.current = { level, mode };

  useEffect(() => {
    const element = canvas.current, context = element?.getContext('2d');
    // Nothing to animate while the overlay is hidden or finished.
    if (!element || !context || mode === 'still') return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ratio = window.devicePixelRatio || 1;
    const width = element.clientWidth, height = element.clientHeight;
    element.width = width * ratio; element.height = height * ratio;
    context.scale(ratio, ratio);
    context.globalCompositeOperation = 'lighter';
    context.lineCap = 'round';
    let frame = 0, last = performance.now(), time = 0, size = 0.06;
    const draw = (now: number) => {
      const step = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!still) time += step;
      const wanted = input.current.mode === 'voice' ? 0.07 + Math.min(1, input.current.level * 1.25) * 0.93 : 0.3 + Math.sin(time * 1.7) * 0.1;
      // Rise quickly with the voice, settle slowly, so the ribbons never jitter.
      size += (wanted - size) * (1 - Math.exp(-step * (wanted > size ? 16 : 5)));
      context.clearRect(0, 0, width, height);
      for (const ribbon of RIBBONS) {
        context.beginPath();
        for (let x = 0; x <= width; x += 2) {
          const place = x / width;
          const envelope = Math.sin(Math.PI * place) ** 2;
          const y = height / 2 + Math.sin(place * Math.PI * 2 * ribbon.cycles + time * ribbon.speed) * envelope * size * ribbon.height * (height / 2 - 2);
          if (x) context.lineTo(x, y); else context.moveTo(x, y);
        }
        context.strokeStyle = ribbon.color;
        context.lineWidth = ribbon.width;
        context.stroke();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [mode === 'still']);

  return <canvas ref={canvas} className="voice-wave" aria-hidden="true" />;
}
