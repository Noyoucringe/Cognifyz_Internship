const apiBase = '/api/tasks';

const taskForm = document.getElementById('taskForm');
const taskIdInput = document.getElementById('taskId');
const titleInput = document.getElementById('title');
const categoryInput = document.getElementById('category');
const statusInput = document.getElementById('status');
const dueDateInput = document.getElementById('dueDate');
const formMessage = document.getElementById('formMessage');
const submitBtn = document.getElementById('submitBtn');
const cancelEditBtn = document.getElementById('cancelEdit');
const formTitle = document.getElementById('formTitle');
const taskList = document.getElementById('taskList');
const refreshBtn = document.getElementById('refreshBtn');
const taskCardTemplate = document.getElementById('taskCardTemplate');

function setMessage(text, kind) {
  formMessage.textContent = text;
  formMessage.className = 'message';
  if (kind) {
    formMessage.classList.add(kind);
  }
}

function resetForm() {
  taskForm.reset();
  taskIdInput.value = '';
  formTitle.textContent = 'Create Task';
  submitBtn.textContent = 'Create Task';
  cancelEditBtn.hidden = true;
}

function getPayloadFromForm() {
  return {
    title: titleInput.value.trim(),
    category: categoryInput.value.trim(),
    status: statusInput.value,
    dueDate: dueDateInput.value
  };
}

function hydrateForm(task) {
  taskIdInput.value = String(task.id);
  titleInput.value = task.title;
  categoryInput.value = task.category;
  statusInput.value = task.status;
  dueDateInput.value = task.dueDate;

  formTitle.textContent = `Edit Task #${task.id}`;
  submitBtn.textContent = 'Update Task';
  cancelEditBtn.hidden = false;
}

async function fetchTasks() {
  const response = await fetch(apiBase);
  if (!response.ok) {
    throw new Error('Unable to fetch tasks.');
  }

  const result = await response.json();
  return result.data;
}

async function createTask(payload) {
  const response = await fetch(apiBase, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const body = await response.json();
    throw new Error((body.errors || ['Create failed.']).join(' '));
  }

  return response.json();
}

async function updateTask(id, payload) {
  const response = await fetch(`${apiBase}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const body = await response.json();
    throw new Error((body.errors || [body.error || 'Update failed.']).join(' '));
  }

  return response.json();
}

async function deleteTask(id) {
  const response = await fetch(`${apiBase}/${id}`, {
    method: 'DELETE'
  });

  if (!response.ok) {
    const body = await response.json();
    throw new Error(body.error || 'Delete failed.');
  }
}

function buildCard(task) {
  const fragment = taskCardTemplate.content.cloneNode(true);
  const card = fragment.querySelector('.task-card');

  const title = fragment.querySelector('.task-title');
  const badge = fragment.querySelector('.badge');
  const category = fragment.querySelector('.category');
  const dueDate = fragment.querySelector('.due-date');
  const editBtn = fragment.querySelector('.edit-btn');
  const deleteBtn = fragment.querySelector('.delete-btn');

  title.textContent = task.title;
  badge.textContent = task.status;
  category.textContent = `Category: ${task.category}`;
  dueDate.textContent = `Due: ${task.dueDate}`;

  editBtn.addEventListener('click', () => {
    hydrateForm(task);
    setMessage('Editing selected task.', 'success');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  deleteBtn.addEventListener('click', async () => {
    const confirmed = window.confirm(`Delete task #${task.id}?`);
    if (!confirmed) {
      return;
    }

    try {
      await deleteTask(task.id);
      setMessage('Task deleted.', 'success');
      if (Number(taskIdInput.value) === task.id) {
        resetForm();
      }
      await renderTaskList();
    } catch (error) {
      setMessage(error.message, 'error');
    }
  });

  return card;
}

async function renderTaskList() {
  try {
    const tasks = await fetchTasks();
    taskList.innerHTML = '';

    if (tasks.length === 0) {
      taskList.innerHTML = '<p class="empty">No tasks found. Create one using the form.</p>';
      return;
    }

    tasks.forEach((task) => {
      taskList.appendChild(buildCard(task));
    });
  } catch (error) {
    taskList.innerHTML = '<p class="empty">Failed to load tasks from API.</p>';
    setMessage(error.message, 'error');
  }
}

taskForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = getPayloadFromForm();

  try {
    const editingId = taskIdInput.value;

    if (editingId) {
      await updateTask(editingId, payload);
      setMessage(`Task #${editingId} updated successfully.`, 'success');
    } else {
      await createTask(payload);
      setMessage('Task created successfully.', 'success');
    }

    resetForm();
    await renderTaskList();
  } catch (error) {
    setMessage(error.message, 'error');
  }
});

cancelEditBtn.addEventListener('click', () => {
  resetForm();
  setMessage('Edit cancelled.', 'success');
});

refreshBtn.addEventListener('click', async () => {
  await renderTaskList();
  setMessage('Task list refreshed from API.', 'success');
});

renderTaskList();
