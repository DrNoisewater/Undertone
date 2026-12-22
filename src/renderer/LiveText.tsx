import { memo, useLayoutEffect, useMemo, useRef } from 'react';

import { liveText } from '../shared/live-text';

const Word = memo(function Word({ text, delay, spoken }: { text: string; delay: number; spoken?: boolean }) {
  // The delay only matters when the word first appears; later changes must not restart it.
  const first = useRef(delay);
  return <><span className={spoken ? 'spoken' : 'written'} style={{ animationDelay: `${first.current}ms` }}>{text}</span>{' '}</>;
});

/** The dictation inside the overlay: spoken words wait dimmed, and light up as the rewrite reaches them. */
export function LiveText({ spoken, written }: { spoken: string; written: string }) {
  const view = useMemo(() => liveText(spoken, written), [spoken, written]);
  const shown = useRef(0);
  const lines = useRef<HTMLParagraphElement>(null);
  const already = shown.current;

  useLayoutEffect(() => {
    shown.current = view.written.length;
    const text = lines.current;
    if (!text) return;
    // Keep the line being written in view, with the line before it above.
    const newest = text.children[Math.max(0, view.written.length - 1)] as HTMLElement | undefined;
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
    text.style.transform = `translateY(${-Math.max(0, (newest?.offsetTop ?? 0) - lineHeight)}px)`;
  }, [view]);

  return <div className="live-text"><p ref={lines}>
    {view.written.map((word, i) => <Word key={`w${i}`} text={word} delay={Math.min(Math.max(0, i - already), 20) * 16} />)}
    {view.ahead.map((word, i) => <Word key={`s${view.from + i}`} text={word} delay={i * 16} spoken />)}
  </p></div>;
}
