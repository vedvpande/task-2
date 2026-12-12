import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import data from './data.json';

// Fictional medicines only: this is a practice app.
export type Medicine = {
  id: number;
  name: string;
  dose: string;
  time: string;
  taken: boolean;
};

type Filter = 'all' | 'toTake' | 'taken';

export const STORAGE_KEY = 'medicine-reminders';
const DUPLICATE_MESSAGE = 'This medicine is already in the list at that time';

function isMedicine(value: unknown): value is Medicine {
  if (typeof value !== 'object' || value === null) return false;
  const m = value as Record<string, unknown>;
  return (
    typeof m.id === 'number' &&
    typeof m.name === 'string' &&
    typeof m.dose === 'string' &&
    typeof m.time === 'string' &&
    typeof m.taken === 'boolean'
  );
}

function loadMedicines(): Medicine[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.every(isMedicine)) return parsed;
    }
  } catch {
    // Broken or unavailable storage: fall back to the starting list.
  }
  return data.medicines.map((m) => ({ ...m, taken: false }));
}

export function sortByTime(list: Medicine[]): Medicine[] {
  return [...list].sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name));
}

// Deleted medicines can come back with Undo, so their ids stay reserved.
function newId(list: Medicine[], deleted: Medicine[]): number {
  const ids = [...list, ...deleted].map((m) => m.id);
  return ids.length === 0 ? 1 : Math.max(...ids) + 1;
}

export default function App() {
  const [medicines, setMedicines] = useState<Medicine[]>(() => sortByTime(loadMedicines()));
  const [filter, setFilter] = useState<Filter>('all');
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [time, setTime] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  // Most recently deleted medicine is last. Undo brings them back one at a time.
  const [deleted, setDeleted] = useState<Medicine[]>([]);
  const lastDeleted = deleted.length > 0 ? deleted[deleted.length - 1] : null;
  const [editingId, setEditingId] = useState<number | null>(null);

  const nameId = useId();
  const doseId = useId();
  const timeId = useId();

  // Keyboard users lose their place when the button they pressed disappears.
  // After a delete, move focus to Undo; after an undo, to the restored medicine.
  const undoRef = useRef<HTMLButtonElement>(null);
  const [focusUndo, setFocusUndo] = useState(false);
  const [focusMedicineId, setFocusMedicineId] = useState<number | null>(null);

  useEffect(() => {
    if (focusUndo) {
      undoRef.current?.focus();
      setFocusUndo(false);
    }
  }, [focusUndo]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(medicines));
    } catch {
      // Storage full or blocked: the app still works for this visit.
    }
  }, [medicines]);

  const takenCount = medicines.filter((m) => m.taken).length;
  const toTakeCount = medicines.length - takenCount;
  const visible = medicines.filter((m) =>
    filter === 'all' ? true : filter === 'taken' ? m.taken : !m.taken,
  );

  function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const found: string[] = [];
    if (trimmedName === '') found.push('Please enter a medicine name');
    if (time === '') found.push('Please choose a time');
    if (
      found.length === 0 &&
      medicines.some((m) => m.name.toLowerCase() === trimmedName.toLowerCase() && m.time === time)
    ) {
      found.push(DUPLICATE_MESSAGE);
    }
    setErrors(found);
    if (found.length > 0) return;

    const medicine: Medicine = {
      id: newId(medicines, deleted),
      name: trimmedName,
      dose: dose.trim(),
      time,
      taken: false,
    };
    setMedicines((list) => sortByTime([...list, medicine]));
    setName('');
    setDose('');
    setTime('');
  }

  function toggleTaken(id: number) {
    setMedicines((list) => list.map((m) => (m.id === id ? { ...m, taken: !m.taken } : m)));
  }

  function deleteMedicine(medicine: Medicine) {
    setMedicines((list) => list.filter((m) => m.id !== medicine.id));
    setDeleted((stack) => [...stack, medicine]);
    setFocusUndo(true);
    if (editingId === medicine.id) setEditingId(null);
  }

  function undoDelete() {
    if (!lastDeleted) return;
    const restored = lastDeleted;
    setMedicines((list) => sortByTime([...list, restored]));
    setDeleted((stack) => stack.slice(0, -1));
    // More to undo: focus stays on Undo. Last one: the Undo bar goes away.
    if (deleted.length === 1) setFocusMedicineId(restored.id);
  }

  function saveEdit(id: number, newDose: string, newTime: string): string | null {
    const edited = medicines.find((m) => m.id === id);
    if (
      edited &&
      medicines.some(
        (m) => m.id !== id && m.name.toLowerCase() === edited.name.toLowerCase() && m.time === newTime,
      )
    ) {
      return DUPLICATE_MESSAGE;
    }
    setMedicines((list) =>
      sortByTime(list.map((m) => (m.id === id ? { ...m, dose: newDose.trim(), time: newTime } : m))),
    );
    setEditingId(null);
    return null;
  }

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: `All (${medicines.length})` },
    { key: 'toTake', label: `To take (${toTakeCount})` },
    { key: 'taken', label: `Taken (${takenCount})` },
  ];

  const inputClass =
    'w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600';
  const buttonClass =
    'rounded-md px-3 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2';

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 py-8 text-slate-900">
      <h1 className="text-3xl font-bold">My Medicine Reminders</h1>
      <p className="mt-2 rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900">
        This is a practice app. It does not give medical advice.
      </p>

      <form onSubmit={handleAdd} noValidate className="mt-6 grid gap-3 rounded-lg border border-slate-300 bg-slate-50 p-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor={nameId} className="block text-sm font-medium">Medicine name</label>
          <input id={nameId} type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor={doseId} className="block text-sm font-medium">Dose</label>
          <input id={doseId} type="text" value={dose} onChange={(e) => setDose(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor={timeId} className="block text-sm font-medium">Time</label>
          <input id={timeId} type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputClass} />
        </div>
        <button type="submit" className={`${buttonClass} bg-blue-700 text-white hover:bg-blue-800`}>Add</button>
      </form>

      {errors.length > 0 && (
        <div role="alert" className="mt-3 space-y-1 text-sm font-medium text-red-700">
          {errors.map((error) => (
            <p key={error}>{error}</p>
          ))}
        </div>
      )}

      <section className="mt-6" aria-live="polite">
        <p className="text-lg font-semibold">{`${takenCount} of ${medicines.length} taken`}</p>
        {medicines.length > 0 && takenCount === medicines.length && (
          <p className="font-semibold text-green-800">All done for today!</p>
        )}
      </section>

      {lastDeleted && (
        <div role="status" className="mt-3 flex items-center gap-3 rounded-md bg-slate-100 px-3 py-2 text-sm">
          <span>{`Deleted ${lastDeleted.name}`}</span>
          <button ref={undoRef} type="button" onClick={undoDelete} className={`${buttonClass} bg-slate-700 text-white hover:bg-slate-800`}>
            Undo
          </button>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter medicines">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => {
              setFilter(f.key);
              setFocusMedicineId(null);
            }}
            className={`${buttonClass} border ${
              filter === f.key ? 'border-blue-700 bg-blue-700 text-white' : 'border-slate-400 bg-white text-slate-900 hover:bg-slate-100'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {medicines.length === 0 ? (
        <p className="mt-4 text-slate-700">No medicines yet</p>
      ) : visible.length === 0 ? (
        <p className="mt-4 text-slate-700">Nothing to show here</p>
      ) : null}

      <ul aria-label="Medicines" className="mt-4 space-y-2">
        {visible.map((m) => (
          <MedicineItem
            key={m.id}
            focusCheckbox={focusMedicineId === m.id}
            onFocused={() => setFocusMedicineId(null)}
            medicine={m}
            editing={editingId === m.id}
            onToggle={() => toggleTaken(m.id)}
            onDelete={() => deleteMedicine(m)}
            onEdit={() => setEditingId(m.id)}
            onCancelEdit={() => setEditingId(null)}
            onSave={(newDose, newTime) => saveEdit(m.id, newDose, newTime)}
            buttonClass={buttonClass}
            inputClass={inputClass}
          />
        ))}
      </ul>
    </main>
  );
}

type ItemProps = {
  focusCheckbox: boolean;
  onFocused: () => void;
  medicine: Medicine;
  editing: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  /** Returns an error message if the change is not allowed, otherwise null. */
  onSave: (dose: string, time: string) => string | null;
  buttonClass: string;
  inputClass: string;
};

function MedicineItem({ focusCheckbox, onFocused, medicine, editing, onToggle, onDelete, onEdit, onCancelEdit, onSave, buttonClass, inputClass }: ItemProps) {
  const [newDose, setNewDose] = useState(medicine.dose);
  const [newTime, setNewTime] = useState(medicine.time);
  const [error, setError] = useState('');
  const doseId = useId();
  const timeId = useId();
  const checkboxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusCheckbox) {
      checkboxRef.current?.focus();
      onFocused();
    }
  }, [focusCheckbox, onFocused]);

  function startEdit() {
    setNewDose(medicine.dose);
    setNewTime(medicine.time);
    setError('');
    onEdit();
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (newTime === '') {
      setError('Please choose a time');
      return;
    }
    const saveError = onSave(newDose, newTime);
    if (saveError) setError(saveError);
  }

  const text = [medicine.name, medicine.dose, medicine.time].filter((part) => part !== '').join(', ');

  return (
    <li className="rounded-lg border border-slate-300 bg-white p-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={checkboxRef}
          type="checkbox"
          checked={medicine.taken}
          onChange={onToggle}
          aria-label={`Taken: ${medicine.name}`}
          className="h-5 w-5 accent-blue-700"
        />
        <span
          className={`flex-1 ${medicine.taken ? 'text-slate-600 line-through' : ''}`}
          style={medicine.taken ? { textDecoration: 'line-through' } : undefined}
        >
          {text}
        </span>
        <button type="button" onClick={startEdit} aria-label={`Edit ${medicine.name}`} className={`${buttonClass} border border-slate-400 hover:bg-slate-100`}>
          Edit
        </button>
        <button type="button" onClick={onDelete} aria-label={`Delete ${medicine.name}`} className={`${buttonClass} border border-red-700 text-red-700 hover:bg-red-50`}>
          Delete
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} noValidate className="mt-3 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor={doseId} className="block text-sm font-medium">New dose</label>
            <input id={doseId} type="text" value={newDose} onChange={(e) => setNewDose(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor={timeId} className="block text-sm font-medium">New time</label>
            <input id={timeId} type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} className={inputClass} />
          </div>
          <button type="submit" className={`${buttonClass} bg-blue-700 text-white hover:bg-blue-800`}>Save</button>
          <button type="button" onClick={onCancelEdit} className={`${buttonClass} border border-slate-400 hover:bg-slate-100`}>Cancel</button>
          {error && <p role="alert" className="w-full text-sm font-medium text-red-700">{error}</p>}
        </form>
      )}
    </li>
  );
}
