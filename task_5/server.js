const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3005;

app.use(express.json());
app.use('/static', express.static(path.join(__dirname, 'public')));

let nextId = 4;
const tasks = [
  {
    id: 1,
    title: 'Build API routes',
    category: 'Backend',
    status: 'in-progress',
    dueDate: '2026-03-22'
  },
  {
    id: 2,
    title: 'Connect front-end to API',
    category: 'Frontend',
    status: 'todo',
    dueDate: '2026-03-24'
  },
  {
    id: 3,
    title: 'Verify full CRUD flow',
    category: 'Testing',
    status: 'todo',
    dueDate: '2026-03-25'
  }
];

function validatePayload(payload) {
  const errors = [];
  const title = (payload.title || '').trim();
  const category = (payload.category || '').trim();
  const status = (payload.status || '').trim();
  const dueDate = (payload.dueDate || '').trim();

  if (!title || title.length < 3) {
    errors.push('Title must be at least 3 characters long.');
  }

  if (!category) {
    errors.push('Category is required.');
  }

  if (!['todo', 'in-progress', 'done'].includes(status)) {
    errors.push('Status must be one of: todo, in-progress, done.');
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    errors.push('Due date must be in YYYY-MM-DD format.');
  }

  return {
    errors,
    normalized: {
      title,
      category,
      status,
      dueDate
    }
  };
}

app.get('/api/tasks', (req, res) => {
  res.json({ data: tasks });
});

app.get('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);
  const task = tasks.find((item) => item.id === id);

  if (!task) {
    return res.status(404).json({ error: 'Task not found.' });
  }

  res.json({ data: task });
});

app.post('/api/tasks', (req, res) => {
  const { errors, normalized } = validatePayload(req.body);

  if (errors.length > 0) {
    return res.status(400).json({ errors });
  }

  const created = {
    id: nextId++,
    ...normalized
  };

  tasks.push(created);
  res.status(201).json({ data: created });
});

app.put('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);
  const targetIndex = tasks.findIndex((item) => item.id === id);

  if (targetIndex === -1) {
    return res.status(404).json({ error: 'Task not found.' });
  }

  const { errors, normalized } = validatePayload(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ errors });
  }

  tasks[targetIndex] = {
    id,
    ...normalized
  };

  res.json({ data: tasks[targetIndex] });
});

app.delete('/api/tasks/:id', (req, res) => {
  const id = Number(req.params.id);
  const targetIndex = tasks.findIndex((item) => item.id === id);

  if (targetIndex === -1) {
    return res.status(404).json({ error: 'Task not found.' });
  }

  tasks.splice(targetIndex, 1);
  res.status(204).send();
});

app.get('/health', (req, res) => {
  res.json({ ok: true, totalTasks: tasks.length });
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Task 5 server running at http://localhost:${PORT}`);
});
