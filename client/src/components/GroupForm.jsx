import { useState } from 'react';
import { GROUP_TYPES, capitalise } from '../utils/format';
import { getErrorMessage } from '../services/api';

export default function GroupForm({ onSubmit, onCancel }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('flat');
  const [description, setDescription] = useState('');
  const [memberNames, setMemberNames] = useState(['', '', '']);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError('Group name is required.');
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim(), type, description: description.trim(),
        members: memberNames.filter((n) => n.trim()).map((n) => ({ name: n.trim() })),
      });
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
    }
    return undefined;
  }

  return (
    <form onSubmit={handleSubmit} className="form">
      {error && <div className="alert alert-error">{error}</div>}
      <label>Group name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Flat 4B Roommates" required /></label>
      <div className="form-row">
        <label>Type
          <select value={type} onChange={(e) => setType(e.target.value)}>
            {GROUP_TYPES.map((t) => <option key={t} value={t}>{capitalise(t)}</option>)}
          </select>
        </label>
        <label>Description<input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional" /></label>
      </div>
      <fieldset className="split-box">
        <legend>Members (you are added automatically)</legend>
        {memberNames.map((memberName, i) => (
          <input key={i} value={memberName} placeholder={`Member ${i + 1} name`}
            onChange={(e) => setMemberNames(memberNames.map((n, j) => (j === i ? e.target.value : n)))} />
        ))}
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setMemberNames([...memberNames, ''])}>+ Add another member</button>
      </fieldset>
      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Creating…' : 'Create group'}</button>
      </div>
    </form>
  );
}
