import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import GroupForm from '../components/GroupForm';
import { formatINR, formatDate, capitalise, CATEGORY_ICONS, GROUP_ICONS } from '../utils/format';

export default function Dashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showGroupForm, setShowGroupForm] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [statsRes, groupsRes] = await Promise.all([api.get('/stats/dashboard'), api.get('/groups')]);
      setStats(statsRes.data.data);
      setGroups(groupsRes.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load your dashboard. Is the server running?'));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  async function createGroup(payload) {
    const res = await api.post('/groups', payload);
    setShowGroupForm(false);
    showToast('Group created');
    navigate(`/groups/${res.data.data._id}`);
  }

  if (loading) return <div className="page-loading">Loading your dashboard…</div>;
  if (error) return <div className="container"><div className="alert alert-error">{error}</div></div>;

  const maxCategory = Math.max(...(stats.categoryBreakdown.map((c) => c.totalPaise) || [1]), 1);
  const maxMonthly = Math.max(...stats.monthlySpend.map((m) => m.totalPaise), 1);

  return (
    <main className="container">
      <div className="page-head">
        <div>
          <h1>Hello, {user.name} 👋</h1>
          <p className="muted">Here is where your shared money stands.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowGroupForm(true)}>+ New group</button>
      </div>

      <section className="stat-grid">
        <div className="stat-card"><span className="stat-label">Total group spend</span><span className="stat-value">{formatINR(stats.totalSpentPaise)}</span><span className="stat-sub">{stats.expenseCount} expenses · {stats.groupCount} groups</span></div>
        <div className="stat-card stat-green"><span className="stat-label">You are owed</span><span className="stat-value">{formatINR(stats.youAreOwedPaise)}</span><span className="stat-sub">others should pay you</span></div>
        <div className="stat-card stat-red"><span className="stat-label">You owe</span><span className="stat-value">{formatINR(stats.youOwePaise)}</span><span className="stat-sub">you should pay others</span></div>
        <div className="stat-card"><span className="stat-label">Net position</span><span className="stat-value">{formatINR(stats.youAreOwedPaise - stats.youOwePaise)}</span><span className="stat-sub">{stats.youAreOwedPaise >= stats.youOwePaise ? 'overall in your favour' : 'overall you owe'}</span></div>
      </section>

      <section className="dashboard-grid">
        <div className="card">
          <h2>Spending by category</h2>
          {stats.categoryBreakdown.length === 0 && <p className="empty">No expenses yet. Create a group and add your first expense.</p>}
          {stats.categoryBreakdown.map((c) => (
            <div key={c.category} className="bar-row">
              <span className="bar-label">{CATEGORY_ICONS[c.category]} {capitalise(c.category)}</span>
              <div className="bar-track"><div className="bar-fill" style={{ width: `${(c.totalPaise / maxCategory) * 100}%` }} /></div>
              <span className="bar-value">{formatINR(c.totalPaise)}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <h2>Last 6 months</h2>
          <div className="monthly-chart">
            {stats.monthlySpend.map((m) => (
              <div key={`${m.year}-${m.month}`} className="monthly-col">
                <span className="monthly-value">{m.totalPaise ? formatINR(m.totalPaise) : ''}</span>
                <div className="monthly-bar-wrap">
                  <div className="monthly-bar" style={{ height: `${Math.max((m.totalPaise / maxMonthly) * 100, 2)}%` }} />
                </div>
                <span className="monthly-label">{m.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <h2 className="section-title">Your groups</h2>
        {groups.length === 0 ? (
          <div className="card empty">No groups yet. <button type="button" className="link-btn" onClick={() => setShowGroupForm(true)}>Create your first group</button> — a flat, hostel room or trip.</div>
        ) : (
          <div className="group-grid">
            {groups.map((g) => (
              <Link key={g._id} to={`/groups/${g._id}`} className="group-card">
                <div className="group-card-head"><span className="group-icon">{GROUP_ICONS[g.type]}</span><span className="badge">{capitalise(g.type)}</span></div>
                <h3>{g.name}</h3>
                <p className="muted">{g.description || 'No description'}</p>
                <div className="group-card-foot">
                  <span>{g.members.length} members</span>
                  <span>{g.expenseCount} expenses</span>
                  <strong>{formatINR(g.totalPaise)}</strong>
                </div>
                <div className="member-avatars">
                  {g.members.slice(0, 5).map((m) => <span key={m._id} className="avatar" title={m.name}>{m.name[0].toUpperCase()}</span>)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>Recent expenses</h2>
        {stats.recentExpenses.length === 0 && <p className="empty">Nothing here yet.</p>}
        {stats.recentExpenses.map((e) => (
          <div key={e._id} className="expense-row">
            <span className="expense-icon">{CATEGORY_ICONS[e.category]}</span>
            <div className="expense-main">
              <strong>{e.title}</strong>
              <span className="muted">{e.group?.name} · {formatDate(e.date)}</span>
            </div>
            <strong>{formatINR(e.amountPaise)}</strong>
          </div>
        ))}
      </section>

      {showGroupForm && (
        <Modal title="Create a group" onClose={() => setShowGroupForm(false)}>
          <GroupForm onSubmit={createGroup} onCancel={() => setShowGroupForm(false)} />
        </Modal>
      )}
    </main>
  );
}
