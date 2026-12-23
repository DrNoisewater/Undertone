import type { AppStatus, UpdateStatus } from './types';

/** The update line in the tray menu. Null where updates are not supported. */
export function trayUpdateItem(status: UpdateStatus): { label: string; action?: 'check' | 'restart' } | null {
  switch (status.state) {
    case 'unsupported': return null;
    case 'checking': return { label: 'Checking for updates…' };
    case 'downloading': return { label: `Downloading ${status.version}…` };
    case 'ready': return { label: `Restart to update (${status.version})`, action: 'restart' };
    default: return { label: 'Check for updates', action: 'check' };
  }
}

/** What to tell someone who picked "Check for updates" in the tray, once there is an answer. A ready update has its own toast. */
export function trayCheckAnswer(status: UpdateStatus): { title: string; body: string } | null {
  switch (status.state) {
    case 'up-to-date': return { title: 'Undertone is up to date', body: `You have the latest version, ${status.currentVersion}.` };
    case 'downloading': return { title: `Downloading Undertone ${status.version}`, body: 'You can keep working. A message appears when it is ready.' };
    case 'error': return { title: 'Couldn’t check for updates', body: 'Check your internet connection, then try again.' };
    default: return null;
  }
}

/** How long the PC must be unused before an update installs by itself. */
export const AWAY_SECONDS = 5 * 60;

/**
 * Whether a downloaded update may install by itself now. Undertone lives in the tray and Windows does not
 * run its quit step at shutdown, so waiting for a quit alone could leave an update waiting forever.
 */
export function canInstallWhileAway(now: { update: UpdateStatus; status: AppStatus; windowOpen: boolean; secondsAway: number; triedVersion?: string }): boolean {
  return now.update.state === 'ready'
    // One try per version, so an installer that fails cannot restart Undertone over and over.
    && now.update.version !== now.triedVersion
    && ['idle', 'done', 'error'].includes(now.status.phase)
    // A recording that can still be retried is only in memory.
    && !now.status.canRetry
    && !now.windowOpen
    && now.secondsAway >= AWAY_SECONDS;
}
