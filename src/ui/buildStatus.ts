export function createBuildStatus() {
  const status = document.querySelector<HTMLElement>('#saveStatus')!;
  const notice = document.querySelector<HTMLElement>('#buildNotice')!;
  let saving = false;

  return {
    isSaving: () => saving,
    setSaving(value: boolean) {
      saving = value;
      if (value) status.textContent = 'Saving…';
    },
    update(label: string) {
      if (!saving) status.textContent = label;
    },
    showNotice(text = '', isError = false) {
      notice.hidden = !text;
      notice.textContent = text;
      notice.dataset.error = String(isError);
    },
  };
}

export function createBuildNavigation(onGrid: () => void, onHistory: (step: 'undo' | 'redo') => void) {
  const undo = document.querySelector<HTMLButtonElement>('#undoBtn')!;
  const redo = document.querySelector<HTMLButtonElement>('#redoBtn')!;
  const grid = document.querySelector<HTMLButtonElement>('#gridToggle')!;
  grid.onclick = onGrid;
  undo.onclick = () => onHistory('undo');
  redo.onclick = () => onHistory('redo');
  return (gridOn: boolean, canUndo: boolean, canRedo: boolean) => {
    undo.disabled = !canUndo;
    redo.disabled = !canRedo;
    grid.textContent = gridOn ? 'Grid: On' : 'Grid: Off';
    grid.setAttribute('aria-pressed', String(gridOn));
  };
}
