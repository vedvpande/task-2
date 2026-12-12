import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import App, { STORAGE_KEY } from './App';

function itemTexts() {
  const list = screen.getByRole('list', { name: 'Medicines' });
  return within(list)
    .queryAllByRole('listitem')
    .map((li) => li.textContent ?? '');
}

async function addMedicine(user: ReturnType<typeof userEvent.setup>, name: string, dose: string, time: string) {
  if (name) await user.type(screen.getByLabelText('Medicine name'), name);
  if (dose) await user.type(screen.getByLabelText('Dose'), dose);
  if (time) await user.type(screen.getByLabelText('Time'), time);
  await user.click(screen.getByRole('button', { name: 'Add' }));
}

beforeEach(() => {
  localStorage.clear();
});

describe('My Medicine Reminders', () => {
  it('shows the heading and disclaimer', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'My Medicine Reminders' })).toBeInTheDocument();
    expect(screen.getByText('This is a practice app. It does not give medical advice.')).toBeInTheDocument();
  });

  it('shows the starting list sorted by time', () => {
    render(<App />);
    const texts = itemTexts();
    expect(texts).toHaveLength(4);
    expect(texts[0]).toContain('Allergy syrup, 5 ml, 08:00');
    expect(texts[1]).toContain('Eye drops, 2 drops, 09:30');
    expect(texts[2]).toContain('Vitamin D, 1 tablet, 12:00');
    expect(texts[3]).toContain('Iron tablet, 1 tablet, 20:00');
  });

  it('adds a medicine in time order and clears the inputs', async () => {
    const user = userEvent.setup();
    render(<App />);
    await addMedicine(user, 'Fish oil', '1 capsule', '10:15');
    const texts = itemTexts();
    expect(texts).toHaveLength(5);
    expect(texts[2]).toContain('Fish oil, 1 capsule, 10:15');
    expect(screen.getByLabelText('Medicine name')).toHaveValue('');
    expect(screen.getByLabelText('Dose')).toHaveValue('');
    expect(screen.getByLabelText('Time')).toHaveValue('');
  });

  it('rejects an empty name and keeps the inputs', async () => {
    const user = userEvent.setup();
    render(<App />);
    await addMedicine(user, '', '1 tablet', '07:00');
    expect(screen.getByText('Please enter a medicine name')).toBeInTheDocument();
    expect(itemTexts()).toHaveLength(4);
    expect(screen.getByLabelText('Dose')).toHaveValue('1 tablet');
    expect(screen.getByLabelText('Time')).toHaveValue('07:00');
  });

  it('rejects an empty time', async () => {
    const user = userEvent.setup();
    render(<App />);
    await addMedicine(user, 'Zinc', '1 tablet', '');
    expect(screen.getByText('Please choose a time')).toBeInTheDocument();
    expect(itemTexts()).toHaveLength(4);
    expect(screen.getByLabelText('Medicine name')).toHaveValue('Zinc');
  });

  it('rejects a duplicate name at the same time, ignoring case', async () => {
    const user = userEvent.setup();
    render(<App />);
    await addMedicine(user, 'vitamin d', '2 tablets', '12:00');
    expect(screen.getByText('This medicine is already in the list at that time')).toBeInTheDocument();
    expect(itemTexts()).toHaveLength(4);
    expect(screen.getByLabelText('Medicine name')).toHaveValue('vitamin d');
  });

  it('allows the same name at a different time', async () => {
    const user = userEvent.setup();
    render(<App />);
    await addMedicine(user, 'Vitamin D', '1 tablet', '18:00');
    expect(itemTexts()).toHaveLength(5);
  });

  it('marks a medicine taken, crosses it out and updates progress', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText('0 of 4 taken')).toBeInTheDocument();
    const box = screen.getByLabelText('Taken: Vitamin D');
    await user.click(box);
    expect(box).toBeChecked();
    expect(screen.getByText('1 of 4 taken')).toBeInTheDocument();
    expect(screen.getByText('Vitamin D, 1 tablet, 12:00')).toHaveStyle({ textDecoration: 'line-through' });
    expect(screen.queryByText('All done for today!')).not.toBeInTheDocument();
  });

  it('shows "All done for today!" when every medicine is taken', async () => {
    const user = userEvent.setup();
    render(<App />);
    for (const n of ['Vitamin D', 'Allergy syrup', 'Iron tablet', 'Eye drops']) {
      await user.click(screen.getByLabelText(`Taken: ${n}`));
    }
    expect(screen.getByText('4 of 4 taken')).toBeInTheDocument();
    expect(screen.getByText('All done for today!')).toBeInTheDocument();
  });

  it('deletes and undoes, restoring time order', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Delete Eye drops' }));
    expect(itemTexts()).toHaveLength(3);
    expect(screen.getByText('Deleted Eye drops')).toBeInTheDocument();
    expect(screen.getByText('0 of 3 taken')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    const texts = itemTexts();
    expect(texts).toHaveLength(4);
    expect(texts[1]).toContain('Eye drops');
    expect(screen.queryByText('Deleted Eye drops')).not.toBeInTheDocument();
  });

  it('undoes several deletes, most recent first', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Delete Eye drops' }));
    await user.click(screen.getByRole('button', { name: 'Delete Iron tablet' }));
    expect(itemTexts()).toHaveLength(2);
    expect(screen.getByText('Deleted Iron tablet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(itemTexts()).toHaveLength(3);
    expect(screen.getByText('Deleted Eye drops')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    const texts = itemTexts();
    expect(texts).toHaveLength(4);
    expect(texts[1]).toContain('Eye drops');
    expect(texts[3]).toContain('Iron tablet');
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('keeps keyboard focus in place after delete and undo', async () => {
    const user = userEvent.setup();
    render(<App />);
    screen.getByRole('button', { name: 'Delete Eye drops' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Deleted Eye drops')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(itemTexts()).toHaveLength(4);
    expect(screen.getByLabelText('Taken: Eye drops')).toHaveFocus();
  });

  it('keeps focus on Undo while there are more deletes to undo', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Delete Eye drops' }));
    await user.click(screen.getByRole('button', { name: 'Delete Iron tablet' }));
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(screen.getByText('Deleted Eye drops')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(itemTexts()).toHaveLength(4);
    expect(screen.getByLabelText('Taken: Eye drops')).toHaveFocus();
  });

  it('shows "No medicines yet" when the list is empty', async () => {
    const user = userEvent.setup();
    render(<App />);
    for (const n of ['Vitamin D', 'Allergy syrup', 'Iron tablet', 'Eye drops']) {
      await user.click(screen.getByRole('button', { name: `Delete ${n}` }));
    }
    expect(screen.getByText('No medicines yet')).toBeInTheDocument();
    expect(screen.queryByText('All done for today!')).not.toBeInTheDocument();
    expect(screen.queryByText('Nothing to show here')).not.toBeInTheDocument();
  });

  it('filters with counts and aria-pressed', async () => {
    const user = userEvent.setup();
    render(<App />);
    const all = screen.getByRole('button', { name: 'All (4)' });
    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'To take (4)' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Taken (0)' })).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('button', { name: 'Taken (0)' }));
    expect(screen.getByText('Nothing to show here')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Taken (0)' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'All (4)' })).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('button', { name: 'All (4)' }));
    await user.click(screen.getByLabelText('Taken: Iron tablet'));
    expect(screen.getByRole('button', { name: 'To take (3)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Taken (1)' }));
    expect(itemTexts()).toHaveLength(1);
    expect(itemTexts()[0]).toContain('Iron tablet');
    await user.click(screen.getByRole('button', { name: 'To take (3)' }));
    expect(itemTexts()).toHaveLength(3);
  });

  it('edits dose and time and keeps the list sorted', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Edit Iron tablet' }));
    const newDose = screen.getByLabelText('New dose');
    const newTime = screen.getByLabelText('New time');
    expect(newDose).toHaveValue('1 tablet');
    expect(newTime).toHaveValue('20:00');
    await user.clear(newDose);
    await user.type(newDose, '2 tablets');
    await user.clear(newTime);
    await user.type(newTime, '07:00');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const texts = itemTexts();
    expect(texts[0]).toContain('Iron tablet, 2 tablets, 07:00');
    expect(screen.queryByLabelText('New dose')).not.toBeInTheDocument();
  });

  it('refuses an edit that makes a duplicate name and time', async () => {
    const user = userEvent.setup();
    render(<App />);
    await addMedicine(user, 'vitamin d', '2 tablets', '18:00');
    await user.click(screen.getByRole('button', { name: 'Edit vitamin d' }));
    const newTime = screen.getByLabelText('New time');
    await user.clear(newTime);
    await user.type(newTime, '12:00');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('This medicine is already in the list at that time')).toBeInTheDocument();
    expect(screen.getByLabelText('New time')).toHaveValue('12:00');
    expect(itemTexts().some((t) => t.includes('vitamin d, 2 tablets, 18:00'))).toBe(true);
  });

  it('allows changing only the dose without calling it a duplicate of itself', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Edit Vitamin D' }));
    const newDose = screen.getByLabelText('New dose');
    await user.clear(newDose);
    await user.type(newDose, '2 tablets');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.queryByText('This medicine is already in the list at that time')).not.toBeInTheDocument();
    expect(itemTexts().some((t) => t.includes('Vitamin D, 2 tablets, 12:00'))).toBe(true);
  });

  it('remembers changes across reloads', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await addMedicine(user, 'Fish oil', '1 capsule', '10:15');
    await user.click(screen.getByLabelText('Taken: Vitamin D'));
    await user.click(screen.getByRole('button', { name: 'Delete Eye drops' }));
    unmount();

    render(<App />);
    const texts = itemTexts();
    expect(texts).toHaveLength(4);
    expect(texts.some((t) => t.includes('Fish oil'))).toBe(true);
    expect(texts.some((t) => t.includes('Eye drops'))).toBe(false);
    expect(screen.getByLabelText('Taken: Vitamin D')).toBeChecked();
    expect(screen.getByText('1 of 4 taken')).toBeInTheDocument();
  });

  it('falls back to data.json when storage is broken', () => {
    localStorage.setItem(STORAGE_KEY, 'not json');
    render(<App />);
    expect(itemTexts()).toHaveLength(4);
  });
});
