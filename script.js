"use strict";

/**
 * To-Do List
 * Задачи хранятся в localStorage, поэтому сохраняются после обновления страницы.
 * Структура задачи: { id: string, text: string, done: boolean, color: number, createdAt: number }
 */

const STORAGE_KEY = "todo-list.tasks";
const COLORS = 6; // число цветовых меток, см. .task--c0 … .task--c5 в style.css

const $ = (id) => document.getElementById(id);
const form = $("add-form");
const input = $("task-input");
const formError = $("form-error");
const list = $("task-list");
const emptyState = $("empty-state");
const emptyTitle = $("empty-title");
const emptyText = $("empty-text");
const footer = $("footer");
const counter = $("counter");
const clearDoneBtn = $("clear-done");
const filtersEl = $("filters");
const filtersPill = $("filters-pill");
const filterButtons = document.querySelectorAll("[data-filter]");
const ringValue = $("ring-value");
const ringLabel = $("ring-label");
const toast = $("toast");
const toastText = $("toast-text");
const toastUndo = $("toast-undo");

let tasks = loadTasks();
let currentFilter = "all";
let newTaskId = null; // анимируем появление только что добавленной задачи
let lastDeleted = null; // для кнопки «Отменить»
let toastTimer = null;

/* ---------- Хранилище ---------- */

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    // Защита от повреждённых данных
    return Array.isArray(parsed)
      ? parsed
          .filter((t) => t && typeof t.text === "string")
          .map((t, i) => ({ ...t, color: Number.isInteger(t.color) ? t.color : i % COLORS }))
      : [];
  } catch {
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // localStorage может быть недоступен (например, в приватном режиме) —
    // приложение продолжит работать в рамках текущей сессии
  }
}

/* ---------- Действия ---------- */

function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function nextColor() {
  // Новая задача получает цвет, отличный от верхней задачи в списке
  const top = tasks[0];
  return top ? (top.color + 1) % COLORS : 0;
}

function addTask(text) {
  const task = { id: createId(), text, done: false, color: nextColor(), createdAt: Date.now() };
  tasks.unshift(task);
  saveTasks();
  newTaskId = task.id;
  render();
  newTaskId = null;
}

function toggleTask(id, sourceEl) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;
  task.done = !task.done;
  saveTasks();

  if (task.done && sourceEl) {
    const r = sourceEl.getBoundingClientRect();
    confetti(r.left + r.width / 2, r.top + r.height / 2, 28);
    if (tasks.every((t) => t.done)) celebrate();
  }
  render();
}

function deleteTask(id) {
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) return;
  lastDeleted = { task: tasks[index], index };
  tasks.splice(index, 1);
  saveTasks();
  render();
  showToast("Задача удалена", true);
}

function undoDelete() {
  if (!lastDeleted) return;
  const { task, index } = lastDeleted;
  tasks.splice(Math.min(index, tasks.length), 0, task);
  lastDeleted = null;
  saveTasks();
  newTaskId = task.id;
  render();
  newTaskId = null;
  hideToast();
}

function updateTaskText(id, text) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;
  task.text = text;
  saveTasks();
}

function clearDone() {
  const count = tasks.filter((t) => t.done).length;
  tasks = tasks.filter((t) => !t.done);
  saveTasks();
  render();
  showToast(`Удалено выполненных: ${count}`, false);
}

/* ---------- Отрисовка ---------- */

function getVisibleTasks() {
  if (currentFilter === "active") return tasks.filter((t) => !t.done);
  if (currentFilter === "done") return tasks.filter((t) => t.done);
  return tasks;
}

function pluralize(n, forms) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
  return forms[2];
}

function createTaskElement(task) {
  const li = document.createElement("li");
  li.className =
    `task task--c${task.color % COLORS}` +
    (task.done ? " is-done" : "") +
    (task.id === newTaskId ? " is-new" : "");
  li.dataset.id = task.id;

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.className = "task__check";
  checkbox.checked = task.done;
  checkbox.setAttribute("aria-label", "Отметить как выполненную");

  // textContent вместо innerHTML — защита от XSS
  const text = document.createElement("span");
  text.className = "task__text";
  text.textContent = task.text;
  text.title = "Двойной клик — редактировать";

  const del = document.createElement("button");
  del.type = "button";
  del.className = "task__delete";
  del.setAttribute("aria-label", "Удалить задачу");
  del.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
    '<path d="M5 7h14M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" ' +
    'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';

  li.append(checkbox, text, del);
  return li;
}

function render() {
  const visible = getVisibleTasks();
  list.replaceChildren(...visible.map(createTaskElement));

  const activeCount = tasks.filter((t) => !t.done).length;
  const doneCount = tasks.length - activeCount;

  // Пустое состояние
  const isEmpty = visible.length === 0;
  emptyState.hidden = !isEmpty;
  if (isEmpty) {
    if (tasks.length === 0) {
      emptyTitle.textContent = "Задач пока нет";
      emptyText.textContent = "Добавьте первую задачу в поле выше";
    } else if (currentFilter === "active") {
      emptyTitle.textContent = "Всё выполнено 🎉";
      emptyText.textContent = "Активных задач не осталось. Можно выдохнуть";
    } else {
      emptyTitle.textContent = "Нет выполненных задач";
      emptyText.textContent = "Отметьте задачу, чтобы она появилась здесь";
    }
  }

  // Счётчики во вкладках
  $("count-all").textContent = tasks.length;
  $("count-active").textContent = activeCount;
  $("count-done").textContent = doneCount;

  // Кольцо прогресса
  const percent = tasks.length ? Math.round((doneCount / tasks.length) * 100) : 0;
  const circumference = 2 * Math.PI * 27;
  ringValue.style.strokeDashoffset = String(circumference * (1 - percent / 100));
  ringLabel.textContent = `${percent}%`;
  $("ring").classList.toggle("is-complete", percent === 100);

  // Подвал
  footer.hidden = tasks.length === 0;
  counter.textContent =
    `Осталось ${activeCount} ${pluralize(activeCount, ["задача", "задачи", "задач"])}`;
  clearDoneBtn.disabled = doneCount === 0;

  movePill();
}

/* Плашка под активной вкладкой фильтра */
function movePill() {
  const active = filtersEl.querySelector(".filters__btn.is-active");
  if (!active) return;
  filtersPill.style.width = `${active.offsetWidth}px`;
  filtersPill.style.transform = `translateX(${active.offsetLeft}px)`;
}

/* ---------- Уведомление с «Отменить» ---------- */

function showToast(message, withUndo) {
  toastText.textContent = message;
  toastUndo.hidden = !withUndo;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 4000);
}

function hideToast() {
  toast.classList.remove("is-visible");
  clearTimeout(toastTimer);
}

/* ---------- Конфетти ---------- */

const canvas = $("confetti");
const ctx = canvas.getContext("2d");
const particles = [];
const PALETTE = ["#7c5cff", "#b45cff", "#ff5ca8", "#ffb547", "#2ee6a6", "#4cc9ff"];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let animating = false;

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function confetti(x, y, count) {
  if (reduceMotion) return;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 3 + Math.random() * 6;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 4,
      size: 4 + Math.random() * 5,
      color: PALETTE[(Math.random() * PALETTE.length) | 0],
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.4,
      life: 1,
      round: Math.random() > 0.6,
    });
  }
  if (!animating) {
    animating = true;
    requestAnimationFrame(tick);
  }
}

function tick() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.vy += 0.22; // гравитация
    p.vx *= 0.985;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
    p.life -= 0.012;
    if (p.life <= 0 || p.y > innerHeight + 20) {
      particles.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.life * 1.5);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    if (p.round) {
      ctx.beginPath();
      ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    }
    ctx.restore();
  }
  if (particles.length) requestAnimationFrame(tick);
  else animating = false;
}

/* Все задачи выполнены — большой салют */
function celebrate() {
  const w = innerWidth;
  confetti(w * 0.2, innerHeight * 0.35, 60);
  setTimeout(() => confetti(w * 0.8, innerHeight * 0.35, 60), 180);
  setTimeout(() => confetti(w * 0.5, innerHeight * 0.25, 80), 360);
  showToast("Все задачи выполнены! 🎉", false);
}

/* ---------- Редактирование ---------- */

function startEditing(li) {
  const id = li.dataset.id;
  const task = tasks.find((t) => t.id === id);
  const textEl = li.querySelector(".task__text");
  if (!task || !textEl) return;

  const editInput = document.createElement("input");
  editInput.type = "text";
  editInput.className = "task__edit";
  editInput.maxLength = 200;
  editInput.value = task.text;
  editInput.setAttribute("aria-label", "Редактировать задачу");

  textEl.replaceWith(editInput);
  editInput.focus();
  editInput.setSelectionRange(editInput.value.length, editInput.value.length);

  let finished = false;
  const finish = (save) => {
    if (finished) return;
    finished = true;
    const value = editInput.value.trim();
    if (save && value) updateTaskText(id, value);
    render();
  };

  editInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") finish(true);
    if (e.key === "Escape") finish(false);
  });
  editInput.addEventListener("blur", () => finish(true));
}

/* ---------- События ---------- */

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value.trim();

  if (!text) {
    input.classList.remove("is-invalid");
    void input.offsetWidth; // перезапуск анимации
    input.classList.add("is-invalid");
    formError.hidden = false;
    input.focus();
    return;
  }

  addTask(text);
  input.value = "";
  input.focus();
});

input.addEventListener("input", () => {
  input.classList.remove("is-invalid");
  formError.hidden = true;
});

// Делегирование событий: один обработчик на весь список
list.addEventListener("change", (e) => {
  if (e.target.classList.contains("task__check")) {
    toggleTask(e.target.closest(".task").dataset.id, e.target);
  }
});

list.addEventListener("click", (e) => {
  const delBtn = e.target.closest(".task__delete");
  if (!delBtn) return;
  const li = delBtn.closest(".task");
  if (li.classList.contains("is-removing")) return;
  li.classList.add("is-removing");
  li.addEventListener("animationend", () => deleteTask(li.dataset.id), { once: true });
});

list.addEventListener("dblclick", (e) => {
  const textEl = e.target.closest(".task__text");
  if (textEl) startEditing(textEl.closest(".task"));
});

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    currentFilter = btn.dataset.filter;
    filterButtons.forEach((b) => b.classList.toggle("is-active", b === btn));
    render();
  });
});

clearDoneBtn.addEventListener("click", clearDone);
toastUndo.addEventListener("click", undoDelete);

// Горячая клавиша «/» — фокус на поле ввода
document.addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  if (e.key === "/" && tag !== "INPUT") {
    e.preventDefault();
    input.focus();
  }
});

// Подсветка карточки за курсором
const app = document.querySelector(".app");
app.addEventListener("pointermove", (e) => {
  const r = app.getBoundingClientRect();
  app.style.setProperty("--mx", `${e.clientX - r.left}px`);
  app.style.setProperty("--my", `${e.clientY - r.top}px`);
});

window.addEventListener("resize", () => {
  resizeCanvas();
  movePill();
});

// Синхронизация между вкладками
window.addEventListener("storage", (e) => {
  if (e.key === STORAGE_KEY) {
    tasks = loadTasks();
    render();
  }
});

/* ---------- Старт ---------- */

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Доброй ночи";
  if (h < 12) return "Доброе утро";
  if (h < 18) return "Добрый день";
  return "Добрый вечер";
}

const QUOTES = [
  "Маленькие шаги каждый день дают большой результат",
  "Сделано лучше, чем идеально",
  "Начни с самой короткой задачи",
  "Фокус — это умение говорить «нет»",
  "Одна задача за раз",
];

const dateText = new Date().toLocaleDateString("ru-RU", {
  weekday: "long",
  day: "numeric",
  month: "long",
});
$("today").textContent = dateText.charAt(0).toUpperCase() + dateText.slice(1);
$("greeting").textContent = `${greeting()}!`;
$("quote").textContent = QUOTES[new Date().getDate() % QUOTES.length];

resizeCanvas();
render();
// После загрузки шрифтов ширина вкладок меняется — пересчитываем плашку
document.fonts?.ready.then(movePill);
