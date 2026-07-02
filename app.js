const STORAGE_CATEGORIES = 'assetTracker_categories_v1';
const STORAGE_ENTRIES = 'assetTracker_entries_v1';

const DEFAULT_CATEGORIES = [
  { id: 'cash', label: '現金', type: 'asset' },
  { id: 'bank', label: '銀行預金', type: 'asset' },
  { id: 'investment', label: '証券・投資', type: 'asset' },
  { id: 'crypto', label: '暗号資産', type: 'asset' },
  { id: 'liability', label: 'ローン・負債', type: 'liability' },
];

let categories = loadCategories();
let entries = loadEntries();
let editingId = null;
let trendChart = null;
let breakdownChart = null;

function loadCategories() {
  const raw = localStorage.getItem(STORAGE_CATEGORIES);
  return raw ? JSON.parse(raw) : structuredClone(DEFAULT_CATEGORIES);
}
function saveCategories() {
  localStorage.setItem(STORAGE_CATEGORIES, JSON.stringify(categories));
}
function loadEntries() {
  const raw = localStorage.getItem(STORAGE_ENTRIES);
  return raw ? JSON.parse(raw) : [];
}
function saveEntries() {
  localStorage.setItem(STORAGE_ENTRIES, JSON.stringify(entries));
}

function calcTotal(entry) {
  return Object.values(entry.values).reduce((sum, v) => {
    return sum + (v.type === 'liability' ? -v.amount : v.amount);
  }, 0);
}

function formatYen(n) {
  const sign = n < 0 ? '−' : '';
  return sign + '¥' + Math.abs(Math.round(n)).toLocaleString('ja-JP');
}

// ---------- Navigation ----------
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});
function switchView(viewId) {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === viewId));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.view === viewId));
  if (viewId === 'view-chart') renderCharts();
  if (viewId === 'view-history') renderHistory();
  if (viewId === 'view-add') renderAddForm();
}

// ---------- Add form ----------
function renderAddForm() {
  renderCategoryFields();
  renderCategoryManager();
  if (!editingId) {
    document.getElementById('f-date').valueAsDate = new Date();
  }
}

function renderCategoryFields() {
  const wrap = document.getElementById('categoryFields');
  wrap.innerHTML = '';
  categories.forEach(cat => {
    const div = document.createElement('div');
    div.className = 'category-field' + (cat.type === 'liability' ? ' liability' : '');
    const label = document.createElement('label');
    label.innerHTML = `<span class="cat-label">${cat.label}</span>`;
    const input = document.createElement('input');
    input.type = 'number';
    input.step = '1';
    input.placeholder = '0';
    input.dataset.catId = cat.id;
    input.id = 'catinput-' + cat.id;
    label.appendChild(input);
    div.appendChild(label);
    wrap.appendChild(div);
  });
}

function renderCategoryManager() {
  const wrap = document.getElementById('categoryManager');
  wrap.innerHTML = '';
  categories.forEach(cat => {
    const row = document.createElement('div');
    row.className = 'category-row';
    row.innerHTML = `<span>${cat.label}（${cat.type === 'asset' ? '資産' : '負債'}）</span>`;
    const delBtn = document.createElement('button');
    delBtn.className = 'del-cat';
    delBtn.textContent = '削除';
    delBtn.addEventListener('click', () => {
      if (confirm(`「${cat.label}」を削除しますか？（既存の記録の数値は保持されます）`)) {
        categories = categories.filter(c => c.id !== cat.id);
        saveCategories();
        renderAddForm();
      }
    });
    row.appendChild(delBtn);
    wrap.appendChild(row);
  });
}

document.getElementById('addCategoryBtn').addEventListener('click', () => {
  const nameInput = document.getElementById('newCategoryName');
  const typeSelect = document.getElementById('newCategoryType');
  const name = nameInput.value.trim();
  if (!name) return;
  const id = 'c_' + Date.now();
  categories.push({ id, label: name, type: typeSelect.value });
  saveCategories();
  nameInput.value = '';
  renderAddForm();
});

document.getElementById('entryForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const date = document.getElementById('f-date').value;
  const memo = document.getElementById('f-memo').value.trim();
  const values = {};
  categories.forEach(cat => {
    const input = document.getElementById('catinput-' + cat.id);
    const amount = input && input.value ? Number(input.value) : 0;
    values[cat.id] = { label: cat.label, type: cat.type, amount };
  });

  if (editingId) {
    const idx = entries.findIndex(en => en.id === editingId);
    if (idx !== -1) entries[idx] = { id: editingId, date, memo, values };
    editingId = null;
  } else {
    entries.push({ id: 'e_' + Date.now(), date, memo, values });
  }
  saveEntries();
  document.getElementById('entryForm').reset();
  switchView('view-chart');
});

// ---------- History ----------
function renderHistory() {
  const wrap = document.getElementById('historyList');
  wrap.innerHTML = '';
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
  if (sorted.length === 0) {
    wrap.innerHTML = '<p class="empty-hint">まだ記録がありません。</p>';
    return;
  }
  sorted.forEach(entry => {
    const div = document.createElement('div');
    div.className = 'history-item';
    const breakdown = Object.values(entry.values)
      .map(v => `${v.label}: ${v.type === 'liability' ? '−' : ''}${formatYen(v.amount).replace('−', '')}`)
      .join(' / ');
    div.innerHTML = `
      <div class="history-item-top">
        <span class="history-date">${entry.date}</span>
        <span class="history-total">${formatYen(calcTotal(entry))}</span>
      </div>
      ${entry.memo ? `<div class="history-memo">${entry.memo}</div>` : ''}
      <div class="history-breakdown">${breakdown}</div>
      <div class="history-actions">
        <button class="edit-btn">編集</button>
        <button class="del-btn">削除</button>
      </div>
    `;
    div.querySelector('.edit-btn').addEventListener('click', () => startEdit(entry));
    div.querySelector('.del-btn').addEventListener('click', () => {
      if (confirm('この記録を削除しますか？')) {
        entries = entries.filter(en => en.id !== entry.id);
        saveEntries();
        renderHistory();
      }
    });
    wrap.appendChild(div);
  });
}

function startEdit(entry) {
  editingId = entry.id;
  switchView('view-add');
  document.getElementById('f-date').value = entry.date;
  document.getElementById('f-memo').value = entry.memo || '';
  Object.entries(entry.values).forEach(([catId, v]) => {
    const input = document.getElementById('catinput-' + catId);
    if (input) input.value = v.amount || '';
  });
}

// ---------- Charts ----------
function renderCharts() {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  document.getElementById('emptyHint').hidden = sorted.length > 0;

  const latest = sorted[sorted.length - 1];
  const netNow = latest ? calcTotal(latest) : 0;
  document.getElementById('netNow').textContent = formatYen(netNow);

  const deltaEl = document.getElementById('netDelta');
  if (sorted.length >= 2) {
    const prev = calcTotal(sorted[sorted.length - 2]);
    const delta = netNow - prev;
    deltaEl.textContent = `前回比 ${delta >= 0 ? '+' : ''}${formatYen(delta)}`;
    deltaEl.className = 'netnow-delta ' + (delta >= 0 ? 'up' : 'down');
  } else {
    deltaEl.textContent = '';
    deltaEl.className = 'netnow-delta';
  }

  const ctxTrend = document.getElementById('trendChart');
  const trendData = {
    labels: sorted.map(e => e.date),
    datasets: [{
      label: '純資産',
      data: sorted.map(e => calcTotal(e)),
      borderColor: '#1f6feb',
      backgroundColor: 'rgba(31,111,235,0.15)',
      fill: true,
      tension: 0.25,
      pointRadius: 3,
    }],
  };
  if (trendChart) trendChart.destroy();
  trendChart = new Chart(ctxTrend, {
    type: 'line',
    data: trendData,
    options: chartBaseOptions(),
  });

  const ctxBreak = document.getElementById('breakdownChart');
  if (breakdownChart) breakdownChart.destroy();
  if (latest) {
    const labels = Object.values(latest.values).map(v => v.label);
    const data = Object.values(latest.values).map(v => v.amount);
    const colors = labels.map((_, i) => `hsl(${(i * 47) % 360}, 65%, 55%)`);
    breakdownChart = new Chart(ctxBreak, {
      type: 'doughnut',
      data: { labels, datasets: [{ data, backgroundColor: colors, borderWidth: 0 }] },
      options: {
        plugins: { legend: { position: 'bottom', labels: { color: '#eef2f8', boxWidth: 12, font: { size: 11 } } } },
      },
    });
  }
}

function chartBaseOptions() {
  return {
    scales: {
      x: { ticks: { color: '#9aa7bd', font: { size: 10 } }, grid: { color: '#2a3448' } },
      y: { ticks: { color: '#9aa7bd', font: { size: 10 } }, grid: { color: '#2a3448' } },
    },
    plugins: { legend: { display: false } },
  };
}

// ---------- Init ----------
renderCharts();
