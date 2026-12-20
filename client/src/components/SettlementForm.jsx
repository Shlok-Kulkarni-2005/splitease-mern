import { useState } from 'react';
import { getErrorMessage } from '../services/api';

/** Record a payment between two members. `prefill` comes from a
 *  simplified-settlement suggestion ("Settle" button). */
export default function SettlementForm({ members, prefill, onSubmit, onCancel }) {
  const [fromMember, setFromMember] = useState(prefill?.from || members[0]?._id || '');
  const [toMember, setToMember] = useState(prefill?.to || members[1]?._id || '');
  const [amount, setAmount] = useState(prefill ? prefill.amountPaise / 100 : '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const amountPaise = Math.round((parseFloat(amount) || 0) * 100);
    if (fromMember === toMember) return setError('A member cannot settle with themselves.');
    if (amountPaise <= 0) return setError('Amount must be greater than zero.');
    setSaving(true);
    try {
      await onSubmit({ fromMember, toMember, amountPaise, date, note: note.trim() });
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
    return undefined;
  }

  const memberOptions = members.map((m) => <option key={m._id} value={m._id}>{m.name}{m.isOwner ? ' (you)' : ''}</option>);
  return (
    <form onSubmit={handleSubmit} className="form">
      {error && <div className="alert alert-error">{error}</div>}
      <div className="form-row">
        <label>From (payer)<select value={fromMember} onChange={(e) => setFromMember(e.target.value)}>{memberOptions}</select></label>
        <label>To (receiver)<select value={toMember} onChange={(e) => setToMember(e.target.value)}>{memberOptions}</select></label>
      </div>
      <div className="form-row">
        <label>Amount (₹)<input type="number" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
        <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      <label>Note (optional)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. UPI" /></label>
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Record settlement'}</button>
      </div>
    </form>
  );
}
