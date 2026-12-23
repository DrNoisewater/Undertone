import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { app, Notification } from 'electron';
import electronUpdater from 'electron-updater';

import { trayCheckAnswer } from '../shared/update-menu';
import { UpdateTracker } from '../shared/update-tracker';
import type { UpdateStatus } from '../shared/types';

// electron-updater is CommonJS; its named exports are not visible to ESM imports.
const { autoUpdater } = electronUpdater;

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 30_000;

let tracker: UpdateTracker | null = null;
let answerTrayCheck = false;

const errorMessage = (error: unknown) => String((error as Error)?.message ?? error);

/**
 * Checks GitHub Releases for a newer installer, downloads it in the background,
 * and installs it when the PC is not in use (installWhileAway) or when Undertone quits. Only runs in the installed Windows app.
 * onStatus feeds the in-app update status; a single toast is shown when an update is ready.
 */
export function startAutoUpdates(onStatus: (status: UpdateStatus) => void, onToastClick: () => void): void {
  const supported = app.isPackaged && process.platform === 'win32';
  tracker = new UpdateTracker(app.getVersion(), supported, status => {
    onStatus(status);
    if (!answerTrayCheck || status.state === 'checking') return;
    answerTrayCheck = false;
    const answer = trayCheckAnswer(status);
    if (answer && Notification.isSupported()) new Notification(answer).show();
  }, version => {
    if (!Notification.isSupported()) return;
    const toast = new Notification({
      title: `Undertone ${version} is ready`,
      body: 'It installs by itself while you are away from your PC, or right-click the tray icon and choose "Restart to update".',
    });
    toast.on('click', onToastClick);
    toast.show();
  });
  if (!supported) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('checking-for-update', () => tracker?.checking());
  autoUpdater.on('update-available', info => tracker?.available(info.version));
  autoUpdater.on('download-progress', progress => tracker?.progress(progress.percent));
  autoUpdater.on('update-not-available', () => tracker?.notAvailable());
  autoUpdater.on('update-downloaded', info => tracker?.downloaded(info.version));
  autoUpdater.on('error', error => {
    console.error('[undertone:update]', errorMessage(error));
    tracker?.failed(errorMessage(error));
  });

  setTimeout(() => { checkForUpdates(); }, FIRST_CHECK_DELAY_MS);
  setInterval(() => { checkForUpdates(); }, CHECK_INTERVAL_MS).unref();
}

export function getUpdateStatus(): UpdateStatus {
  return tracker?.get() ?? { state: 'unsupported', currentVersion: app.getVersion() };
}

/** Starts a check unless one is already running, an update is ready, or updates are unsupported. */
export function checkForUpdates(): UpdateStatus {
  if (!tracker?.canCheck()) return getUpdateStatus();
  tracker.checking();
  autoUpdater.checkForUpdates().catch(error => {
    console.error('[undertone:update]', errorMessage(error));
    tracker?.failed(errorMessage(error));
  });
  return getUpdateStatus();
}

/** "Check for updates" in the tray: the menu closes at once, so the answer comes as a toast. */
export function checkForUpdatesFromTray(): void {
  answerTrayCheck = true;
  checkForUpdates();
}

const attemptPath = () => path.join(app.getPath('userData'), 'update-attempt.json');
let triedVersion: string | undefined;

/** The version Undertone last tried to install by itself, if that has not worked. */
export function getTriedVersion(): string | undefined { return triedVersion; }

/** Call once at startup. True when Undertone has just updated itself, so it should come back in the tray without a window. */
export function finishedUpdatingWhileAway(): boolean {
  try { triedVersion = (JSON.parse(readFileSync(attemptPath(), 'utf8')) as { version?: string }).version; }
  catch { return false; /* No update was attempted. */ }
  if (triedVersion !== app.getVersion()) return false;
  triedVersion = undefined;
  try { rmSync(attemptPath(), { force: true }); } catch { /* A leftover record of the running version is harmless. */ }
  return process.argv.includes('--updated');
}

/** Installs the downloaded update and starts the new version in the tray. */
export function installWhileAway(): void {
  triedVersion = tracker?.get().version;
  // Without this record a failed install could repeat, so do not start if it cannot be saved.
  try { writeFileSync(attemptPath(), JSON.stringify({ version: triedVersion })); }
  catch (error) { console.error('[undertone:update]', errorMessage(error)); return; }
  restartToUpdate();
}

export function restartToUpdate(): void {
  if (tracker?.get().state !== 'ready') return;
  // Silent install, then relaunch the new version.
  autoUpdater.quitAndInstall(true, true);
}
