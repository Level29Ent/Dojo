import { useCallback, useEffect, useState, useRef } from 'react';
import { GameHud } from './hud';
import { applyAction } from './actions';
import { loadSave, saveProfile, SAVE_KEY, type SaveStorage } from './saves';
import type { DojoEvent } from './net';
import { installMobileLifecycle } from './mobile-lifecycle';
import { MobileInfoDialog, OrientationNotice } from './mobile-info';
import { ScreenBoundary } from './error-boundary';
import { clearMatch } from './match-save';
import type { Profile } from './economy';
import './mobile.css';
import './upgrade.css';

function browserStorage(): SaveStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function App() {
  const [loaded] = useState(() => loadSave(browserStorage(), Date.now()));
  const [profile, setProfile] = useState(loaded.profile);
  const [saveError, setSaveError] = useState('');
  const canSave = loaded.canSave;
  const [retry, setRetry] = useState(0);
  const [conflict, setConflict] = useState(false);
  const conflictRef = useRef(false);

  // Cross-tab synchronization listener
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      const storage = browserStorage();
      if (storage && event.storageArea === storage && (event.key === SAVE_KEY || event.key === null)) {
        conflictRef.current = true;
        setConflict(true);
        setSaveError(
          'Another tab changed this save. Automatic writes stopped. Export this session, then reload to use the other tab’s save.'
        );
      }
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);

  // Automatic saving on state changes
  useEffect(() => {
    if (!canSave || conflictRef.current) return;
    setSaveError(saveProfile(browserStorage(), profile) ?? '');
  }, [profile, retry, canSave]);

  // Action dispatcher with deterministic time/randomness guarantees
  const dispatch = useCallback((event: DojoEvent) => {
    event.message.send((kind, raw) => {
      // Read time/randomness outside React's updater so a replay stays deterministic.
      const now = Date.now();
      const random = (kind === 'openBox' || kind === 'academy') ? Math.random() : 0;
      setProfile(previous => applyAction(previous, kind, raw, now, random));
    });
  }, []);

  // Save exporter
  const exportSave = () => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'dojo-progress.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const board = [{ id: 'local', name: profile.name || 'You (this device)', rp: profile.rp, wins: profile.stats.won, losses: Math.max(0, profile.stats.played - profile.stats.won) }];
  const warning = saveError || loaded.warning;
  useEffect(() => installMobileLifecycle(), []);
  useEffect(() => {
    const refresh = () => dispatch({ type: 'dojo.send', message: { send: s => s('refreshDay', {}) } });
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener('dojo:foreground', refresh);
    const imported = (event: Event) => {
      if (conflictRef.current || !canSave) return;
      const next = (event as CustomEvent<Profile>).detail;
      clearMatch();
      setProfile(next);
    };
    document.addEventListener('dojo:import-save', imported);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('dojo:foreground', refresh);
      document.removeEventListener('dojo:import-save', imported);
    };
  }, [dispatch, canSave]);

  return (
    <>
      <ScreenBoundary name="Game" onRecover={() => window.location.reload()}>
      <GameHud
        dispatch={dispatch}
        profileData={JSON.stringify(profile)}
        boardData={JSON.stringify(board)}
        boardId="local"
      />
      </ScreenBoundary>

      <MobileInfoDialog />
      <OrientationNotice />

      {/* Warning/Error Banner */}
      {warning && (
        <aside
          role="status"
          aria-label="Save status"
          style={{
            position: 'fixed',
            top: "max(8px, env(safe-area-inset-top, 0px))",
            left: "max(8px, env(safe-area-inset-left, 0px))",
            right: "max(8px, env(safe-area-inset-right, 0px))",
            zIndex: 1000,
            padding: 12,
            borderRadius: 8,
            background: '#392014',
            color: '#fff5d5',
            border: '2px solid #e9b34c',
            font: '14px/1.4 system-ui',
            maxHeight: '35dvh',
            overflow: 'auto',
          }}
        >
          <div>{warning}</div>
          {canSave && saveError && !conflict && (
            <button type="button" onClick={() => setRetry(n => n + 1)} style={{ margin: '8px 8px 0 0', minHeight: 44 }}>
              RETRY SAVE
            </button>
          )}
          {conflict && <button type="button" onClick={() => window.location.reload()} style={{ margin: '8px 8px 0 0', minHeight: 44 }}>RELOAD SAVED PROGRESS</button>}
          <button type="button" onClick={exportSave} style={{ marginTop: 8, minHeight: 44 }}>
            EXPORT THIS SESSION
          </button>
        </aside>
      )}
    </>
  );
}


