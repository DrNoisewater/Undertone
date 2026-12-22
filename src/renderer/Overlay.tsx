import { useEffect, useState } from 'react';

import { Mark } from './App';
import { LiveText } from './LiveText';
import { RecordingClock } from './RecordingClock';
import { VoiceWave } from './VoiceWave';
import type { AppStatus } from '../shared/types';
import './overlay.css';

function subtitle(status: AppStatus, hint: string): string {
  switch (status.phase) {
    case 'listening': return hint;
    case 'transcribing': return 'Turning speech into text…';
    case 'rewriting': return 'Shaping your words…';
    case 'pasting': return 'Sending your text…';
    case 'done': return !status.preview ? 'All set' : status.title === 'Pasted' || status.title === 'Paste sent' ? 'Text ready' : 'Ctrl+V to paste';
    case 'error': return 'Open Undertone for details';
    default: return 'Private dictation';
  }
}

/** The floating dictation card. */
export function Overlay({ status, level, hint }: { status: AppStatus; level: number; hint: string }) {
  const { phase } = status;
  const [written, setWritten] = useState('');
  useEffect(() => window.openWhisp.onRewriteProgress(setWritten), []);
  useEffect(() => { if (phase !== 'rewriting') setWritten(''); }, [phase]);

  const finished = phase === 'pasting' || phase === 'done';
  const text = phase === 'rewriting' || finished ? status.preview : undefined;
  const working = phase === 'transcribing' || phase === 'rewriting' || phase === 'pasting';

  return <div className={'overlay ' + phase + (text ? ' has-text' : '')}>
    <div className="overlay-glow" />
    <div className="overlay-card">
      <div className="overlay-head">
        <div className="overlay-mark">{phase === 'done'
          ? <svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path className="tick" pathLength="1" d="M10 21l7 7 14-16" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          : <Mark />}</div>
        <div className="overlay-label" key={phase} role="status">
          <strong><span>{status.title}</span>{phase === 'listening' && <RecordingClock startedAt={status.recordingStartedAt} compact />}</strong>
          <small>{subtitle(status, hint)}</small>
        </div>
        <VoiceWave level={level} mode={phase === 'listening' ? 'voice' : working ? 'working' : 'still'} />
      </div>
      <div className="overlay-text"><div>{text && <LiveText spoken={finished ? '' : text} written={finished ? text : written} />}</div></div>
    </div>
  </div>;
}
