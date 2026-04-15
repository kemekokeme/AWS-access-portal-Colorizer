'use strict';

const STORAGE_PREFIX = 'awscc_';
const DISABLED_PREFIX = 'awsccd_';
const PRESET_COLORS = [
  { color: '#37475a', label: 'AWS Dark' },
  { color: '#2e3a6e', label: 'Navy' },
  { color: '#1a5ca8', label: 'Blue' },
  { color: '#2d6a4f', label: 'Green' },
  { color: '#a63a20', label: 'Red' },
  { color: '#6a2fbd', label: 'Purple' },
  { color: '#b85c00', label: 'Orange' },
  { color: '#8e2e7a', label: 'Magenta' },
  { color: '#455a64', label: 'Gray' },
];

let detectedAccountId = null;
let detectedRoleName = null;
let currentColor = '#232f3e';

function makeStorageKey(accountId, roleName) {
  return STORAGE_PREFIX + accountId + '_' + roleName;
}

function parseStorageKey(key) {
  if (!key.startsWith(STORAGE_PREFIX)) return null;
  const body = key.slice(STORAGE_PREFIX.length);
  const sepIdx = body.indexOf('_');
  if (sepIdx === -1) return null;
  return {
    accountId: body.slice(0, sepIdx),
    roleName: body.slice(sepIdx + 1),
  };
}

function showStatus(message, isError = false) {
  const el = document.getElementById('status-message');
  el.textContent = message;
  el.className = isError ? 'error' : '';
  setTimeout(() => {
    el.textContent = '';
    el.className = '';
  }, 3000);
}

function isValidHex(str) {
  return /^#[0-9a-fA-F]{6}$/.test(str);
}


function setColorUI(color) {
  currentColor = color;
  document.getElementById('color-picker').value = color;
  document.getElementById('color-hex').value = color;
  document.getElementById('color-hex').classList.remove('invalid');
  document.getElementById('nav-preview').style.backgroundColor = color;
  document.querySelectorAll('.preset-color').forEach((el) => {
    el.classList.toggle('selected', el.dataset.color === color);
  });
}

function buildPresets() {
  const container = document.getElementById('preset-colors');
  PRESET_COLORS.forEach(({ color, label }) => {
    const btn = document.createElement('button');
    btn.className = 'preset-color';
    btn.dataset.color = color;
    btn.title = label + ' ' + color;
    btn.style.backgroundColor = color;
    btn.addEventListener('click', () => setColorUI(color));
    container.appendChild(btn);
  });
}

function updateAccountInfoUI(accountId, roleName) {
  const accountEl = document.getElementById('detected-account');
  const roleEl = document.getElementById('detected-role');
  const saveBtn = document.getElementById('btn-save');

  if (accountId) {
    accountEl.textContent = accountId;
    accountEl.classList.remove('not-detected');
  } else {
    accountEl.textContent = '未検出';
    accountEl.classList.add('not-detected');
  }

  if (roleName) {
    roleEl.textContent = roleName;
    roleEl.classList.remove('not-detected');
  } else {
    roleEl.textContent = '未検出';
    roleEl.classList.add('not-detected');
  }

  saveBtn.disabled = !(accountId && roleName);
}


function renderMappings(items, disabledSet = new Set()) {
  const list = document.getElementById('mapping-list');
  list.innerHTML = '';

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-message';
    empty.textContent = '保存されたカラーはありません';
    list.appendChild(empty);
    return;
  }

  items.forEach(({ key, accountId, roleName, color }) => {
    const disabled = disabledSet.has(key.slice(STORAGE_PREFIX.length));
    const item = document.createElement('div');
    item.className = disabled ? 'mapping-item mapping-item--disabled' : 'mapping-item';

    const swatch = document.createElement('div');
    swatch.className = 'mapping-swatch';
    swatch.style.backgroundColor = color;

    const text = document.createElement('div');
    text.className = 'mapping-text';

    const accountSpan = document.createElement('div');
    accountSpan.className = 'mapping-account';
    accountSpan.textContent = accountId;

    const roleSpan = document.createElement('div');
    roleSpan.className = 'mapping-role';
    roleSpan.title = roleName;
    roleSpan.textContent = roleName;

    text.appendChild(accountSpan);
    text.appendChild(roleSpan);

    const editBtn = document.createElement('button');
    editBtn.className = 'mapping-edit';
    editBtn.textContent = '✎';
    editBtn.title = '編集';
    editBtn.addEventListener('click', () => {
      item.innerHTML = '';
      item.classList.add('mapping-item--editing');

      const form = document.createElement('div');
      form.className = 'mapping-edit-form';

      const accountInput = document.createElement('input');
      accountInput.type = 'text';
      accountInput.className = 'mapping-edit-input';
      accountInput.value = accountId;
      accountInput.placeholder = 'アカウント ID';

      const roleInput = document.createElement('input');
      roleInput.type = 'text';
      roleInput.className = 'mapping-edit-input';
      roleInput.value = roleName;
      roleInput.placeholder = 'ロール名';

      const colorRow = document.createElement('div');
      colorRow.className = 'mapping-edit-color-row';

      const colorInput = document.createElement('input');
      colorInput.type = 'color';
      colorInput.className = 'mapping-edit-color';
      colorInput.value = color;

      const hexInput = document.createElement('input');
      hexInput.type = 'text';
      hexInput.className = 'mapping-edit-input';
      hexInput.value = color;
      hexInput.placeholder = '#rrggbb';
      hexInput.maxLength = 7;

      colorInput.addEventListener('input', () => { hexInput.value = colorInput.value; });
      hexInput.addEventListener('input', () => {
        if (isValidHex(hexInput.value)) colorInput.value = hexInput.value;
      });

      colorRow.appendChild(colorInput);
      colorRow.appendChild(hexInput);

      const actions = document.createElement('div');
      actions.className = 'mapping-edit-actions';

      const saveBtn = document.createElement('button');
      saveBtn.className = 'mapping-edit-save';
      saveBtn.textContent = '保存';
      saveBtn.addEventListener('click', () => {
        const newAccountId = accountInput.value.trim();
        const newRoleName = roleInput.value.trim();
        const newColor = isValidHex(hexInput.value) ? hexInput.value : colorInput.value;
        if (!newAccountId || !newRoleName) {
          showStatus('アカウント ID とロール名は必須です', true);
          return;
        }
        const newKey = makeStorageKey(newAccountId, newRoleName);
        const oldDisabledKey = DISABLED_PREFIX + key.slice(STORAGE_PREFIX.length);
        chrome.storage.sync.remove([key, oldDisabledKey], () => {
          chrome.storage.sync.set({ [newKey]: newColor }, () => {
            loadMappings();
            showStatus('更新しました');
          });
        });
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'mapping-edit-cancel';
      cancelBtn.textContent = 'キャンセル';
      cancelBtn.addEventListener('click', () => { loadMappings(); });

      actions.appendChild(saveBtn);
      actions.appendChild(cancelBtn);

      form.appendChild(accountInput);
      form.appendChild(roleInput);
      form.appendChild(colorRow);
      form.appendChild(actions);
      item.appendChild(form);
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'mapping-delete';
    deleteBtn.textContent = '×';
    deleteBtn.title = '削除';
    deleteBtn.addEventListener('click', () => {
      const disabledKey = DISABLED_PREFIX + key.slice(STORAGE_PREFIX.length);
      chrome.storage.sync.remove([key, disabledKey], () => {
        loadMappings();
        showStatus('マッピングを削除しました');
      });
    });

    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'mapping-toggle ' + (disabled ? 'off' : 'on');
    toggleBtn.textContent = disabled ? 'OFF' : 'ON';
    toggleBtn.title = disabled ? 'クリックして有効にする' : 'クリックして無効にする';
    toggleBtn.addEventListener('click', () => {
      const body = key.slice(STORAGE_PREFIX.length);
      const disabledKey = DISABLED_PREFIX + body;
      if (disabled) {
        chrome.storage.sync.remove([disabledKey], () => loadMappings());
      } else {
        chrome.storage.sync.set({ [disabledKey]: true }, () => loadMappings());
      }
    });

    item.appendChild(swatch);
    item.appendChild(text);
    item.appendChild(toggleBtn);
    item.appendChild(editBtn);
    item.appendChild(deleteBtn);
    list.appendChild(item);
  });
}


function loadMappings() {
  chrome.storage.sync.get(null, (allItems) => {
    const mappings = [];
    const disabledSet = new Set();
    Object.keys(allItems).forEach((key) => {
      if (key.startsWith(DISABLED_PREFIX)) {
        disabledSet.add(key.slice(DISABLED_PREFIX.length));
        return;
      }
      if (!key.startsWith(STORAGE_PREFIX)) return;
      const parsed = parseStorageKey(key);
      if (!parsed) return;
      mappings.push({
        key,
        accountId: parsed.accountId,
        roleName: parsed.roleName,
        color: allItems[key],
      });
    });
    renderMappings(mappings, disabledSet);
  });
}

function exportMappings() {
  chrome.storage.sync.get(null, (allItems) => {
    const data = [];
    Object.keys(allItems).forEach((key) => {
      if (!key.startsWith(STORAGE_PREFIX)) return;
      const parsed = parseStorageKey(key);
      if (!parsed) return;
      data.push({
        accountId: parsed.accountId,
        roleName: parsed.roleName,
        color: allItems[key],
      });
    });
    if (data.length === 0) {
      showStatus('エクスポートするデータがありません', true);
      return;
    }
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'awscc-colors.json';
    a.click();
    URL.revokeObjectURL(url);
    showStatus(`${data.length} 件をエクスポートしました`);
  });
}

async function getActiveTab() {
  return new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs[0] || null);
    });
  });
}


async function sendToContentScript(message) {
  const tab = await getActiveTab();
  if (!tab) return null;
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tab.id, message, (response) => {
      if (chrome.runtime.lastError) {
        resolve(null);
      } else {
        resolve(response);
      }
    });
  });
}


async function init() {
  buildPresets();
  setColorUI(currentColor);

  const info = await sendToContentScript({ action: 'getAccountInfo' });
  if (info) {
    detectedAccountId = info.accountId;
    detectedRoleName = info.roleName;
    updateAccountInfoUI(info.accountId, info.roleName);

    if (info.accountId) {
      const exactKey = info.roleName ? makeStorageKey(info.accountId, info.roleName) : null;
      const wildcardKey = makeStorageKey(info.accountId, '*');
      const keysToFetch = [...(exactKey ? [exactKey] : []), wildcardKey];
      chrome.storage.sync.get(keysToFetch, (result) => {
        if (exactKey && result[exactKey]) {
          setColorUI(result[exactKey]);
        } else if (result[wildcardKey]) {
          setColorUI(result[wildcardKey]);
        }
      });
    }
  } else {
    updateAccountInfoUI(null, null);
    showStatus('このページでは情報を検出できませんでした', true);
  }

  loadMappings();

  document.getElementById('color-picker').addEventListener('input', (e) => {
    setColorUI(e.target.value);
  });

  document.getElementById('color-hex').addEventListener('input', (e) => {
    const val = e.target.value.trim();
    const hexEl = document.getElementById('color-hex');
    if (isValidHex(val)) {
      hexEl.classList.remove('invalid');
      currentColor = val;
      document.getElementById('color-picker').value = val;
      document.getElementById('nav-preview').style.backgroundColor = val;
      document.querySelectorAll('.preset-color').forEach((el) => {
        el.classList.toggle('selected', el.dataset.color === val);
      });
    } else {
      hexEl.classList.add('invalid');
    }
  });

  document.getElementById('btn-apply').addEventListener('click', async () => {
    const resp = await sendToContentScript({ action: 'applyColor', color: currentColor });
    if (resp && resp.success) {
      showStatus('色を適用しました');
    } else {
      showStatus('適用に失敗しました。AWS コンソールのページで試してください。', true);
    }
  });

  document.getElementById('btn-save').addEventListener('click', () => {
    if (!detectedAccountId || !detectedRoleName) {
      showStatus('アカウント情報が検出できていません', true);
      return;
    }
    const key = makeStorageKey(detectedAccountId, detectedRoleName);
    chrome.storage.sync.set({ [key]: currentColor }, () => {
      showStatus('保存しました！次回ログイン時から自動適用されます');
      loadMappings();
    });
  });

  document.getElementById('btn-export').addEventListener('click', exportMappings);

  document.getElementById('import-file-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = JSON.parse(evt.target.result);
        if (!Array.isArray(data)) throw new Error('invalid format');

        const validEntries = [];
        let skipped = 0;
        data.forEach((entry) => {
          const { accountId, roleName, color } = entry;
          if (
            typeof accountId === 'string' && accountId.length > 0 &&
            typeof roleName === 'string' && roleName.length > 0 &&
            isValidHex(color)
          ) {
            validEntries.push({ key: makeStorageKey(accountId, roleName), accountId, roleName, color });
          } else {
            skipped++;
          }
        });

        if (validEntries.length === 0) {
          showStatus('有効なデータが見つかりませんでした', true);
          e.target.value = '';
          return;
        }

        const allKeys = validEntries.map((v) => v.key);
        chrome.storage.sync.get(allKeys, (existing) => {
          const overwriteEntries = validEntries.filter((v) => v.key in existing);

          const doImport = () => {
            const toStore = {};
            validEntries.forEach((v) => { toStore[v.key] = v.color; });
            chrome.storage.sync.set(toStore, () => {
              loadMappings();
              const total = validEntries.length;
              const msg = skipped > 0
                ? `${total} 件をインポートしました（${skipped} 件スキップ）`
                : `${total} 件をインポートしました`;
              showStatus(msg);
            });
          };

          if (overwriteEntries.length === 0) {
            doImport();
          } else {
            const lines = overwriteEntries.map((v) => `・${v.accountId} / ${v.roleName}`).join('\n');
            const confirmed = window.confirm(
              `以下 ${overwriteEntries.length} 件は既存の保存済みカラーを上書きします。よろしいですか？\n\n${lines}`
            );
            if (confirmed) {
              doImport();
            } else {
              showStatus('インポートをキャンセルしました');
            }
          }
        });
      } catch (_err) {
        showStatus('インポートに失敗しました（不正な形式）', true);
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });
}

document.addEventListener('DOMContentLoaded', init);
