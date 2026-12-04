import { useState } from 'react';
import { Cpu, LogOut, X } from 'lucide-react';
import { TactileButton } from './TactileButton';
import { API_BASE } from '../utils/api';
import './ProfileModal.css';

export function ProfileModal({
  user,
  hwInfo,
  inputLabel,
  onRecheckTiming,
  onClose,
  onUserUpdated,
  onLogout,
}) {
  const [name, setName] = useState(user?.name || '');
  const [handle, setHandle] = useState(user?.handle || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/profile`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, handle }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update profile.');
        return;
      }
      onUserUpdated?.(data.user);
      onClose?.();
    } catch {
      setError('Network error while saving profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit profile">
      <div className="pm-modal-card">
        <div className="pm-modal-header">
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>Profile</h2>
          <button type="button" className="pm-modal-close" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>

        <div className="pm-modal-avatar-row">
          {user?.avatar ? (
            <img src={user.avatar} alt="" className="pm-modal-avatar" />
          ) : (
            <div className="pm-modal-avatar">{(user?.name || 'P').charAt(0).toUpperCase()}</div>
          )}
          <div>
            <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              {user?.email || 'Signed in'}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Avatar synced from Google (read-only)
            </div>
          </div>
        </div>

        {hwInfo && (
          <div className="pm-mobile-hw">
            <div className="pm-mobile-hw-info">
              <div className="pm-mobile-hw-row">
                <Cpu size={14} />
                <span>{hwInfo.hz}Hz · {inputLabel}</span>
              </div>
              <span className="pm-mobile-hw-meta">{hwInfo.frameMs} ms frame</span>
            </div>
            <TactileButton
              type="button"
              variant="secondary"
              onPress={onRecheckTiming}
              style={{ padding: '6px 10px', fontSize: '0.76rem', minHeight: '34px' }}
            >
              Recheck
            </TactileButton>
          </div>
        )}

        <form className="pm-modal-form" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="profile-name" style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
              Display Name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              maxLength={40}
              className="pm-modal-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="profile-handle" style={{ display: 'block', fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
              Leaderboard Handle
            </label>
            <input
              id="profile-handle"
              type="text"
              required
              maxLength={20}
              className="pm-modal-input"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
            />
          </div>

          {error && (
            <p style={{ margin: 0, color: 'var(--accent-vermilion)', fontSize: '0.82rem' }}>
              {error}
            </p>
          )}

          <div className="pm-modal-footer">
            <TactileButton
              type="button"
              variant="glass"
              onPress={onLogout}
              style={{ padding: '8px 12px', fontSize: '0.82rem' }}
            >
              <LogOut size={14} />
              Sign out
            </TactileButton>

            <div style={{ display: 'flex', gap: '8px' }}>
              <TactileButton
                type="button"
                variant="secondary"
                onPress={onClose}
                style={{ padding: '8px 14px', fontSize: '0.84rem' }}
              >
                Cancel
              </TactileButton>
              <TactileButton
                type="submit"
                variant="primary"
                disabled={saving}
                style={{ padding: '8px 16px', fontSize: '0.84rem' }}
              >
                {saving ? 'Saving...' : 'Save'}
              </TactileButton>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

