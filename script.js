const STORAGE_KEY = 'laDolceVitaDB';

const today = new Date();
const todayStr = formatDate(today);

const defaultDatabase = {
  version: 1,
  settings: {
    activeScreen: 'week',
    selectedWeekStart: getMonday(todayStr),
    selectedYear: today.getFullYear(),
    weekTaskFilter: 'all',
    yearTaskFilter: 'all'
  },
  habitsConfig: [
    { id: 'h1', name: 'Вода', createdAt: '2026-01-01', deletedAt: null },
    { id: 'h2', name: 'Ккал', createdAt: '2026-01-01', deletedAt: null },
    { id: 'h3', name: 'Шаги', createdAt: '2026-01-01', deletedAt: null }
  ],
  recurringTasks: [],
  days: {},
  months: {}
};

const dayNames = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
const dayNamesCapitalized = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const monthNames = [
  'январь', 'февраль', 'март', 'апрель', 'май', 'июнь',
  'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'
];

const quotesArray = [
  { it: 'Il dolce far niente', ru: 'сладкое умение ничего не делать' },
  { it: 'Chi va piano, va sano e va lontano', ru: 'кто идет спокойно, идет верно и далеко' },
  { it: 'La calma e la virtu dei forti', ru: 'спокойствие - добродетель сильных' },
  { it: 'Ogni giorno ha il suo sole', ru: 'у каждого дня есть свое солнце' },
  { it: 'La vita e fatta di piccoli piaceri', ru: 'жизнь состоит из маленьких радостей' },
  { it: 'Meglio tardi che mai', ru: 'лучше поздно, чем никогда' },
  { it: 'A tavola non si invecchia', ru: 'за столом не стареют' },
  { it: 'Sogni d oro e caffe forte', ru: 'золотые сны и крепкий кофе' }
];

let db;
let editingTask = null;
let currentQuoteIndex = 0;

const screens = {
  week: document.getElementById('view-week'),
  year: document.getElementById('view-year')
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadData() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return migrateData(clone(defaultDatabase));

  try {
    const parsed = JSON.parse(raw);
    return migrateData({
      ...clone(defaultDatabase),
      ...parsed,
      settings: { ...clone(defaultDatabase.settings), ...(parsed.settings || {}) },
      habitsConfig: parsed.habitsConfig || clone(defaultDatabase.habitsConfig),
      recurringTasks: parsed.recurringTasks || [],
      days: parsed.days || {},
      months: parsed.months || {}
    });
  } catch (error) {
    console.warn('Не удалось прочитать сохраненные данные', error);
    return migrateData(clone(defaultDatabase));
  }
}

function migrateData(data) {
  data.version = 1;
  data.settings.weekTaskFilter = data.settings.weekTaskFilter || 'all';
  data.settings.yearTaskFilter = data.settings.yearTaskFilter || 'all';
  data.settings.activeScreen = data.settings.activeScreen === 'year' ? 'year' : 'week';
  data.settings.selectedWeekStart = getMonday(data.settings.selectedWeekStart || todayStr);
  data.settings.selectedYear = Number(data.settings.selectedYear) || today.getFullYear();
  data.habitsConfig = data.habitsConfig.map((habit) => ({
    ...habit,
    id: habit.id || uniqueId('habit'),
    name: String(habit.name || 'Привычка').slice(0, 40),
    createdAt: habit.createdAt || '2026-01-01',
    deletedAt: habit.deletedAt || null
  }));
  data.recurringTasks = (data.recurringTasks || []).map((task) => ({
    id: task.id || uniqueId('r'),
    text: String(task.text || '').slice(0, 80),
    weekday: Math.min(6, Math.max(0, Number(task.weekday) || 0)),
    createdAt: task.createdAt || todayStr,
    startDate: task.startDate || task.createdAt || todayStr,
    endDate: task.endDate || null,
    deletedAt: task.deletedAt || null,
    skippedDates: Array.isArray(task.skippedDates) ? task.skippedDates : []
  }));

  Object.entries(data.days).forEach(([dateStr, day]) => {
    day.tasks = (day.tasks || []).map((task) => normalizeTask(task, 'day', dateStr));
    day.habitsStatus = day.habitsStatus || {};
    if (typeof day.approvatoLocked !== 'boolean') day.approvatoLocked = false;
  });

  Object.entries(data.months).forEach(([monthKey, month]) => {
    month.tasks = (month.tasks || []).map((task) => normalizeTask(task, 'month', monthKey));
  });

  return data;
}

function normalizeTask(task, scope, ownerKey) {
  const fallbackDate = scope === 'month' ? `${ownerKey}-01` : ownerKey;
  const createdAt = task.createdAt || fallbackDate || todayStr;
  const updatedAt = task.updatedAt || createdAt;
  const completed = Boolean(task.completed);

  return {
    id: task.id || uniqueId('task'),
    text: String(task.text || '').slice(0, 80),
    completed,
    createdAt,
    updatedAt,
    completedAt: completed ? (task.completedAt || updatedAt) : null,
    ...(task.recurringId ? { recurringId: task.recurringId } : {}),
    ...(scope === 'day' ? { movedFrom: task.movedFrom || null } : {})
  };
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDate(dateStr) {
  return new Date(`${dateStr}T00:00:00`);
}

function addDays(dateStr, days) {
  const date = parseDate(dateStr);
  date.setDate(date.getDate() + days);
  return formatDate(date);
}

function getMonday(dateStr) {
  const date = parseDate(dateStr);
  const day = date.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  date.setDate(date.getDate() + offset);
  return formatDate(date);
}

function getWeekDates(weekStartStr) {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStartStr, index));
}

function formatDateDisplay(dateStr) {
  const date = parseDate(dateStr);
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getISOWeekNumber(dateStr) {
  const date = parseDate(dateStr);
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
}

function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = value;
  return div.innerHTML;
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, '&quot;');
}

function activeHabits() {
  return db.habitsConfig.filter((habit) => !habit.deletedAt);
}

function activeRecurringTasks() {
  return db.recurringTasks.filter((task) => !task.deletedAt);
}

function isRecurringTaskActiveOnDate(rule, dateStr) {
  return rule.startDate <= dateStr && (!rule.endDate || rule.endDate >= dateStr);
}

function habitsForDate(dateStr) {
  return db.habitsConfig.filter((habit) => (
    habit.createdAt <= dateStr && (!habit.deletedAt || habit.deletedAt > dateStr)
  ));
}

function getDayData(dateStr) {
  if (!db.days[dateStr]) {
    db.days[dateStr] = { tasks: [], habitsStatus: {}, approvatoLocked: false };
  }
  return db.days[dateStr];
}

function getMonthData(monthKey) {
  if (!db.months[monthKey]) {
    db.months[monthKey] = { tasks: [] };
  }
  return db.months[monthKey];
}

function uniqueId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function getQuoteForWeek() {
  return quotesArray[currentQuoteIndex] || quotesArray[0];
}

function chooseOpeningQuote() {
  const previousIndex = Number(db.settings.lastQuoteIndex);
  let nextIndex = Math.floor(Math.random() * quotesArray.length);

  if (quotesArray.length > 1 && nextIndex === previousIndex) {
    nextIndex = (nextIndex + 1) % quotesArray.length;
  }

  currentQuoteIndex = nextIndex;
  db.settings.lastQuoteIndex = nextIndex;
  saveData();
}

function updateQuoteBlock() {
  const quote = getQuoteForWeek();
  document.getElementById('quote-block').innerHTML = `
    <p class="quote-it">${escapeHtml(quote.it)}</p>
    <p class="quote-ru">${escapeHtml(quote.ru)}</p>
  `;
}

function updatePeriodLabel() {
  const label = document.getElementById('period-label');
  if (db.settings.activeScreen === 'week') {
    const dates = getWeekDates(db.settings.selectedWeekStart);
    label.textContent = `Неделя ${getISOWeekNumber(db.settings.selectedWeekStart)}: ${formatDateDisplay(dates[0])} - ${formatDateDisplay(dates[6])}`;
  } else {
    label.textContent = `${db.settings.selectedYear} год`;
  }
}

function setActiveScreen(screenName) {
  db.settings.activeScreen = screenName;
  Object.entries(screens).forEach(([name, screen]) => {
    screen.classList.toggle('hidden', name !== screenName);
  });
  document.querySelectorAll('.screen-btn').forEach((button) => {
    button.classList.toggle('active', button.dataset.screen === screenName);
  });
  saveData();
  updatePeriodLabel();
  updateQuoteBlock();
  render();
}

function movePeriod(direction) {
  if (db.settings.activeScreen === 'week') {
    db.settings.selectedWeekStart = addDays(db.settings.selectedWeekStart, direction * 7);
  } else {
    db.settings.selectedYear += direction;
  }
  saveData();
  updatePeriodLabel();
  updateQuoteBlock();
  render();
}

function goToday() {
  const now = new Date();
  db.settings.selectedWeekStart = getMonday(formatDate(now));
  db.settings.selectedYear = now.getFullYear();
  saveData();
  updatePeriodLabel();
  updateQuoteBlock();
  render();
}

function render() {
  if (db.settings.activeScreen === 'year') {
    renderYearScreen();
  } else {
    renderWeekScreen();
  }
}

function renderWeekScreen() {
  const dates = getWeekDates(db.settings.selectedWeekStart);
  applyRecurringTasksForWeek(dates);
  screens.week.innerHTML = `
    ${renderFilterBar('week', db.settings.weekTaskFilter)}
    <div class="week-grid">
      ${dates.slice(0, 5).map((dateStr, index) => renderWorkdayCard(dateStr, dayNames[index])).join('')}
      ${renderWeekendCard(dates[5], dates[6])}
    </div>
  `;
}

function renderWorkdayCard(dateStr, dayName) {
  const dayData = getDayData(dateStr);
  const habits = habitsForDate(dateStr);
  const completedHabits = habits.filter((habit) => dayData.habitsStatus[habit.id]).length;
  const approved = isDayApproved(dateStr);

  return `
    <article class="paper-card day-card ${approved ? 'is-approved' : ''}">
      <div class="card-heading">
        <h2>${dayName}</h2>
        <span>${formatDateDisplay(dateStr)}</span>
      </div>
      ${renderTaskComposer('day', dateStr, 'Новая задача')}
      ${renderTaskList(filteredTasks(dayData.tasks, db.settings.weekTaskFilter), 'day', dateStr, 'Niente da fare')}
      <div class="habit-panel">
        <div class="habit-panel-head">
          <span>Привычки</span>
          <span>${completedHabits}/${habits.length}</span>
        </div>
        <div class="habit-list">
          ${habits.map((habit) => `
            <label class="habit-chip">
              <input type="checkbox" data-action="toggle-habit" data-date="${dateStr}" data-habit="${habit.id}" ${dayData.habitsStatus[habit.id] ? 'checked' : ''}>
              <span>${escapeHtml(habit.name)}</span>
            </label>
          `).join('')}
        </div>
      </div>
      ${approved ? '<div class="approved-stamp">Approvato</div>' : ''}
    </article>
  `;
}

function renderWeekendCard(satDateStr, sunDateStr) {
  return `
    <article class="paper-card weekend-card">
      <div class="card-heading weekend-heading">
        <h2>выходные</h2>
        <span>${formatDateDisplay(satDateStr)} - ${formatDateDisplay(sunDateStr)}</span>
      </div>
      <div class="weekend-days">
        ${renderWeekendDay(satDateStr, 'суббота')}
        ${renderWeekendDay(sunDateStr, 'воскресенье')}
      </div>
    </article>
  `;
}

function renderWeekendDay(dateStr, dayName) {
  const dayData = getDayData(dateStr);
  return `
    <section class="weekend-day">
      <div class="weekend-day-head">
        <h3>${dayName}</h3>
        <span>${formatDateDisplay(dateStr)}</span>
      </div>
      ${renderTaskComposer('day', dateStr, 'Задача на выходной')}
      ${renderTaskList(filteredTasks(dayData.tasks, db.settings.weekTaskFilter), 'day', dateStr, 'Niente da fare')}
    </section>
  `;
}

function renderYearScreen() {
  const year = db.settings.selectedYear;
  screens.year.innerHTML = `
    ${renderFilterBar('year', db.settings.yearTaskFilter)}
    <div class="months-grid">
      ${monthNames.map((monthName, monthIndex) => {
        const monthKey = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
        return renderMonthCard(monthKey, monthName);
      }).join('')}
    </div>
  `;
}

function renderMonthCard(monthKey, monthName) {
  const tasks = getMonthData(monthKey).tasks;
  const visibleTasks = filteredTasks(tasks, db.settings.yearTaskFilter);
  const done = tasks.filter((task) => task.completed).length;
  const open = tasks.length - done;

  return `
    <article class="paper-card month-card">
      <div class="month-card-head">
        <h2>${monthName}</h2>
        <span>${done} выполнено / ${open} в работе</span>
      </div>
      ${renderTaskComposer('month', monthKey, 'Задача месяца')}
      ${renderTaskList(visibleTasks, 'month', monthKey, 'Mese libero')}
    </article>
  `;
}

function renderFilterBar(scope, activeFilter) {
  const label = scope === 'week' ? 'Задачи недели' : 'Задачи месяца';
  return `
    <div class="filter-bar" aria-label="${label}">
      <span>${label}</span>
      <button type="button" data-action="set-filter" data-scope="${scope}" data-filter="all" class="${activeFilter === 'all' ? 'active' : ''}">все</button>
      <button type="button" data-action="set-filter" data-scope="${scope}" data-filter="active" class="${activeFilter === 'active' ? 'active' : ''}">активные</button>
      <button type="button" data-action="set-filter" data-scope="${scope}" data-filter="completed" class="${activeFilter === 'completed' ? 'active' : ''}">выполненные</button>
    </div>
  `;
}

function renderTaskComposer(scope, key, placeholder) {
  return `
    <div class="task-composer">
      <input type="text" maxlength="80" data-action="task-input" data-scope="${scope}" data-key="${key}" placeholder="${placeholder}">
      <button type="button" data-action="add-task" data-scope="${scope}" data-key="${key}" aria-label="Добавить задачу">+</button>
    </div>
  `;
}

function renderTaskList(tasks, scope, key, emptyText) {
  if (!tasks.length) {
    return `<p class="empty-text">${emptyText}</p>`;
  }

  return `
    <ul class="task-list">
      ${tasks.map((task) => `
        <li class="task-item ${task.completed ? 'is-completed' : ''}">
          <label>
            <input type="checkbox" data-action="toggle-task" data-scope="${scope}" data-key="${key}" data-id="${task.id}" ${task.completed ? 'checked' : ''}>
            ${isEditingTask(scope, key, task.id)
              ? `<input class="task-edit-input" type="text" maxlength="80" value="${escapeAttr(task.text)}" data-action="edit-task-input" data-scope="${scope}" data-key="${key}" data-id="${task.id}">`
              : `<span class="task-text-editable" data-action="start-edit-task" data-scope="${scope}" data-key="${key}" data-id="${task.id}">${escapeHtml(task.text)}</span>`
            }
          </label>
          <div class="task-actions">
            ${canMoveTaskTomorrow(scope, key, task) ? `<button class="tomorrow-btn" type="button" data-action="move-tomorrow" data-key="${key}" data-id="${task.id}">→ Domani</button>` : ''}
            <button type="button" data-action="delete-task" data-scope="${scope}" data-key="${key}" data-id="${task.id}" aria-label="Удалить задачу">×</button>
          </div>
        </li>
      `).join('')}
    </ul>
  `;
}

function canMoveTaskTomorrow(scope, key, task) {
  return scope === 'day' && !task.completed && !isWeekendDate(key);
}

function isWeekendDate(dateStr) {
  const dayIndex = parseDate(dateStr).getDay();
  return dayIndex === 0 || dayIndex === 6;
}

function addTask(scope, key, text) {
  const cleanText = text.trim().slice(0, 80);
  if (!cleanText) return;

  const target = scope === 'month' ? getMonthData(key) : getDayData(key);
  target.tasks.push(createTask(scope, cleanText));
  saveData();
  render();
}

function createTask(scope, text, movedFrom = null) {
  const task = {
    id: uniqueId(scope === 'month' ? 'm' : 't'),
    text,
    completed: false,
    createdAt: todayStr,
    updatedAt: todayStr,
    completedAt: null
  };

  if (scope === 'day') {
    task.movedFrom = movedFrom;
  }

  return task;
}

function createRecurringDayTask(rule, dateStr) {
  return {
    id: uniqueId('t'),
    text: rule.text,
    completed: false,
    createdAt: dateStr,
    updatedAt: todayStr,
    completedAt: null,
    movedFrom: null,
    recurringId: rule.id
  };
}

function applyRecurringTasksForWeek(dates) {
  let changed = false;

  activeRecurringTasks().forEach((rule) => {
    const dateStr = dates[rule.weekday];
    if (!dateStr || !isRecurringTaskActiveOnDate(rule, dateStr)) return;

    const dayData = getDayData(dateStr);
    if (rule.skippedDates.includes(dateStr)) return;
    const alreadyExists = dayData.tasks.some((task) => task.recurringId === rule.id);
    if (alreadyExists) return;

    dayData.tasks.push(createRecurringDayTask(rule, dateStr));
    changed = true;
  });

  if (changed) saveData();
}

function updateTaskText(scope, key, taskId, text) {
  const cleanText = text.trim().slice(0, 80);
  if (!cleanText) {
    deleteTask(scope, key, taskId);
    return;
  }

  const target = scope === 'month' ? getMonthData(key) : getDayData(key);
  target.tasks = target.tasks.map((task) => (
    String(task.id) === String(taskId) ? { ...task, text: cleanText, updatedAt: todayStr } : task
  ));
  editingTask = null;
  saveData();
  render();
}

function toggleTask(scope, key, taskId) {
  const target = scope === 'month' ? getMonthData(key) : getDayData(key);
  target.tasks = target.tasks.map((task) => {
    if (String(task.id) !== String(taskId)) return task;
    const completed = !task.completed;
    return {
      ...task,
      completed,
      updatedAt: todayStr,
      completedAt: completed ? todayStr : null
    };
  });
  saveData();
  render();
}

function deleteTask(scope, key, taskId) {
  const target = scope === 'month' ? getMonthData(key) : getDayData(key);
  const taskToDelete = target.tasks.find((task) => String(task.id) === String(taskId));
  target.tasks = target.tasks.filter((task) => String(task.id) !== String(taskId));
  if (scope === 'day' && taskToDelete && taskToDelete.recurringId) {
    skipRecurringDate(taskToDelete.recurringId, key);
  }
  if (editingTask && editingTask.id === String(taskId)) editingTask = null;
  saveData();
  render();
}

function skipRecurringDate(ruleId, dateStr) {
  db.recurringTasks = db.recurringTasks.map((rule) => {
    if (rule.id !== ruleId) return rule;
    const skippedDates = rule.skippedDates || [];
    return skippedDates.includes(dateStr)
      ? rule
      : { ...rule, skippedDates: [...skippedDates, dateStr] };
  });
}

function moveTaskTomorrow(dateStr, taskId) {
  const source = getDayData(dateStr);
  const task = source.tasks.find((item) => String(item.id) === String(taskId));
  if (!task || task.completed) return;

  const nextDate = addDays(dateStr, 1);
  const target = getDayData(nextDate);
  source.tasks = source.tasks.filter((item) => String(item.id) !== String(taskId));
  target.tasks.push({
    ...task,
    id: uniqueId('t'),
    completed: false,
    updatedAt: todayStr,
    completedAt: null,
    movedFrom: dateStr
  });
  saveData();
  render();
}

function toggleHabit(dateStr, habitId) {
  const dayData = getDayData(dateStr);
  dayData.habitsStatus[habitId] = !dayData.habitsStatus[habitId];
  updateApprovatoLock(dateStr);
  saveData();
  render();
}

function renderHabitSettings() {
  const container = document.getElementById('habit-settings');
  const activeCount = activeHabits().length;
  container.innerHTML = `
    <p class="settings-note">Активных привычек: ${activeCount}/5</p>
    ${activeHabits().map((habit) => `
    <div class="habit-setting-row">
      <input type="text" maxlength="40" value="${escapeAttr(habit.name)}" data-action="habit-name-input" data-habit="${habit.id}">
      <button type="button" data-action="archive-habit" data-habit="${habit.id}" ${activeCount <= 1 ? 'disabled' : ''} aria-label="Архивировать привычку">×</button>
    </div>
  `).join('')}
  `;
  document.getElementById('btn-add-habit').disabled = activeCount >= 5;
  document.getElementById('habit-name-input').disabled = activeCount >= 5;
}

function renderRecurringSettings() {
  const container = document.getElementById('recurring-settings');
  const activeRules = activeRecurringTasks();

  container.innerHTML = `
    <p class="settings-note">Повторяющиеся задачи: ${activeRules.length}/10</p>
    ${activeRules.length ? activeRules.map((rule) => `
      <div class="recurring-setting-row">
        <span>
          ${escapeHtml(rule.text)}
          <small>${dayNamesCapitalized[rule.weekday]}</small>
        </span>
        <label>
          <em>с</em>
          <input type="date" value="${rule.startDate}" data-action="recurring-start-input" data-recurring="${rule.id}">
        </label>
        <label>
          <em>по</em>
          <input type="date" value="${rule.endDate || ''}" data-action="recurring-end-input" data-recurring="${rule.id}">
        </label>
        <button type="button" data-action="delete-recurring" data-recurring="${rule.id}" aria-label="Удалить повторяющуюся задачу">×</button>
      </div>
    `).join('') : '<p class="empty-text">Повторяющихся задач пока нет</p>'}
  `;

  document.getElementById('btn-add-recurring').disabled = activeRules.length >= 10;
  document.getElementById('recurring-task-input').disabled = activeRules.length >= 10;
  document.getElementById('recurring-day-select').disabled = activeRules.length >= 10;
  document.getElementById('recurring-start-input').disabled = activeRules.length >= 10;
  document.getElementById('recurring-end-input').disabled = activeRules.length >= 10;
  document.getElementById('recurring-start-input').value = todayStr;
  document.getElementById('recurring-end-input').value = '';
}

function formatRecurringPeriod(rule) {
  const start = formatDateDisplay(rule.startDate);
  const end = rule.endDate ? formatDateDisplay(rule.endDate) : 'без окончания';
  return `${start} - ${end}`;
}

function renderSettings() {
  renderHabitSettings();
  renderRecurringSettings();
}

function addHabit() {
  const input = document.getElementById('habit-name-input');
  const name = input.value.trim();
  if (!name || activeHabits().length >= 5) return;

  db.habitsConfig.push({ id: uniqueId('habit'), name: name.slice(0, 40), createdAt: todayStr, deletedAt: null });
  input.value = '';
  saveData();
  renderSettings();
  render();
}

function deleteHabit(habitId) {
  if (activeHabits().length <= 1) return;
  db.habitsConfig = db.habitsConfig.map((habit) => (
    habit.id === habitId ? { ...habit, deletedAt: todayStr } : habit
  ));
  saveData();
  renderSettings();
  render();
}

function addRecurringTask() {
  const input = document.getElementById('recurring-task-input');
  const select = document.getElementById('recurring-day-select');
  const startInput = document.getElementById('recurring-start-input');
  const endInput = document.getElementById('recurring-end-input');
  const text = input.value.trim().slice(0, 80);
  if (!text || activeRecurringTasks().length >= 10) return;
  const startDate = startInput.value || todayStr;
  const endDate = endInput.value || null;
  if (endDate && endDate < startDate) return;

  db.recurringTasks.push({
    id: uniqueId('r'),
    text,
    weekday: Number(select.value),
    createdAt: todayStr,
    startDate,
    endDate,
    deletedAt: null,
    skippedDates: []
  });
  input.value = '';
  startInput.value = todayStr;
  endInput.value = '';
  saveData();
  renderSettings();
  render();
}

function deleteRecurringTask(ruleId) {
  db.recurringTasks = db.recurringTasks.map((rule) => (
    rule.id === ruleId ? { ...rule, deletedAt: todayStr } : rule
  ));
  saveData();
  renderSettings();
  render();
}

function updateRecurringPeriod(ruleId, field, value) {
  db.recurringTasks = db.recurringTasks.map((rule) => {
    if (rule.id !== ruleId) return rule;

    const nextRule = {
      ...rule,
      [field]: field === 'endDate' && !value ? null : value
    };

    if (nextRule.endDate && nextRule.endDate < nextRule.startDate) {
      return rule;
    }

    return nextRule;
  });
  saveData();
  renderSettings();
  render();
}

function handleScreenClick(event) {
  const actionElement = event.target.closest('[data-action]');
  if (!actionElement) return;

  const { action, scope, key, id, date, habit, filter } = actionElement.dataset;

  if (action === 'add-task') {
    const input = document.querySelector(`[data-action="task-input"][data-scope="${scope}"][data-key="${key}"]`);
    addTask(scope, key, input.value);
  }

  if (action === 'toggle-task') toggleTask(scope, key, id);
  if (action === 'delete-task') deleteTask(scope, key, id);
  if (action === 'move-tomorrow') moveTaskTomorrow(key, id);
  if (action === 'start-edit-task') startEditTask(scope, key, id);
  if (action === 'toggle-habit') toggleHabit(date, habit);
  if (action === 'archive-habit') deleteHabit(habit);
  if (action === 'delete-recurring') deleteRecurringTask(actionElement.dataset.recurring);
  if (action === 'set-filter') setTaskFilter(scope, filter);
}

function handleScreenKeydown(event) {
  const editInput = event.target.closest('[data-action="edit-task-input"]');
  if (editInput) {
    if (event.key === 'Enter') {
      event.preventDefault();
      updateTaskText(editInput.dataset.scope, editInput.dataset.key, editInput.dataset.id, editInput.value);
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      editingTask = null;
      render();
    }
    return;
  }

  const input = event.target.closest('[data-action="task-input"]');
  if (!input || event.key !== 'Enter') return;

  event.preventDefault();
  addTask(input.dataset.scope, input.dataset.key, input.value);
}

function handleFocusOut(event) {
  const editInput = event.target.closest('[data-action="edit-task-input"]');
  if (!editInput) return;
  if (!isEditingTask(editInput.dataset.scope, editInput.dataset.key, editInput.dataset.id)) return;
  updateTaskText(editInput.dataset.scope, editInput.dataset.key, editInput.dataset.id, editInput.value);
}

function startEditTask(scope, key, id) {
  editingTask = { scope, key, id: String(id) };
  render();
  requestAnimationFrame(() => {
    const input = document.querySelector(`[data-action="edit-task-input"][data-scope="${scope}"][data-key="${key}"][data-id="${id}"]`);
    if (input) {
      input.focus();
      input.select();
    }
  });
}

function isEditingTask(scope, key, id) {
  return editingTask && editingTask.scope === scope && editingTask.key === key && editingTask.id === String(id);
}

function filteredTasks(tasks, filter) {
  if (filter === 'active') return tasks.filter((task) => !task.completed);
  if (filter === 'completed') return tasks.filter((task) => task.completed);
  return tasks;
}

function setTaskFilter(scope, filter) {
  if (scope === 'week') db.settings.weekTaskFilter = filter;
  if (scope === 'year') db.settings.yearTaskFilter = filter;
  saveData();
  render();
}

function updateHabitName(habitId, name) {
  const cleanName = name.trim().slice(0, 40);
  if (!cleanName) {
    renderHabitSettings();
    return;
  }

  db.habitsConfig = db.habitsConfig.map((habit) => (
    habit.id === habitId ? { ...habit, name: cleanName } : habit
  ));
  saveData();
  renderSettings();
  render();
}

function handleSettingsChange(event) {
  const habitInput = event.target.closest('[data-action="habit-name-input"]');
  if (habitInput) {
    updateHabitName(habitInput.dataset.habit, habitInput.value);
    return;
  }

  const recurringStart = event.target.closest('[data-action="recurring-start-input"]');
  if (recurringStart) {
    updateRecurringPeriod(recurringStart.dataset.recurring, 'startDate', recurringStart.value || todayStr);
    return;
  }

  const recurringEnd = event.target.closest('[data-action="recurring-end-input"]');
  if (recurringEnd) {
    updateRecurringPeriod(recurringEnd.dataset.recurring, 'endDate', recurringEnd.value);
  }
}

function handleSettingsKeydown(event) {
  const input = event.target.closest('[data-action="habit-name-input"]');
  if (!input) return;

  if (event.key === 'Enter') {
    event.preventDefault();
    updateHabitName(input.dataset.habit, input.value);
  }

    if (event.key === 'Escape') {
      event.preventDefault();
      renderSettings();
    }
}

function isPastDate(dateStr) {
  return dateStr < todayStr;
}

function isDayApproved(dateStr) {
  const dayData = getDayData(dateStr);
  if (isPastDate(dateStr) && dayData.approvatoLocked) return true;
  const habits = habitsForDate(dateStr);
  return habits.length > 0 && habits.every((habit) => dayData.habitsStatus[habit.id]);
}

function updateApprovatoLock(dateStr) {
  const dayData = getDayData(dateStr);
  if (isPastDate(dateStr) && isDayApproved(dateStr)) {
    dayData.approvatoLocked = true;
  }
}

function init() {
  db = loadData();
  chooseOpeningQuote();

  document.getElementById('btn-prev').addEventListener('click', () => movePeriod(-1));
  document.getElementById('btn-next').addEventListener('click', () => movePeriod(1));
  document.getElementById('btn-today').addEventListener('click', goToday);
  document.getElementById('btn-settings').addEventListener('click', () => {
    renderSettings();
    document.getElementById('settings-modal').showModal();
  });
  document.getElementById('btn-add-habit').addEventListener('click', addHabit);
  document.getElementById('btn-add-recurring').addEventListener('click', addRecurringTask);
  document.getElementById('habit-name-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addHabit();
    }
  });
  document.getElementById('recurring-task-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addRecurringTask();
    }
  });

  document.querySelectorAll('.screen-btn').forEach((button) => {
    button.addEventListener('click', () => setActiveScreen(button.dataset.screen));
  });

  document.body.addEventListener('click', handleScreenClick);
  document.body.addEventListener('keydown', handleScreenKeydown);
  document.body.addEventListener('focusout', handleFocusOut);
  document.getElementById('habit-settings').addEventListener('change', handleSettingsChange);
  document.getElementById('habit-settings').addEventListener('keydown', handleSettingsKeydown);
  document.getElementById('recurring-settings').addEventListener('change', handleSettingsChange);
  document.getElementById('recurring-settings').addEventListener('keydown', handleSettingsKeydown);

  setActiveScreen(db.settings.activeScreen);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
