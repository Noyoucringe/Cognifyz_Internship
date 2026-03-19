const TOKEN_KEY = 'task6_jwt_token';

const registerForm = document.getElementById('registerForm');
const loginForm = document.getElementById('loginForm');
const meBtn = document.getElementById('meBtn');
const logoutBtn = document.getElementById('logoutBtn');
const authMessage = document.getElementById('authMessage');

const entryForm = document.getElementById('entryForm');
const entryIdInput = document.getElementById('entryId');
const entryTitleInput = document.getElementById('entryTitle');
const entryContentInput = document.getElementById('entryContent');
const entrySubmit = document.getElementById('entrySubmit');
const cancelEntryEdit = document.getElementById('cancelEntryEdit');
const loadEntriesBtn = document.getElementById('loadEntriesBtn');
const entryMessage = document.getElementById('entryMessage');
const entryList = document.getElementById('entryList');

function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

function setMessage(target, text, kind) {
  target.textContent = text;
  target.className = 'message';
  if (kind) {
    target.classList.add(kind);
  }
}

async function apiRequest(url, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.headers || {})
  };

  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url, {
    ...options,
    headers
  });

  if (response.status === 204) {
    return null;
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || (data.errors || ['Request failed.']).join(' '));
  }

  return data;
}

function resetEntryForm() {
  entryForm.reset();
  entryIdInput.value = '';
  entrySubmit.textContent = 'Create Entry';
  cancelEntryEdit.hidden = true;
}

function setEntryEditMode(entry) {
  entryIdInput.value = String(entry.id);
  entryTitleInput.value = entry.title;
  entryContentInput.value = entry.content;
  entrySubmit.textContent = 'Update Entry';
  cancelEntryEdit.hidden = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderEntries(entries) {
  entryList.innerHTML = '';
  if (entries.length === 0) {
    entryList.innerHTML = '<p class="empty">No entries yet. Create your first secure form entry.</p>';
    return;
  }

  entries.forEach((entry) => {
    const card = document.createElement('article');
    card.className = 'entry-card';
    card.innerHTML = `
      <h4>${entry.title}</h4>
      <p>${entry.content}</p>
      <p class="meta">Created: ${entry.createdAt} | Updated: ${entry.updatedAt}</p>
      <div class="entry-actions">
        <button type="button" class="ghost edit">Edit</button>
        <button type="button" class="danger delete">Delete</button>
      </div>
    `;

    card.querySelector('.edit').addEventListener('click', () => {
      setEntryEditMode(entry);
      setMessage(entryMessage, 'Editing selected entry.', 'success');
    });

    card.querySelector('.delete').addEventListener('click', async () => {
      const confirmed = window.confirm(`Delete entry #${entry.id}?`);
      if (!confirmed) {
        return;
      }

      try {
        await apiRequest(`/api/forms/${entry.id}`, { method: 'DELETE' });
        setMessage(entryMessage, 'Entry deleted.', 'success');
        if (Number(entryIdInput.value) === entry.id) {
          resetEntryForm();
        }
        await loadEntries();
      } catch (error) {
        setMessage(entryMessage, error.message, 'error');
      }
    });

    entryList.appendChild(card);
  });
}

async function loadEntries() {
  try {
    const result = await apiRequest('/api/forms');
    renderEntries(result.data);
  } catch (error) {
    renderEntries([]);
    setMessage(entryMessage, error.message, 'error');
  }
}

registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const username = document.getElementById('regUsername').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;

  try {
    await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password })
    });
    registerForm.reset();
    setMessage(authMessage, 'Registration successful. You can now login.', 'success');
  } catch (error) {
    setMessage(authMessage, error.message, 'error');
  }
});

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const login = document.getElementById('loginField').value.trim();
  const password = document.getElementById('loginPassword').value;

  try {
    const result = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ login, password })
    });
    setToken(result.token);
    loginForm.reset();
    setMessage(authMessage, `Logged in as ${result.user.username}.`, 'success');
    await loadEntries();
  } catch (error) {
    setMessage(authMessage, error.message, 'error');
  }
});

meBtn.addEventListener('click', async () => {
  try {
    const result = await apiRequest('/api/auth/me');
    setMessage(authMessage, `Authenticated user: ${result.data.username} (${result.data.email})`, 'success');
  } catch (error) {
    setMessage(authMessage, error.message, 'error');
  }
});

logoutBtn.addEventListener('click', () => {
  setToken('');
  setMessage(authMessage, 'Logged out. Token removed from browser storage.', 'success');
  renderEntries([]);
  resetEntryForm();
});

entryForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const payload = {
    title: entryTitleInput.value.trim(),
    content: entryContentInput.value.trim()
  };

  try {
    const entryId = entryIdInput.value;
    if (entryId) {
      await apiRequest(`/api/forms/${entryId}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      setMessage(entryMessage, `Entry #${entryId} updated.`, 'success');
    } else {
      await apiRequest('/api/forms', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      setMessage(entryMessage, 'Entry created.', 'success');
    }

    resetEntryForm();
    await loadEntries();
  } catch (error) {
    setMessage(entryMessage, error.message, 'error');
  }
});

cancelEntryEdit.addEventListener('click', () => {
  resetEntryForm();
  setMessage(entryMessage, 'Edit canceled.', 'success');
});

loadEntriesBtn.addEventListener('click', loadEntries);

if (getToken()) {
  loadEntries();
}
