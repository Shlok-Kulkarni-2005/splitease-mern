import { useMemo, useState } from 'react';
import { CATEGORIES, capitalise, formatINR } from '../utils/format';
import { getErrorMessage } from '../services/api';

/**
 * Add/edit expense form with a LIVE split preview.
 * The preview mirrors the server logic in balanceService.js (integer
 * paise, remainder distribution); the server always recomputes and
 * validates the final splits, so the client can never cheat the maths.
 */
/**
 * Pure split-preview calculation (extracted from the component so the
 * maths is readable and testable on its own). Returns { memberId: paise }.
 * Mirrors the server logic; the server still recomputes and validates.
 */
function computeSplitPreview(splitType, members, splitState, totalPaise) {
  const result = {};
  if (splitType === 'equal') {
    const included = members.filter((m) => splitState[m._id]?.included);
    if (included.length && totalPaise > 0) {
      const base = Math.floor(totalPaise / included.length);
      const remainder = totalPaise - base * included.length;
      included.forEach((m, i) => { result[m._id] = base + (i < remainder ? 1 : 0); });
    }
  } else if (splitType === 'exact') {
    members.forEach((m) => {
      const value = parseFloat(splitState[m._id]?.exact);
      if (!Number.isNaN(value) && value > 0) result[m._id] = Math.round(value * 100);
    });
  } else {
    members.forEach((m) => {
      const pct = parseFloat(splitState[m._id]?.percentage);
      if (!Number.isNaN(pct) && pct > 0) result[m._id] = Math.round((totalPaise * pct) / 100);
    });
  }
  return result;
}

export default function ExpenseForm({ members, initialExpense, onSubmit, onCancel }) {
  const today = new Date().toISOString().slice(0, 10);
  const [title, setTitle] = useState(initialExpense?.title || '');
  const [amount, setAmount] = useState(initialExpense ? initialExpense.amountPaise / 100 : '');
  const [category, setCategory] = useState(initialExpense?.category || 'food');
  const [date, setDate] = useState(initialExpense ? initialExpense.date.slice(0, 10) : today);
  const [paidBy, setPaidBy] = useState(initialExpense?.paidBy || members[0]?._id || '');
  const [splitType, setSplitType] = useState(initialExpense?.splitType || 'equal');
  const [note, setNote] = useState(initialExpense?.note || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Per-member split inputs: included (equal), exact amount ₹, percentage.
  const [splitState, setSplitState] = useState(() => {
    const state = {};
    members.forEach((m) => {
      const existing = initialExpense?.splits.find((s) => String(s.memberId) === String(m._id));
      state[m._id] = {
        included: initialExpense ? Boolean(existing) : true,
        exact: existing ? existing.amountPaise / 100 : '',
        percentage: existing?.percentage ?? '',
      };
    });
    return state;
  });

  const totalPaise = Math.round((parseFloat(amount) || 0) * 100);

  // Live preview of each member's share in paise.
  const preview = useMemo(
    () => computeSplitPreview(splitType, members, splitState, totalPaise),
    [splitType, splitState, members, totalPaise],
  );

  const previewTotal = Object.values(preview).reduce((s, v) => s + v, 0);
  const percentageTotal = members.reduce((s, m) => s + (parseFloat(splitState[m._id]?.percentage) || 0), 0);
  const splitIsValid = totalPaise > 0 && (
    splitType === 'equal' ? Object.keys(preview).length > 0
      : splitType === 'exact' ? previewTotal === totalPaise
        : Math.abs(percentageTotal - 100) < 0.01
  );

  function updateSplit(memberId, field, value) {
    setSplitState((prev) => ({ ...prev, [memberId]: { ...prev[memberId], [field]: value } }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!title.trim()) return setError('Title is required.');
    if (totalPaise <= 0) return setError('Amount must be greater than zero.');
    if (!splitIsValid) {
      return setError(splitType === 'exact'
        ? `Exact splits must add up to ${formatINR(totalPaise)} (currently ${formatINR(previewTotal)}).`
        : splitType === 'percentage'
          ? `Percentages must add up to 100% (currently ${percentageTotal}%).`
          : 'Select at least one member to split with.');
    }
    const payload = {
      title: title.trim(), amountPaise: totalPaise, category, date,
      paidBy, splitType, note: note.trim(),
    };
    if (splitType === 'equal') {
      payload.memberIds = members.filter((m) => splitState[m._id]?.included).map((m) => m._id);
    } else if (splitType === 'exact') {
      payload.splits = Object.entries(preview).map(([memberId, amountPaise]) => ({ memberId, amountPaise }));
    } else {
      payload.splits = members
        .filter((m) => parseFloat(splitState[m._id]?.percentage) > 0)
        .map((m) => ({ memberId: m._id, percentage: parseFloat(splitState[m._id].percentage) }));
    }
    setSaving(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
    return undefined;
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      {error && <div className="alert alert-error">{error}</div>}
      <label>Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Monthly groceries" required />
      </label>
      <div className="form-row">
        <label>Amount (₹)
          <input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" required />
        </label>
        <label>Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{capitalise(c)}</option>)}
          </select>
        </label>
      </div>
      <div className="form-row">
        <label>Paid by
          <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {members.map((m) => <option key={m._id} value={m._id}>{m.name}{m.isOwner ? ' (you)' : ''}</option>)}
          </select>
        </label>
        <label>Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>

      <fieldset className="split-box">
        <legend>How to split?</legend>
        <div className="segmented">
          {['equal', 'exact', 'percentage'].map((type) => (
            <button key={type} type="button" className={splitType === type ? 'segmented-active' : ''}
              onClick={() => setSplitType(type)}>{capitalise(type)}</button>
          ))}
        </div>
        <div className="split-rows">
          {members.map((m) => (
            <div key={m._id} className="split-row">
              {splitType === 'equal' ? (
                <label className="split-check">
                  <input type="checkbox" checked={Boolean(splitState[m._id]?.included)}
                    onChange={(e) => updateSplit(m._id, 'included', e.target.checked)} />
                  {m.name}
                </label>
              ) : <span className="split-name">{m.name}</span>}
              {splitType === 'exact' && (
                <input type="number" min="0" step="0.01" placeholder="₹0.00" className="split-input"
                  value={splitState[m._id]?.exact ?? ''} onChange={(e) => updateSplit(m._id, 'exact', e.target.value)} />
              )}
              {splitType === 'percentage' && (
                <input type="number" min="0" max="100" step="0.01" placeholder="0%" className="split-input"
                  value={splitState[m._id]?.percentage ?? ''} onChange={(e) => updateSplit(m._id, 'percentage', e.target.value)} />
              )}
              <span className="split-preview">{preview[m._id] !== undefined ? formatINR(preview[m._id]) : '—'}</span>
            </div>
          ))}
        </div>
        <div className={`split-total ${splitIsValid ? 'split-ok' : 'split-bad'}`}>
          {splitType === 'percentage'
            ? `Percentages: ${percentageTotal}% of 100%`
            : `Split total: ${formatINR(previewTotal)} of ${formatINR(totalPaise)}`}
          {splitIsValid && totalPaise > 0 ? ' ✓' : ''}
        </div>
      </fieldset>

      <label>Note (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything to remember?" />
      </label>
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving…' : initialExpense ? 'Save changes' : 'Add expense'}
        </button>
      </div>
    </form>
  );
}
