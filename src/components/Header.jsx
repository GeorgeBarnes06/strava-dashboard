import { useEffect, useRef, useState } from 'react';
import { formatRelative } from '../lib/units.js';

export default function Header({ athlete, isDemo, unit, onUnitChange, syncing, onSync, onLogout, onDisconnect }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (e) => {
      if (e.type === 'keydown' ? e.key === 'Escape' : !menuRef.current?.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menuOpen]);

  return (
    <header className="topbar">
      <div className="topbar-title">
        <span className="brand-mark brand-mark--small" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18">
            <path d="M3 17l5-6 4 4 7-9" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span>Run Performance Analyzer</span>
      </div>

      <div className="topbar-actions">
        <span className="sync-status" aria-live="polite">
          {isDemo ? 'Demo mode' : syncing ? 'Syncing with Strava…' : athlete.lastSyncedAt ? `Synced ${formatRelative(athlete.lastSyncedAt)}` : ''}
        </span>
        {!isDemo && (
          <button className="btn btn--ghost" onClick={onSync} disabled={syncing}>
            {syncing ? 'Syncing…' : 'Sync'}
          </button>
        )}

        <div className="segmented" role="group" aria-label="Units">
          {['km', 'mi'].map((u) => (
            <button key={u} className={unit === u ? 'is-selected' : ''} aria-pressed={unit === u} onClick={() => onUnitChange(u)}>
              {u}
            </button>
          ))}
        </div>

        <div className="menu" ref={menuRef}>
          <button
            className="avatar-btn"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
            title={`${athlete.firstName} ${athlete.lastName}`}
          >
            {athlete.profileImage && !athlete.profileImage.includes('avatar/athlete') ? (
              <img src={athlete.profileImage} alt="" />
            ) : (
              <span>{athlete.firstName?.[0]}</span>
            )}
          </button>
          {menuOpen && (
            <div className="menu-panel" role="menu">
              <div className="menu-header">
                {athlete.firstName} {athlete.lastName}
              </div>
              {!isDemo && (
              <a
                role="menuitem"
                href={`https://www.strava.com/athletes/${athlete.id}`}
                target="_blank"
                rel="noreferrer"
                className="menu-item"
              >
                View Strava profile
              </a>
              )}
              <button role="menuitem" className="menu-item" onClick={onLogout}>
                {isDemo ? 'Exit demo' : 'Sign out'}
              </button>
              {!isDemo && (
                <button role="menuitem" className="menu-item menu-item--danger" onClick={onDisconnect}>
                  Disconnect &amp; delete my data
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
