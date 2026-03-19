const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = process.env.PORT || 3006;
const JWT_SECRET = process.env.JWT_SECRET || 'task6_dev_secret_change_me';
const dbPath = path.join(__dirname, 'data', 'task6.db');

const db = new sqlite3.Database(dbPath);

function runQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(error) {
      if (error) {
        return reject(error);
      }
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function getQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) {
        return reject(error);
      }
      resolve(row);
    });
  });
}

function allQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) {
        return reject(error);
      }
      resolve(rows);
    });
  });
}

async function initializeDatabase() {
  await runQuery(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await runQuery(`
    CREATE TABLE IF NOT EXISTS form_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);
}

function sanitizeUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    createdAt: user.created_at
  };
}

function validateEntryPayload(payload) {
  const title = (payload.title || '').trim();
  const content = (payload.content || '').trim();
  const errors = [];

  if (title.length < 3) {
    errors.push('Title must be at least 3 characters long.');
  }

  if (content.length < 10) {
    errors.push('Content must be at least 10 characters long.');
  }

  return { errors, normalized: { title, content } };
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  if (!token) {
    return res.status(401).json({ error: 'Authorization token is required.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

app.use(express.json());
app.use('/static', express.static(path.join(__dirname, 'public')));

app.post('/api/auth/register', async (req, res) => {
  try {
    const username = (req.body.username || '').trim();
    const email = (req.body.email || '').trim().toLowerCase();
    const password = req.body.password || '';

    if (username.length < 3) {
      return res.status(400).json({ error: 'Username must be at least 3 characters.' });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid email address.' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const existing = await getQuery('SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
    if (existing) {
      return res.status(409).json({ error: 'User with this username or email already exists.' });
    }

    const hash = await bcrypt.hash(password, 10);
    const result = await runQuery(
      'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
      [username, email, hash]
    );

    const createdUser = await getQuery('SELECT * FROM users WHERE id = ?', [result.lastID]);
    return res.status(201).json({ data: sanitizeUser(createdUser) });
  } catch (error) {
    return res.status(500).json({ error: 'Registration failed.', detail: error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const login = (req.body.login || '').trim();
    const password = req.body.password || '';

    const user = await getQuery(
      'SELECT * FROM users WHERE username = ? OR email = ?',
      [login, login.toLowerCase()]
    );

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, email: user.email },
      JWT_SECRET,
      { expiresIn: '2h' }
    );

    return res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    return res.status(500).json({ error: 'Login failed.', detail: error.message });
  }
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const user = await getQuery('SELECT * FROM users WHERE id = ?', [req.user.id]);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.json({ data: sanitizeUser(user) });
  } catch (error) {
    return res.status(500).json({ error: 'Could not fetch user.', detail: error.message });
  }
});

app.get('/api/forms', authMiddleware, async (req, res) => {
  try {
    const rows = await allQuery(
      `SELECT id, title, content, created_at, updated_at
       FROM form_entries
       WHERE user_id = ?
       ORDER BY id DESC`,
      [req.user.id]
    );

    const data = rows.map((row) => ({
      id: row.id,
      title: row.title,
      content: row.content,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }));

    return res.json({ data });
  } catch (error) {
    return res.status(500).json({ error: 'Could not fetch form entries.', detail: error.message });
  }
});

app.post('/api/forms', authMiddleware, async (req, res) => {
  try {
    const { errors, normalized } = validateEntryPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ errors });
    }

    const result = await runQuery(
      'INSERT INTO form_entries (user_id, title, content) VALUES (?, ?, ?)',
      [req.user.id, normalized.title, normalized.content]
    );

    const created = await getQuery('SELECT * FROM form_entries WHERE id = ?', [result.lastID]);

    return res.status(201).json({
      data: {
        id: created.id,
        title: created.title,
        content: created.content,
        createdAt: created.created_at,
        updatedAt: created.updated_at
      }
    });
  } catch (error) {
    return res.status(500).json({ error: 'Could not create form entry.', detail: error.message });
  }
});

app.put('/api/forms/:id', authMiddleware, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid entry id.' });
    }

    const existing = await getQuery('SELECT * FROM form_entries WHERE id = ? AND user_id = ?', [id, req.user.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Entry not found.' });
    }

    const { errors, normalized } = validateEntryPayload(req.body);
    if (errors.length > 0) {
      return res.status(400).json({ errors });
    }

    await runQuery(
      `UPDATE form_entries
       SET title = ?, content = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND user_id = ?`,
      [normalized.title, normalized.content, id, req.user.id]
    );

    const updated = await getQuery('SELECT * FROM form_entries WHERE id = ? AND user_id = ?', [id, req.user.id]);

    return res.json({
      data: {
        id: updated.id,
        title: updated.title,
        content: updated.content,
        createdAt: updated.created_at,
        updatedAt: updated.updated_at
      }
    });
  } catch (error) {
    return res.status(500).json({ error: 'Could not update entry.', detail: error.message });
  }
});

app.delete('/api/forms/:id', authMiddleware, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid entry id.' });
    }

    const result = await runQuery('DELETE FROM form_entries WHERE id = ? AND user_id = ?', [id, req.user.id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Entry not found.' });
    }

    return res.status(204).send();
  } catch (error) {
    return res.status(500).json({ error: 'Could not delete entry.', detail: error.message });
  }
});

app.get('/health', async (req, res) => {
  try {
    const countRow = await getQuery('SELECT COUNT(*) as total FROM form_entries');
    return res.json({ ok: true, totalEntries: countRow.total });
  } catch (error) {
    return res.status(500).json({ ok: false, detail: error.message });
  }
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initializeDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Task 6 server running at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Database initialization failed:', error.message);
    process.exit(1);
  });
