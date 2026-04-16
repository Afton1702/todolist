<!-- src/routes/+page.svelte -->
<script>
  import { onMount, onDestroy } from 'svelte';
  import {
    todos, stats,
    getDeadlineStatus, formatDeadline, formatTimeLeft,
    defaultDeadline, generateId,
    getPermission, requestPermission,
    scheduleNotification, cancelNotification, rescheduleAll
  } from '$lib';

  // ── State ──────────────────────────────────────────────────────────────────
  let filter = 'semua';
  let permission = 'default';
  let formOpen = false;

  // Form fields
  let title = '';
  let deadline = defaultDeadline();
  let priority = 'sedang';
  let remindBefore = 60;
  let titleInput;

  let ticker;

  onMount(() => {
    permission = getPermission();
    rescheduleAll($todos);
    ticker = setInterval(() => { todos.update ? null : null; }, 30000);
  });

  onDestroy(() => clearInterval(ticker));

  // ── Notif ──────────────────────────────────────────────────────────────────
  async function activateNotif() {
    if (permission === 'granted') return;
    permission = await requestPermission();
    if (permission === 'granted') rescheduleAll($todos);
  }

  // ── Form ───────────────────────────────────────────────────────────────────
  function openForm() {
    deadline = defaultDeadline();
    formOpen = true;
    setTimeout(() => titleInput?.focus(), 50);
  }

  function closeForm() {
    formOpen = false;
    title = '';
  }

  function addTodo() {
    if (!title.trim()) { titleInput?.focus(); return; }
    const todo = {
      id: generateId(),
      title: title.trim(),
      deadline,
      priority,
      remindBefore: Number(remindBefore),
      done: false,
      createdAt: Date.now()
    };
    todos.add(todo);
    scheduleNotification(todo);
    title = '';
    deadline = defaultDeadline();
    priority = 'sedang';
    remindBefore = 60;
    formOpen = false;
  }

  function handleKey(e) {
    if (e.key === 'Enter') { e.preventDefault(); addTodo(); }
    if (e.key === 'Escape') closeForm();
  }

  // ── Todo actions ───────────────────────────────────────────────────────────
  function toggleTodo(id) {
    todos.toggle(id);
    const t = $todos.find((x) => x.id === id);
    if (t?.done) cancelNotification(id);
    else if (t) scheduleNotification(t);
  }

  function deleteTodo(id) {
    cancelNotification(id);
    todos.remove(id);
  }

  // ── Derived ────────────────────────────────────────────────────────────────
  const statusOrder = { overdue: 0, urgent: 1, warning: 2, ok: 3, none: 4, done: 5 };

  $: filtered = $todos
    .filter((t) => {
      if (filter === 'aktif') return !t.done;
      if (filter === 'selesai') return t.done;
      if (filter === 'mendesak') {
        const s = getDeadlineStatus(t);
        return !t.done && (s === 'urgent' || s === 'overdue');
      }
      return true;
    })
    .sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      const sa = statusOrder[getDeadlineStatus(a)] ?? 5;
      const sb = statusOrder[getDeadlineStatus(b)] ?? 5;
      if (sa !== sb) return sa - sb;
      if (a.deadline && b.deadline) return new Date(a.deadline) - new Date(b.deadline);
      return b.createdAt - a.createdAt;
    });

  $: dateStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });

  const filters = [
    { id: 'semua', label: 'Semua' },
    { id: 'aktif', label: 'Aktif' },
    { id: 'mendesak', label: '⚠️ Mendesak' },
    { id: 'selesai', label: '✓ Selesai' },
  ];

  const priorityIcon = { tinggi: '🔴', sedang: '🟡', rendah: '🟢' };
  const priorityLabel = { tinggi: 'Tinggi', sedang: 'Sedang', rendah: 'Rendah' };
</script>

<svelte:head>
  <title>Todo List — Deadline Tracker</title>
</svelte:head>

<main>
  <div class="container">

    <!-- ── Header ── -->
    <header>
      <div>
        <h1>Todo List</h1>
        <p class="date">{dateStr}</p>
      </div>
      <span class="header-icon">📋</span>
    </header>

    <!-- ── Notif Banner ── -->
    {#if permission !== 'unsupported'}
      <button
        class="notif-banner"
        class:granted={permission === 'granted'}
        class:denied={permission === 'denied'}
        on:click={activateNotif}
        disabled={permission === 'granted' || permission === 'denied'}
      >
        <span class="notif-icon">
          {permission === 'granted' ? '✅' : permission === 'denied' ? '🔕' : '🔔'}
        </span>
        <div class="notif-text">
          {#if permission === 'granted'}
            <strong>Notifikasi aktif</strong>
            <span>Kamu akan diingatkan sebelum deadline</span>
          {:else if permission === 'denied'}
            <strong>Notifikasi ditolak</strong>
            <span>Aktifkan di pengaturan browser</span>
          {:else}
            <strong>Aktifkan notifikasi</strong>
            <span>Dapatkan pengingat otomatis sebelum deadline</span>
          {/if}
        </div>
        {#if permission === 'default'}
          <span class="notif-cta">Aktifkan →</span>
        {/if}
      </button>
    {/if}

    <!-- ── Stats ── -->
    <div class="stats">
      <div class="stat">
        <span class="stat-num">{$stats.total}</span>
        <span class="stat-lbl">Total</span>
      </div>
      <div class="stat">
        <span class="stat-num" style="color: var(--info)">{$stats.active}</span>
        <span class="stat-lbl">Aktif</span>
      </div>
      <div class="stat" class:stat-urgent={$stats.urgent + $stats.overdue > 0}>
        <span class="stat-num" style="color: var(--danger)">{$stats.urgent + $stats.overdue}</span>
        <span class="stat-lbl">Mendesak</span>
      </div>
      <div class="stat">
        <span class="stat-num" style="color: var(--success)">{$stats.done}</span>
        <span class="stat-lbl">Selesai</span>
      </div>
    </div>

    <!-- ── Add Form ── -->
    <div class="form-wrapper">
      {#if !formOpen}
        <button class="add-btn" on:click={openForm}>
          <span class="plus">+</span>
          Tambah Tugas Baru
        </button>
      {:else}
        <div class="form-card">
          <div class="form-header">
            <span>Tugas Baru</span>
            <button class="close-btn" on:click={closeForm}>✕</button>
          </div>

          <div class="field">
            <label for="inp-title">Nama tugas</label>
            <input
              id="inp-title"
              type="text"
              bind:value={title}
              bind:this={titleInput}
              placeholder="Contoh: Kerjakan laporan Q3..."
              on:keydown={handleKey}
            />
          </div>

          <div class="field">
            <label for="inp-deadline">Deadline</label>
            <input id="inp-deadline" type="datetime-local" bind:value={deadline} />
          </div>

          <div class="form-row">
            <div class="field">
              <label for="inp-priority">Prioritas</label>
              <select id="inp-priority" bind:value={priority}>
                <option value="tinggi">🔴 Tinggi</option>
                <option value="sedang">🟡 Sedang</option>
                <option value="rendah">🟢 Rendah</option>
              </select>
            </div>
            <div class="field">
              <label for="inp-remind">Ingatkan sebelum</label>
              <select id="inp-remind" bind:value={remindBefore}>
                <option value={15}>15 menit</option>
                <option value={30}>30 menit</option>
                <option value={60}>1 jam</option>
                <option value={120}>2 jam</option>
                <option value={360}>6 jam</option>
                <option value={1440}>1 hari</option>
              </select>
            </div>
          </div>

          <div class="form-actions">
            <button class="btn-cancel" on:click={closeForm}>Batal</button>
            <button class="btn-submit" on:click={addTodo}>Simpan Tugas</button>
          </div>
        </div>
      {/if}
    </div>

    <!-- ── Filter ── -->
    <div class="filters">
      {#each filters as f}
        <button
          class="filter-btn"
          class:active={filter === f.id}
          on:click={() => filter = f.id}
        >{f.label}</button>
      {/each}
    </div>

    <!-- ── Todo List ── -->
    <div class="todo-list">
      {#if filtered.length === 0}
        <div class="empty">
          <span class="empty-icon">
            {filter === 'mendesak' ? '✅' : filter === 'selesai' ? '📝' : '🎉'}
          </span>
          <p>
            {filter === 'mendesak'
              ? 'Tidak ada tugas mendesak'
              : filter === 'selesai'
              ? 'Belum ada tugas selesai'
              : 'Belum ada tugas'}
          </p>
          {#if filter === 'semua'}
            <small>Tambahkan tugas pertamamu di atas</small>
          {/if}
        </div>
      {:else}
        {#each filtered as todo (todo.id)}
          {@const status = getDeadlineStatus(todo)}
          {@const dl = formatDeadline(todo.deadline)}
          {@const tl = formatTimeLeft(todo.deadline)}
          <div
            class="todo-card"
            class:done={todo.done}
            class:card-urgent={status === 'urgent'}
            class:card-overdue={status === 'overdue'}
            class:card-warning={status === 'warning'}
          >
            <!-- Checkbox -->
            <button
              class="check-btn"
              class:checked={todo.done}
              on:click={() => toggleTodo(todo.id)}
              aria-label={todo.done ? 'Tandai belum selesai' : 'Tandai selesai'}
            >
              {#if todo.done}✓{/if}
            </button>

            <!-- Content -->
            <div class="todo-body">
              <p class="todo-title">{todo.title}</p>
              <div class="todo-meta">
                {#if dl}
                  <span
                    class="deadline-text"
                    class:dl-urgent={status === 'urgent' || status === 'overdue'}
                    class:dl-warning={status === 'warning'}
                  >
                    🕐 {dl}{tl && !todo.done ? ` (${tl})` : ''}
                  </span>
                {/if}
                <span class="priority-badge priority-{todo.priority}">
                  {priorityIcon[todo.priority]} {priorityLabel[todo.priority]}
                </span>
                {#if status === 'overdue' && !todo.done}
                  <span class="badge badge-overdue">Terlambat</span>
                {:else if status === 'urgent' && !todo.done}
                  <span class="badge badge-urgent">Segera!</span>
                {/if}
              </div>
            </div>

            <!-- Delete -->
            <button class="delete-btn" on:click={() => deleteTodo(todo.id)} aria-label="Hapus">✕</button>
          </div>
        {/each}
      {/if}
    </div>

    {#if $todos.length > 0}
      <p class="footer-hint">Notifikasi aktif saat browser terbuka</p>
    {/if}
  </div>
</main>

<style>
  main {
    min-height: 100vh;
    padding: 24px 16px 60px;
  }

  .container {
    max-width: 520px;
    margin: 0 auto;
  }

  /* Header */
  header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 24px;
  }
  h1 {
    font-size: 28px;
    font-weight: 700;
    letter-spacing: -0.5px;
    background: linear-gradient(135deg, #fff 40%, var(--accent-light));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }
  .date { font-size: 13px; color: var(--text-muted); margin-top: 4px; }
  .header-icon { font-size: 32px; opacity: 0.6; }

  /* Notif Banner */
  .notif-banner {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 14px 18px;
    border-radius: var(--radius-md);
    border: 1px solid rgba(124, 58, 237, 0.4);
    background: rgba(124, 58, 237, 0.1);
    color: var(--text-primary);
    text-align: left;
    margin-bottom: 20px;
    transition: all 0.2s;
  }
  .notif-banner:hover:not(:disabled) {
    background: rgba(124, 58, 237, 0.18);
    border-color: rgba(124, 58, 237, 0.6);
  }
  .notif-banner:disabled { cursor: default; }
  .notif-banner.granted {
    border-color: rgba(16, 185, 129, 0.4);
    background: rgba(16, 185, 129, 0.08);
  }
  .notif-banner.denied {
    border-color: rgba(239, 68, 68, 0.3);
    background: rgba(239, 68, 68, 0.07);
  }
  .notif-icon { font-size: 20px; flex-shrink: 0; }
  .notif-text {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .notif-text strong { font-size: 14px; font-weight: 600; }
  .notif-text span { font-size: 12px; color: var(--text-secondary); }
  .notif-cta { font-size: 13px; font-weight: 600; color: var(--accent-light); flex-shrink: 0; }

  /* Stats */
  .stats {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin-bottom: 20px;
  }
  .stat {
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    padding: 14px 10px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .stat-urgent {
    border-color: rgba(239, 68, 68, 0.35);
    background: rgba(239, 68, 68, 0.06);
  }
  .stat-num { font-size: 24px; font-weight: 700; line-height: 1; }
  .stat-lbl { font-size: 11px; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; }

  /* Add Form */
  .form-wrapper { margin-bottom: 20px; }

  .add-btn {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 14px 18px;
    background: transparent;
    border: 1.5px dashed rgba(124, 58, 237, 0.4);
    border-radius: var(--radius-md);
    color: var(--accent-light);
    font-size: 15px;
    font-weight: 500;
    transition: all 0.2s;
  }
  .add-btn:hover {
    background: rgba(124, 58, 237, 0.08);
    border-color: rgba(124, 58, 237, 0.7);
  }
  .plus {
    width: 26px;
    height: 26px;
    background: rgba(124, 58, 237, 0.2);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 18px;
    line-height: 1;
  }

  .form-card {
    background: var(--bg-card);
    border: 1px solid var(--border-hover);
    border-radius: var(--radius-lg);
    padding: 20px;
  }
  .form-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 18px;
    font-size: 15px;
    font-weight: 600;
  }
  .close-btn {
    background: transparent;
    color: var(--text-muted);
    font-size: 16px;
    padding: 4px 8px;
    border-radius: var(--radius-sm);
    transition: color 0.15s;
  }
  .close-btn:hover { color: var(--text-primary); }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 14px;
  }
  label {
    font-size: 12px;
    color: var(--text-secondary);
    font-weight: 500;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  input, select {
    padding: 10px 12px;
    background: var(--bg-secondary);
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    color: var(--text-primary);
    font-size: 14px;
    transition: border-color 0.2s;
  }
  input:focus, select:focus {
    border-color: rgba(124, 58, 237, 0.6);
    box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.1);
  }
  select option { background: var(--bg-secondary); }

  .form-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .form-actions { display: flex; gap: 10px; margin-top: 4px; }

  .btn-cancel {
    flex: 1;
    padding: 11px;
    background: transparent;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    color: var(--text-secondary);
    font-size: 14px;
    transition: all 0.15s;
  }
  .btn-cancel:hover { background: rgba(255,255,255,0.05); color: var(--text-primary); }

  .btn-submit {
    flex: 2;
    padding: 11px;
    background: var(--accent);
    border-radius: var(--radius-sm);
    color: #fff;
    font-size: 14px;
    font-weight: 600;
    transition: all 0.15s;
  }
  .btn-submit:hover { background: var(--accent-light); }
  .btn-submit:active { transform: scale(0.98); }

  /* Filter */
  .filters {
    display: flex;
    gap: 6px;
    margin-bottom: 16px;
    flex-wrap: wrap;
  }
  .filter-btn {
    padding: 7px 14px;
    font-size: 13px;
    background: transparent;
    border: 1px solid var(--border);
    border-radius: 20px;
    color: var(--text-secondary);
    transition: all 0.15s;
  }
  .filter-btn:hover { border-color: var(--border-hover); color: var(--text-primary); }
  .filter-btn.active {
    background: rgba(124, 58, 237, 0.15);
    border-color: rgba(124, 58, 237, 0.5);
    color: var(--accent-light);
    font-weight: 500;
  }

  /* Todo Cards */
  .todo-list { display: flex; flex-direction: column; gap: 8px; }

  .todo-card {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 14px 16px;
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    transition: all 0.2s;
    animation: slideIn 0.2s ease;
  }
  @keyframes slideIn {
    from { opacity: 0; transform: translateY(-6px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .todo-card:hover { border-color: var(--border-hover); background: var(--bg-card-hover); }
  .todo-card.card-urgent { border-color: rgba(239,68,68,0.4); background: rgba(239,68,68,0.05); }
  .todo-card.card-overdue { border-color: rgba(239,68,68,0.6); background: rgba(239,68,68,0.08); }
  .todo-card.card-warning { border-color: rgba(245,158,11,0.35); background: rgba(245,158,11,0.04); }
  .todo-card.done { opacity: 0.45; }

  .check-btn {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 1.5px solid var(--border-hover);
    background: transparent;
    color: var(--success);
    font-size: 13px;
    font-weight: 700;
    flex-shrink: 0;
    margin-top: 1px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.15s;
  }
  .check-btn:hover { border-color: var(--success); background: rgba(16,185,129,0.1); }
  .check-btn.checked { background: var(--success); border-color: var(--success); color: #fff; }

  .todo-body { flex: 1; min-width: 0; }
  .todo-title {
    font-size: 15px;
    font-weight: 500;
    color: var(--text-primary);
    margin-bottom: 6px;
    line-height: 1.4;
  }
  .done .todo-title { text-decoration: line-through; color: var(--text-muted); }

  .todo-meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }
  .deadline-text { font-size: 12px; color: var(--text-secondary); }
  .deadline-text.dl-urgent { color: var(--danger-light); font-weight: 500; }
  .deadline-text.dl-warning { color: var(--warning-light); font-weight: 500; }

  .priority-badge {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 20px;
  }
  .priority-badge.priority-tinggi { background: rgba(239,68,68,0.12); color: var(--danger-light); }
  .priority-badge.priority-sedang { background: rgba(245,158,11,0.12); color: var(--warning-light); }
  .priority-badge.priority-rendah { background: rgba(16,185,129,0.12); color: var(--success-light); }

  .badge {
    font-size: 11px;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 20px;
  }
  .badge-urgent {
    background: rgba(239,68,68,0.2);
    color: var(--danger-light);
    animation: pulse 1.5s infinite;
  }
  .badge-overdue { background: rgba(239,68,68,0.25); color: #fca5a5; }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.6; }
  }

  .delete-btn {
    background: transparent;
    color: var(--text-muted);
    font-size: 14px;
    padding: 4px 6px;
    border-radius: var(--radius-sm);
    flex-shrink: 0;
    opacity: 0;
    transition: all 0.15s;
  }
  .todo-card:hover .delete-btn { opacity: 1; }
  .delete-btn:hover { color: var(--danger); background: rgba(239,68,68,0.1); }

  /* Empty state */
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 48px 16px;
    color: var(--text-muted);
    text-align: center;
  }
  .empty-icon { font-size: 40px; margin-bottom: 8px; opacity: 0.7; }
  .empty p { font-size: 15px; font-weight: 500; color: var(--text-secondary); }
  .empty small { font-size: 13px; }

  .footer-hint {
    text-align: center;
    font-size: 12px;
    color: var(--text-muted);
    margin-top: 24px;
  }

  @media (max-width: 400px) {
    .stats { grid-template-columns: repeat(2, 1fr); }
    .form-row { grid-template-columns: 1fr; }
  }
</style>