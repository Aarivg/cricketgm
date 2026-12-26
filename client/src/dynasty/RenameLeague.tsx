import { useState } from 'react';
import { Dialog } from '../ui.tsx';

export function RenameLeague({ name, onSave }: {
  name: string;
  onSave: (name: string) => Promise<void> | boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const next = draft?.trim() ?? '';
  const disabled = saving || !next || next === name;
  return <>
    <button className="btn btn-line" aria-label={'Rename ' + name} onClick={() => {
      setError('');
      setDraft(name);
    }}>Rename</button>
    {draft !== null && <Dialog title="Rename league" onClose={() => !saving && setDraft(null)}>
      <form onSubmit={async e => {
        e.preventDefault();
        if (disabled) return;
        setSaving(true);
        try {
          if (await onSave(next) === false) setError('Unable to rename this league. Check the save status and try again.');
          else setDraft(null);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to save the new league name.');
        } finally {
          setSaving(false);
        }
      }}>
        <label className="field"><span>League name</span>
          <input autoFocus required maxLength={40} value={draft} disabled={saving}
            onFocus={e => e.currentTarget.select()} onChange={e => setDraft(e.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="row">
          <button type="submit" className="btn btn-main" disabled={disabled}>Save name</button>
          <button type="button" className="btn btn-line" disabled={saving} onClick={() => setDraft(null)}>Cancel</button>
        </div>
      </form>
    </Dialog>}
  </>;
}
