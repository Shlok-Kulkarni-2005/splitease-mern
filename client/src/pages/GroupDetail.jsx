import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import ExpenseForm from '../components/ExpenseForm';
import SettlementForm from '../components/SettlementForm';
import { formatINR, formatDate, capitalise, CATEGORIES, CATEGORY_ICONS, GROUP_ICONS } from '../utils/format';

export default function GroupDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [balanceData, setBalanceData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('-date');
  const [modal, setModal] = useState(null); // 'expense' | 'settlement' | 'member'
  const [editingExpense, setEditingExpense] = useState(null);
  const [settlementPrefill, setSettlementPrefill] = useState(null);
  const [newMemberName, setNewMemberName] = useState('');

  const load = useCallback(async () => {
    try {
      const params = { sort };
      if (search) params.search = search;
      if (category) params.category = category;
      const [groupRes, expensesRes, settlementsRes, balancesRes] = await Promise.all([
        api.get(`/groups/${id}`),
        api.get(`/groups/${id}/expenses`, { params }),
        api.get(`/groups/${id}/settlements`),
        api.get(`/groups/${id}/balances`),
      ]);
      setGroup(groupRes.data.data);
      setExpenses(expensesRes.data.data);
      setSettlements(settlementsRes.data.data);
      setBalanceData(balancesRes.data.data);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'Could not load this group.'));
    } finally {
      setLoading(false);
    }
  }, [id, search, category, sort]);

  useEffect(() => { load(); }, [load]);

  const memberName = (memberId) => group?.members.find((m) => String(m._id) === String(memberId))?.name || 'Unknown';

  async function saveExpense(payload) {
    if (editingExpense) {
      await api.put(`/groups/${id}/expenses/${editingExpense._id}`, payload);
      showToast('Expense updated');
    } else {
      await api.post(`/groups/${id}/expenses`, payload);
      showToast('Expense added');
    }
    setModal(null);
    setEditingExpense(null);
    await load();
  }

  async function deleteExpense(expense) {
    if (!window.confirm(`Delete "${expense.title}" (${formatINR(expense.amountPaise)})? Balances will change.`)) return;
    try {
      await api.delete(`/groups/${id}/expenses/${expense._id}`);
      showToast('Expense deleted');
      await load();
    } catch (err) { showToast(getErrorMessage(err), 'error'); }
  }

  async function saveSettlement(payload) {
    await api.post(`/groups/${id}/settlements`, payload);
    showToast('Settlement recorded — balances updated');
    setModal(null);
    setSettlementPrefill(null);
    await load();
  }

  async function deleteSettlement(settlement) {
    if (!window.confirm('Delete this settlement? Balances will change.')) return;
    try {
      await api.delete(`/groups/${id}/settlements/${settlement._id}`);
      showToast('Settlement deleted');
      await load();
    } catch (err) { showToast(getErrorMessage(err), 'error'); }
  }

  async function addMember(e) {
    e.preventDefault();
    try {
      await api.post(`/groups/${id}/members`, { name: newMemberName.trim() });
      showToast(`${newMemberName.trim()} added to the group`);
      setNewMemberName('');
      setModal(null);
      await load();
    } catch (err) { showToast(getErrorMessage(err), 'error'); }
  }

  async function removeMember(member) {
    if (!window.confirm(`Remove ${member.name} from this group?`)) return;
    try {
      await api.delete(`/groups/${id}/members/${member._id}`);
      showToast(`${member.name} removed`);
      await load();
    } catch (err) { showToast(getErrorMessage(err), 'error'); }
  }

  async function deleteGroup() {
    if (!window.confirm(`Delete "${group.name}" and all its expenses? This cannot be undone.`)) return;
    try {
      await api.delete(`/groups/${id}`);
      showToast('Group deleted');
      navigate('/');
    } catch (err) { showToast(getErrorMessage(err), 'error'); }
  }

  if (loading) return <div className="page-loading">Loading group…</div>;
  if (error) return <div className="container"><div className="alert alert-error">{error}</div><Link to="/">← Back to dashboard</Link></div>;
  if (!group) return null;

  const allSettled = balanceData && balanceData.suggestions.length === 0;

  return (
    <main className="container">
      <Link to="/" className="back-link">← Dashboard</Link>
      <div className="page-head">
        <div>
          <h1>{GROUP_ICONS[group.type]} {group.name}</h1>
          <p className="muted">{group.description} · {group.members.length} members · Total spent <strong>{formatINR(balanceData?.totalSpentPaise)}</strong></p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-ghost" onClick={() => { setSettlementPrefill(null); setModal('settlement'); }}>Record settlement</button>
          <button type="button" className="btn btn-primary" onClick={() => { setEditingExpense(null); setModal('expense'); }}>+ Add expense</button>
        </div>
      </div>

      <section className="group-grid-2">
        <div className="card">
          <h2>Balances</h2>
          {balanceData?.balances.map((b) => (
            <div key={b.memberId} className="balance-row">
              <span className="avatar">{b.name[0].toUpperCase()}</span>
              <span className="balance-name">{b.name}{b.isOwner ? ' (you)' : ''}</span>
              {b.balancePaise > 0 && <span className="balance-owed">gets back {formatINR(b.balancePaise)}</span>}
              {b.balancePaise < 0 && <span className="balance-owes">owes {formatINR(-b.balancePaise)}</span>}
              {b.balancePaise === 0 && <span className="balance-settled">settled ✓</span>}
            </div>
          ))}
          <div className="members-foot">
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setModal('member')}>+ Add member</button>
            {group.members.filter((m) => !m.isOwner).map((m) => (
              <button key={m._id} type="button" className="btn btn-ghost btn-small btn-danger-ghost" onClick={() => removeMember(m)}>
                Remove {m.name.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="card settle-card">
          <h2>⚡ Smart settlements</h2>
          <p className="muted small">The fewest payments needed to settle everyone — computed by matching the largest debtor with the largest creditor.</p>
          {allSettled && <p className="all-settled">🎉 Everyone is settled up. Nothing to pay!</p>}
          {balanceData?.suggestions.map((s, i) => (
            <div key={i} className="suggestion-row">
              <span><strong>{s.fromName}</strong> pays <strong>{s.toName}</strong></span>
              <strong className="suggestion-amount">{formatINR(s.amountPaise)}</strong>
              <button type="button" className="btn btn-primary btn-small"
                onClick={() => { setSettlementPrefill(s); setModal('settlement'); }}>Settle</button>
            </div>
          ))}
          {settlements.length > 0 && (
            <>
              <h3 className="sub-title">Recorded settlements</h3>
              {settlements.map((s) => (
                <div key={s._id} className="settlement-row">
                  <span>{memberName(s.fromMember)} → {memberName(s.toMember)} · {formatDate(s.date)}{s.note ? ` · ${s.note}` : ''}</span>
                  <span><strong>{formatINR(s.amountPaise)}</strong>
                    <button type="button" className="icon-btn" title="Delete settlement" onClick={() => deleteSettlement(s)}>🗑</button>
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      </section>

      <section className="card">
        <div className="expenses-head">
          <h2>Expenses</h2>
          <div className="filters">
            <input placeholder="Search expenses…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{capitalise(c)}</option>)}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="-date">Newest first</option>
              <option value="date">Oldest first</option>
              <option value="-amount">Highest amount</option>
              <option value="amount">Lowest amount</option>
            </select>
          </div>
        </div>
        {expenses.length === 0 && <p className="empty">No expenses match. Add the first one with “+ Add expense”.</p>}
        {expenses.map((e) => (
          <div key={e._id} className="expense-row">
            <span className="expense-icon">{CATEGORY_ICONS[e.category]}</span>
            <div className="expense-main">
              <strong>{e.title}</strong>
              <span className="muted">
                {memberName(e.paidBy)} paid · {formatDate(e.date)} · {capitalise(e.category)} · {e.splitType} split
                {e.note ? ` · ${e.note}` : ''}
              </span>
              <span className="muted small">
                {e.splits.map((s) => `${memberName(s.memberId)} ${formatINR(s.amountPaise)}`).join(' · ')}
              </span>
            </div>
            <strong>{formatINR(e.amountPaise)}</strong>
            <div className="row-actions">
              <button type="button" className="icon-btn" title="Edit" onClick={() => { setEditingExpense(e); setModal('expense'); }}>✏️</button>
              <button type="button" className="icon-btn" title="Delete" onClick={() => deleteExpense(e)}>🗑</button>
            </div>
          </div>
        ))}
      </section>

      <div className="danger-zone">
        <button type="button" className="btn btn-ghost btn-danger-ghost" onClick={deleteGroup}>Delete this group</button>
      </div>

      {modal === 'expense' && (
        <Modal title={editingExpense ? 'Edit expense' : 'Add expense'} onClose={() => { setModal(null); setEditingExpense(null); }}>
          <ExpenseForm members={group.members} initialExpense={editingExpense}
            onSubmit={saveExpense} onCancel={() => { setModal(null); setEditingExpense(null); }} />
        </Modal>
      )}
      {modal === 'settlement' && (
        <Modal title="Record a settlement" onClose={() => setModal(null)}>
          <SettlementForm members={group.members} prefill={settlementPrefill}
            onSubmit={saveSettlement} onCancel={() => setModal(null)} />
        </Modal>
      )}
      {modal === 'member' && (
        <Modal title="Add a member" onClose={() => setModal(null)}>
          <form className="form" onSubmit={addMember}>
            <label>Name<input value={newMemberName} onChange={(e) => setNewMemberName(e.target.value)} placeholder="e.g. Priya Nair" required /></label>
            <p className="muted small">Members do not need a SplitEase account — you track expenses for the whole group.</p>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Add member</button>
            </div>
          </form>
        </Modal>
      )}
    </main>
  );
}
