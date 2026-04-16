// src/lib/index.js
// Re-export semua utilities dan stores

// ─── Todo Store ───────────────────────────────────────────────────────────────
import { writable, derived } from 'svelte/store';
import { browser } from '$app/environment';

const STORAGE_KEY = 'todolist_deadline_v1';

function createTodoStore() {
  const initial = browser
    ? JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    : [];

  const { subscribe, set, update } = writable(initial);

  if (browser) {
    subscribe((todos) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
    });
  }

  return {
    subscribe,
    add(todo) { update((t) => [todo, ...t]); },
    toggle(id) { update((t) => t.map((x) => x.id === id ? { ...x, done: !x.done } : x)); },
    remove(id) { update((t) => t.filter((x) => x.id !== id)); },
  };
}

export const todos = createTodoStore();

export const stats = derived(todos, ($todos) => ({
  total: $todos.length,
  done: $todos.filter((t) => t.done).length,
  active: $todos.filter((t) => !t.done).length,
  urgent: $todos.filter((t) => {
    if (t.done || !t.deadline) return false;
    const diff = new Date(t.deadline).getTime() - Date.now();
    return diff >= 0 && diff < 3600000;
  }).length,
  overdue: $todos.filter((t) => {
    if (t.done || !t.deadline) return false;
    return new Date(t.deadline).getTime() < Date.now();
  }).length,
}));

// ─── Utils ────────────────────────────────────────────────────────────────────

export function getDeadlineStatus(todo) {
  if (todo.done) return 'done';
  if (!todo.deadline) return 'none';
  const diff = new Date(todo.deadline).getTime() - Date.now();
  if (diff < 0) return 'overdue';
  if (diff < 3600000) return 'urgent';
  if (diff < 86400000) return 'warning';
  return 'ok';
}

export function formatDeadline(deadline) {
  if (!deadline) return null;
  const d = new Date(deadline);
  const now = new Date();
  const diff = d.getTime() - Date.now();
  const timeStr = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  if (d.toDateString() === now.toDateString()) {
    if (diff < 0) return `Terlambat — ${timeStr}`;
    return `Hari ini ${timeStr}`;
  }
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (d.toDateString() === tomorrow.toDateString()) return `Besok ${timeStr}`;

  return d.toLocaleDateString('id-ID', {
    day: 'numeric', month: 'short',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined
  }) + ` ${timeStr}`;
}

export function formatTimeLeft(deadline) {
  if (!deadline) return null;
  const diff = new Date(deadline).getTime() - Date.now();
  if (diff < 0) return null;
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins} mnt lagi`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} jam lagi`;
  return `${Math.floor(hrs / 24)} hari lagi`;
}

export function defaultDeadline() {
  const d = new Date(Date.now() + 2 * 3600000);
  d.setSeconds(0, 0);
  return d.toISOString().slice(0, 16);
}

export function generateId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

// ─── Notifications ────────────────────────────────────────────────────────────

const timers = new Map();

export function getPermission() {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
}

export async function requestPermission() {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  return await Notification.requestPermission();
}

export function cancelNotification(id) {
  for (const key of [`${id}_primary`, `${id}_urgent`, `${id}_overdue`]) {
    if (timers.has(key)) { clearTimeout(timers.get(key)); timers.delete(key); }
  }
}

export function scheduleNotification(todo) {
  cancelNotification(todo.id);
  if (todo.done || !todo.deadline || getPermission() !== 'granted') return;

  const deadlineMs = new Date(todo.deadline).getTime();
  const now = Date.now();

  // Primary reminder
  const primaryDelay = deadlineMs - todo.remindBefore * 60000 - now;
  if (primaryDelay > 0) {
    timers.set(`${todo.id}_primary`, setTimeout(() => {
      sendNotif('🔔 Pengingat Deadline',
        `"${todo.title}" deadline dalam ${todo.remindBefore >= 60
          ? Math.round(todo.remindBefore / 60) + ' jam'
          : todo.remindBefore + ' menit'}!`,
        todo.priority);
    }, primaryDelay));
  }

  // Urgent: 15 min before
  if (todo.remindBefore > 15) {
    const urgentDelay = deadlineMs - 15 * 60000 - now;
    if (urgentDelay > 0) {
      timers.set(`${todo.id}_urgent`, setTimeout(() => {
        sendNotif('⚠️ Deadline Sangat Dekat!', `"${todo.title}" hanya 15 menit lagi!`, 'tinggi');
      }, urgentDelay));
    }
  }

  // Overdue notice
  if (deadlineMs > now) {
    timers.set(`${todo.id}_overdue`, setTimeout(() => {
      sendNotif('❌ Deadline Terlewat!', `"${todo.title}" sudah melewati deadline.`, 'tinggi');
    }, deadlineMs - now + 500));
  }
}

export function rescheduleAll(todoList) {
  todoList.forEach((t) => t.done ? cancelNotification(t.id) : scheduleNotification(t));
}

function sendNotif(title, body, priority = 'sedang') {
  if (getPermission() !== 'granted') return;
  try {
    const n = new Notification(title, {
      body,
      icon: '/favicon.png',
      requireInteraction: priority === 'tinggi',
      tag: `todo-${Date.now()}`
    });
    if (priority !== 'tinggi') setTimeout(() => n.close(), 8000);
  } catch (e) {
    console.warn('Notification error:', e);
  }
}