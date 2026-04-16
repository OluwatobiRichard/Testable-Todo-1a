

'use strict';

/* ------------------------------------------------------------------
   State
   ------------------------------------------------------------------ */
const state = {
  title:       'Design A Laning Page for Testable Todo Item Card',
  description: 'Audit the current onboarding screens, identify drop-off points, and deliver a revised wireframe with improved copy and a streamlined step count.',
  priority:    'High',
  status:      'In Progress',
  dueDate:     new Date('2026-04-18T18:00:00Z'),
  expanded:    false,
  editSnapshot: null,   // stores values before editing so Cancel can restore
};

/* Threshold for auto-collapse (characters) */
const COLLAPSE_THRESHOLD = 120;
const REFRESH_MS = 30_000;

/* ------------------------------------------------------------------
   DOM refs
   ------------------------------------------------------------------ */
const card              = document.getElementById('todo-card');
const cardView          = document.getElementById('card-view');
const editFormEl        = document.getElementById('edit-form');

// view mode
const checkbox          = document.getElementById('todo-complete');
const titleEl           = document.getElementById('todo-title-text');
const descEl            = document.getElementById('todo-description');
const priorityBadge     = document.getElementById('priority-badge');
const priorityText      = document.getElementById('priority-text');
const priorityIndicator = document.getElementById('priority-indicator');
const statusDisplay     = document.getElementById('status-display');
const statusSelect      = document.getElementById('status-control');
const overdueIndicator  = document.getElementById('overdue-indicator');
const timeRemainingEl   = document.getElementById('time-remaining');
const dueDateEl         = document.getElementById('due-date-display');
const expandToggle      = document.getElementById('expand-toggle');
const collapsibleSection= document.getElementById('collapsible-section');
const expandLabel       = expandToggle.querySelector('.expand-label');
const footerUpdated     = document.getElementById('footer-updated');
const editBtn           = document.querySelector('[data-testid="test-todo-edit-button"]');
const deleteBtn         = document.querySelector('[data-testid="test-todo-delete-button"]');

// edit form
const editTitleInput    = document.getElementById('test-todo-edit-title-input');
const editDescInput     = document.getElementById('test-todo-edit-description-input');
const editPrioritySelect= document.getElementById('test-todo-edit-priority-select');
const editDueDateInput  = document.getElementById('test-todo-edit-due-date-input');
const saveBtn           = document.getElementById('save-btn');
const cancelBtn         = document.getElementById('cancel-btn');

/* ------------------------------------------------------------------
   Guard: warn if any element is missing
   ------------------------------------------------------------------ */
const refs = {
  card, cardView, editFormEl, checkbox, titleEl, descEl, priorityBadge,
  priorityText, priorityIndicator, statusDisplay, statusSelect, overdueIndicator,
  timeRemainingEl, dueDateEl, expandToggle, collapsibleSection, expandLabel,
  footerUpdated, editBtn, deleteBtn,
  editTitleInput, editDescInput, editPrioritySelect, editDueDateInput,
  saveBtn, cancelBtn,
};
Object.entries(refs).forEach(([k, el]) => {
  if (!el) console.error(`[TodoCard] Missing element: ${k}`);
});

/* ------------------------------------------------------------------
   Helpers
   ------------------------------------------------------------------ */
function formatDate(d) {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function toInputDateValue(d) {
  return d.toISOString().split('T')[0];
}

/* ------------------------------------------------------------------
   Time remaining
   ------------------------------------------------------------------ */
function getTimeRemaining() {
  if (state.status === 'Done') {
    return { text: 'Completed', cls: 'time-remaining time-done' };
  }

  const now    = new Date();
  const diffMs = state.dueDate - now;

  if (Math.abs(diffMs) < 60_000) {
    return { text: 'Due now!', cls: 'time-remaining time-soon' };
  }

  const past = diffMs < 0;
  const abs   = Math.abs(diffMs);
  const mins  = Math.floor(abs / 60_000);
  const hrs   = Math.floor(abs / 3_600_000);
  const days  = Math.floor(abs / 86_400_000);

  let text;
  if (mins < 60)       text = `${mins} minute${mins !== 1 ? 's' : ''}`;
  else if (hrs < 24)   text = `${hrs} hour${hrs !== 1 ? 's' : ''}`;
  else if (days === 1) text = '1 day';
  else                 text = `${days} days`;

  if (past) {
    return { text: `Overdue by ${text}`, cls: 'time-remaining time-overdue' };
  }

  const soon = diffMs < 86_400_000 * 2; // within 2 days
  return {
    text: hrs < 24 && days === 0
      ? `Due in ${text}`
      : days === 1 ? 'Due tomorrow' : `Due in ${text}`,
    cls: soon ? 'time-remaining time-soon' : 'time-remaining time-ok',
  };
}

function updateTimeRemaining() {
  const { text, cls } = getTimeRemaining();
  timeRemainingEl.textContent = text;
  timeRemainingEl.className   = cls;
}

/* ------------------------------------------------------------------
   Overdue indicator
   ------------------------------------------------------------------ */
function updateOverdueIndicator() {
  const isOverdue = state.status !== 'Done' && new Date() > state.dueDate;
  if (isOverdue) {
    overdueIndicator.removeAttribute('hidden');
  } else {
    overdueIndicator.setAttribute('hidden', '');
  }
}

/* ------------------------------------------------------------------
   Priority visual
   ------------------------------------------------------------------ */
const PRIORITY_BADGE_CLASS = {
  High:   'badge priority-high',
  Medium: 'badge priority-medium',
  Low:    'badge priority-low',
};

const PRIORITY_CARD_CLASS = {
  High:   'priority-high',
  Medium: 'priority-medium',
  Low:    'priority-low',
};

function applyPriority(p) {
  priorityBadge.className = PRIORITY_BADGE_CLASS[p] || PRIORITY_BADGE_CLASS.High;
  priorityBadge.setAttribute('aria-label', `Priority: ${p}`);
  priorityText.textContent = p;

  // card-level class for indicator strip and border
  card.classList.remove('priority-high', 'priority-medium', 'priority-low');
  card.classList.add(PRIORITY_CARD_CLASS[p]);
}

/* ------------------------------------------------------------------
   Status visual + logic
   ------------------------------------------------------------------ */
const STATUS_CLASS = {
  'Pending':     'status-badge status-pending',
  'In Progress': 'status-badge status-inprogress',
  'Done':        'status-badge status-done',
};

function applyStatus(s) {
  statusDisplay.textContent = s;
  statusDisplay.className   = STATUS_CLASS[s] || STATUS_CLASS['Pending'];
  statusDisplay.setAttribute('aria-label', `Status: ${s}`);
  statusSelect.value = s;

  const isDone = s === 'Done';

  // Sync checkbox
  checkbox.checked = isDone;

  // Card-level done class
  card.classList.toggle('is-done', isDone);

  // Time remaining freeze
  updateTimeRemaining();
  updateOverdueIndicator();
}

/* ------------------------------------------------------------------
   Expand / Collapse
   ------------------------------------------------------------------ */
function initExpandCollapse() {
  const shouldCollapse = state.description.length > COLLAPSE_THRESHOLD;

  if (!shouldCollapse) {
    expandToggle.setAttribute('hidden', '');
    collapsibleSection.classList.add('expanded');
    collapsibleSection.classList.remove('collapsed');
    expandToggle.setAttribute('aria-expanded', 'true');
    return;
  }

  expandToggle.removeAttribute('hidden');
  setExpanded(state.expanded);
}

function setExpanded(expanded) {
  state.expanded = expanded;
  collapsibleSection.classList.toggle('expanded', expanded);
  collapsibleSection.classList.toggle('collapsed', !expanded);
  expandToggle.setAttribute('aria-expanded', String(expanded));
  expandLabel.textContent = expanded ? 'Show less' : 'Show more';
}

function toggleExpand() {
  setExpanded(!state.expanded);
}

/* ------------------------------------------------------------------
   Render (full re-paint of view mode from state)
   ------------------------------------------------------------------ */
function render() {
  titleEl.textContent   = state.title;
  descEl.textContent    = state.description;

  dueDateEl.textContent = `Due ${formatDate(state.dueDate)}`;
  dueDateEl.setAttribute('datetime', state.dueDate.toISOString());

  applyPriority(state.priority);
  applyStatus(state.status);
  initExpandCollapse();
  updateTimeRemaining();
  updateOverdueIndicator();
}

/* ------------------------------------------------------------------
   Edit mode
   ------------------------------------------------------------------ */
function openEditMode() {
  // Snapshot current state for Cancel
  state.editSnapshot = { ...state };

  // Pre-fill form
  editTitleInput.value      = state.title;
  editDescInput.value       = state.description;
  editPrioritySelect.value  = state.priority;
  editDueDateInput.value    = toInputDateValue(state.dueDate);

  // Swap panels
  cardView.setAttribute('hidden', '');
  editFormEl.removeAttribute('hidden');

  // Focus first field
  editTitleInput.focus();
  console.log('edit clicked');
}

function closeEditMode(restoreSnapshot) {
  if (restoreSnapshot && state.editSnapshot) {
    Object.assign(state, state.editSnapshot);
  }
  state.editSnapshot = null;

  // Swap panels
  editFormEl.setAttribute('hidden', '');
  cardView.removeAttribute('hidden');

  // Return focus to Edit button
  editBtn.focus();

  // Re-render with (possibly restored) state
  render();
}

function saveEdits() {
  const newTitle = editTitleInput.value.trim();

  if (!newTitle) {
    editTitleInput.classList.add('error');
    editTitleInput.focus();
    return;
  }

  editTitleInput.classList.remove('error');

  const newDueDateRaw = editDueDateInput.value;
  const newDueDate    = newDueDateRaw
    ? new Date(newDueDateRaw + 'T18:00:00Z')
    : state.dueDate;

  state.title       = newTitle;
  state.description = editDescInput.value.trim() || state.description;
  state.priority    = editPrioritySelect.value;
  state.dueDate     = newDueDate;
  // reset expand when description changes
  state.expanded    = false;

  footerUpdated.textContent = `Edited ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;

  closeEditMode(false);
  console.log('Saved:', state);
}

/* ------------------------------------------------------------------
   Checkbox
   ------------------------------------------------------------------ */
function handleCheckboxChange() {
  const isDone = checkbox.checked;
  state.status = isDone ? 'Done' : 'Pending';
  applyStatus(state.status);

  if (isDone) {
    footerUpdated.textContent = 'Completed just now';
  } else {
    footerUpdated.textContent = '';
  }
}

/* ------------------------------------------------------------------
   Status dropdown
   ------------------------------------------------------------------ */
function handleStatusChange() {
  state.status = statusSelect.value;
  applyStatus(state.status);

  if (state.status !== 'Done') {
    footerUpdated.textContent = '';
  } else {
    footerUpdated.textContent = 'Completed just now';
  }
}

/* ------------------------------------------------------------------
   Delete
   ------------------------------------------------------------------ */
function handleDelete() {
  const confirmed = window.confirm('Delete this task? This cannot be undone.');
  if (confirmed) {
    card.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
    card.style.opacity    = '0';
    card.style.transform  = 'scale(0.97) translateY(8px)';
    setTimeout(() => card.remove(), 320);
    console.log('Task deleted.');
  } else {
    console.log('Delete cancelled.');
  }
}

/* ------------------------------------------------------------------
   Keyboard: Escape closes edit mode
   ------------------------------------------------------------------ */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !editFormEl.hasAttribute('hidden')) {
    closeEditMode(true);
  }
});

/* ------------------------------------------------------------------
   Event listeners
   ------------------------------------------------------------------ */
checkbox.addEventListener('change',    handleCheckboxChange);
statusSelect.addEventListener('change', handleStatusChange);
editBtn.addEventListener('click',      openEditMode);
deleteBtn.addEventListener('click',    handleDelete);
expandToggle.addEventListener('click', toggleExpand);
saveBtn.addEventListener('click',      saveEdits);
cancelBtn.addEventListener('click',    () => closeEditMode(true));

/* ------------------------------------------------------------------
   Init
   ------------------------------------------------------------------ */
applyPriority(state.priority);   // set card indicator class on load
render();

// Live refresh
setInterval(() => {
  updateTimeRemaining();
  updateOverdueIndicator();
}, REFRESH_MS);
