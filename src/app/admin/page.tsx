'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import './admin.css';

type RsvpStatus = 'attending' | 'maybe' | 'declined';

interface RsvpEntry {
  id: string;
  name: string;
  contact: string;
  status: RsvpStatus;
  guestsCount: number;
  message: string;
  visitorId?: string;
  createdAt: string;
}

interface TrackEvent {
  id: string;
  type: string;
  visitorId: string;
  device: string;
  referrer: string;
  path: string;
  timestamp: string;
}

interface AnalyticsSummary {
  overview: {
    totalPageViews: number;
    uniqueVisitors: number;
    totalClicks: number;
    totalRsvps: number;
    attendingResponses: number;
    attendingGuests: number;
    maybeResponses: number;
    maybeGuests: number;
    declinedResponses: number;
  };
  eventCounts: Record<string, number>;
  deviceCounts: Record<string, number>;
  dailyActivity: { date: string; views: number; clicks: number }[];
  rsvps: RsvpEntry[];
  recentEvents: TrackEvent[];
}

const EVENT_LABELS: Record<string, string> = {
  page_view: 'Page Views',
  scratch_reveal: 'Date Scratch Reveals',
  music_play: 'Music Plays',
  map_click: 'Map / Directions Clicks',
  qr_click: 'QR Code Clicks',
  rsvp_submit: 'RSVP Submissions',
};

const PASSCODE_STORAGE_KEY = 'nikkah_admin_passcode';

export default function AdminPage() {
  const [passcode, setPasscode] = useState('');
  const [savedPasscode, setSavedPasscode] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<AnalyticsSummary | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RsvpStatus>('all');

  const fetchStats = useCallback(async (code: string) => {
    setLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/stats', {
        headers: { 'x-admin-passcode': code },
        cache: 'no-store',
      });
      if (res.status === 401) {
        setAuthError('Invalid passcode. Default passcode is nikkah2027.');
        setSavedPasscode(null);
        window.sessionStorage.removeItem(PASSCODE_STORAGE_KEY);
        return;
      }
      if (!res.ok) {
        setAuthError('Failed to load analytics.');
        return;
      }
      const json = (await res.json()) as AnalyticsSummary;
      setData(json);
      setSavedPasscode(code);
      window.sessionStorage.setItem(PASSCODE_STORAGE_KEY, code);
    } catch {
      setAuthError('Network error while loading analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const existing = window.sessionStorage.getItem(PASSCODE_STORAGE_KEY);
    if (existing) {
      fetchStats(existing);
    }
  }, [fetchStats]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcode.trim()) return;
    fetchStats(passcode.trim());
  };

  const handleLogout = () => {
    window.sessionStorage.removeItem(PASSCODE_STORAGE_KEY);
    setSavedPasscode(null);
    setData(null);
    setPasscode('');
  };

  const handleDeleteRsvp = async (id: string) => {
    if (!savedPasscode) return;
    const res = await fetch(`/api/admin/stats?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { 'x-admin-passcode': savedPasscode },
    });
    if (res.ok) {
      fetchStats(savedPasscode);
    }
  };

  const filteredRsvps = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.rsvps.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.contact.toLowerCase().includes(q) ||
        r.message.toLowerCase().includes(q)
      );
    });
  }, [data, search, statusFilter]);

  const exportCsv = () => {
    if (!data) return;
    const header = ['Name', 'Contact', 'Status', 'People Coming', 'Message', 'Submitted At'];
    const rows = data.rsvps.map((r) => [
      r.name,
      r.contact,
      r.status,
      String(r.guestsCount),
      r.message.replace(/\r?\n/g, ' '),
      r.createdAt,
    ]);
    const csv = [header, ...rows]
      .map((cols) => cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nikkah-rsvps.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!savedPasscode || !data) {
    return (
      <main className="admin-shell">
        <div className="admin-login-card">
          <div className="section-label">Host Dashboard</div>
          <h1>Admin Access</h1>
          <p>
            Enter the host passcode to view visitor clicks, guest RSVPs, and attendance counts.
            <br />
            <small>(Default: nikkah2027)</small>
          </p>
          <form className="admin-login-form" onSubmit={handleLogin}>
            <input
              type="password"
              className="admin-input"
              placeholder="Enter passcode"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              required
            />
            <button type="submit" className="admin-btn" disabled={loading}>
              {loading ? 'Unlocking...' : 'Open Dashboard'}
            </button>
            {authError && <div className="rsvp-feedback error">{authError}</div>}
          </form>
          <div style={{ marginTop: 18 }}>
            <Link href="/" className="admin-discrete-link" style={{ opacity: 0.8 }}>
              ← Back to Invitation
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const { overview, eventCounts, deviceCounts, dailyActivity, recentEvents } = data;
  const maxEventCount = Math.max(1, ...Object.values(eventCounts));
  const totalDevices = Math.max(
    1,
    Object.values(deviceCounts).reduce((acc, n) => acc + n, 0)
  );

  return (
    <main className="admin-shell">
      <header className="admin-header">
        <div>
          <div className="section-label">Farzeen &amp; Ameena · Nikkah</div>
          <h1>Invitation Analytics &amp; RSVPs</h1>
          <p className="admin-subtitle">
            Live tracking of invitation visits, button clicks, and confirmed guest headcount.
          </p>
        </div>
        <div className="admin-actions">
          <Link href="/" className="admin-btn secondary">
            View Invitation
          </Link>
          <button
            type="button"
            className="admin-btn secondary"
            onClick={() => fetchStats(savedPasscode)}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button type="button" className="admin-btn" onClick={exportCsv}>
            Export CSV
          </button>
          <button type="button" className="admin-btn secondary" onClick={handleLogout}>
            Lock
          </button>
        </div>
      </header>

      <section className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">People Planning to Come</div>
          <div className="kpi-value">{overview.attendingGuests}</div>
          <div className="kpi-meta">
            Across {overview.attendingResponses} confirmed{' '}
            {overview.attendingResponses === 1 ? 'response' : 'responses'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Invitation Views</div>
          <div className="kpi-value">{overview.totalPageViews}</div>
          <div className="kpi-meta">{overview.uniqueVisitors} unique visitors</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Total Interactions</div>
          <div className="kpi-value">{overview.totalClicks}</div>
          <div className="kpi-meta">
            Map: {eventCounts.map_click || 0} · QR: {eventCounts.qr_click || 0} · Scratch:{' '}
            {eventCounts.scratch_reveal || 0}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Maybe / Unable</div>
          <div className="kpi-value">
            {overview.maybeGuests} / {overview.declinedResponses}
          </div>
          <div className="kpi-meta">
            {overview.maybeResponses} maybe · {overview.declinedResponses} unable
          </div>
        </div>
      </section>

      <section className="admin-two-col">
        <div className="panel-card" style={{ marginBottom: 0 }}>
          <h2>Click &amp; Action Breakdown</h2>
          <div className="bar-list">
            {Object.entries(EVENT_LABELS).map(([key, label]) => {
              const count = eventCounts[key] || 0;
              const pct = Math.round((count / maxEventCount) * 100);
              return (
                <div className="bar-row" key={key}>
                  <div className="bar-row-top">
                    <span>{label}</span>
                    <strong>{count}</strong>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel-card" style={{ marginBottom: 0 }}>
          <h2>Visitor Devices &amp; Daily Trend</h2>
          <div className="bar-list" style={{ marginBottom: 20 }}>
            {(['Mobile', 'Desktop', 'Tablet'] as const).map((dev) => {
              const count = deviceCounts[dev] || 0;
              const pct = Math.round((count / totalDevices) * 100);
              return (
                <div className="bar-row" key={dev}>
                  <div className="bar-row-top">
                    <span>{dev}</span>
                    <strong>
                      {count} ({pct}%)
                    </strong>
                  </div>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <h3 style={{ fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-muted)', margin: '0 0 8px' }}>
            Recent Daily Activity
          </h3>
          {dailyActivity.length === 0 ? (
            <div className="empty-state" style={{ padding: 12 }}>
              No daily activity recorded yet.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Views</th>
                    <th>Clicks</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyActivity.map((day) => (
                    <tr key={day.date}>
                      <td>{day.date}</td>
                      <td>{day.views}</td>
                      <td>{day.clicks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section className="panel-card">
        <div className="toolbar">
          <h2 style={{ margin: 0 }}>Guest RSVPs ({filteredRsvps.length})</h2>
          <div className="filter-pills">
            {(['all', 'attending', 'maybe', 'declined'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={`filter-pill ${statusFilter === st ? 'is-active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'all' ? 'All' : st.charAt(0).toUpperCase() + st.slice(1)}
              </button>
            ))}
          </div>
          <input
            type="search"
            className="admin-input"
            style={{ maxWidth: 260 }}
            placeholder="Search name, contact, message..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filteredRsvps.length === 0 ? (
          <div className="empty-state">No RSVP entries match the current filter.</div>
        ) : (
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Guest Name</th>
                  <th>Contact</th>
                  <th>Status</th>
                  <th>People</th>
                  <th>Duas / Message</th>
                  <th>Submitted</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {filteredRsvps.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.name}</strong>
                    </td>
                    <td>{r.contact || '—'}</td>
                    <td>
                      <span className={`status-badge ${r.status}`}>{r.status}</span>
                    </td>
                    <td>{r.guestsCount}</td>
                    <td style={{ maxWidth: 280 }}>{r.message || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {new Date(r.createdAt).toLocaleString()}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="admin-btn danger-sm"
                        onClick={() => handleDeleteRsvp(r.id)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel-card">
        <h2>Recent Click &amp; Visit Log (Latest 100)</h2>
        {recentEvents.length === 0 ? (
          <div className="empty-state">No visitor events recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Device</th>
                  <th>Visitor ID</th>
                  <th>Referrer</th>
                </tr>
              </thead>
              <tbody>
                {recentEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {new Date(ev.timestamp).toLocaleString()}
                    </td>
                    <td>{EVENT_LABELS[ev.type] || ev.type}</td>
                    <td>{ev.device}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}>
                      {ev.visitorId.slice(0, 12)}
                    </td>
                    <td>{ev.referrer || 'Direct'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
