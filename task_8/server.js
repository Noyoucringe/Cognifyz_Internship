const express = require('express');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3008;

const requestLogs = [];
const MAX_LOGS = 200;

const jobs = [];
const jobResults = new Map();
let nextJobId = 1;

const cacheStore = new Map();
const CACHE_TTL_MS = 60 * 1000;

function createHttpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function addRequestLog(entry) {
  requestLogs.unshift(entry);
  if (requestLogs.length > MAX_LOGS) {
    requestLogs.pop();
  }
}

function getCachedValue(key) {
  const cached = cacheStore.get(key);
  if (!cached) {
    return null;
  }

  if (cached.expiresAt <= Date.now()) {
    cacheStore.delete(key);
    return null;
  }

  return cached;
}

function setCachedValue(key, value, ttlMs = CACHE_TTL_MS) {
  const entry = {
    value,
    expiresAt: Date.now() + ttlMs,
    cachedAt: new Date().toISOString()
  };

  cacheStore.set(key, entry);
  return entry;
}

function expensiveComputation(size) {
  let result = 0;
  const iterations = size * 30000;
  for (let i = 0; i < iterations; i += 1) {
    result += Math.sqrt((i % 97) + 1);
  }

  return {
    size,
    iterations,
    checksum: Number(result.toFixed(4))
  };
}

function processJob(job) {
  const startedAt = Date.now();
  job.status = 'processing';

  setTimeout(() => {
    try {
      const compute = expensiveComputation(job.payload.size);
      job.status = 'done';
      job.completedAt = new Date().toISOString();

      jobResults.set(job.id, {
        id: job.id,
        status: job.status,
        payload: job.payload,
        output: compute,
        durationMs: Date.now() - startedAt,
        createdAt: job.createdAt,
        completedAt: job.completedAt
      });
    } catch (error) {
      job.status = 'failed';
      job.completedAt = new Date().toISOString();
      jobResults.set(job.id, {
        id: job.id,
        status: job.status,
        payload: job.payload,
        error: error.message,
        durationMs: Date.now() - startedAt,
        createdAt: job.createdAt,
        completedAt: job.completedAt
      });
    }
  }, 300 + job.payload.size * 120);
}

function queueWorkerTick() {
  const next = jobs.find((item) => item.status === 'queued');
  if (!next) {
    return;
  }

  processJob(next);
}

setInterval(queueWorkerTick, 600).unref();
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of cacheStore.entries()) {
    if (value.expiresAt <= now) {
      cacheStore.delete(key);
    }
  }
}, 10000).unref();

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.use((req, res, next) => {
  req.requestId = crypto.randomUUID();
  res.setHeader('x-request-id', req.requestId);
  next();
});

app.use((req, res, next) => {
  const start = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    addRequestLog({
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
      timestamp: new Date().toISOString()
    });
  });

  next();
});

app.use('/static', express.static(path.join(__dirname, 'public')));

app.get('/api/middleware/insights', (req, res) => {
  res.json({
    data: {
      totalLogs: requestLogs.length,
      latest: requestLogs.slice(0, 20)
    }
  });
});

app.post('/api/jobs', (req, res, next) => {
  try {
    const size = Number(req.body.size);
    if (!Number.isInteger(size) || size < 1 || size > 10) {
      throw createHttpError(400, 'Job size must be an integer between 1 and 10.');
    }

    const job = {
      id: nextJobId++,
      status: 'queued',
      payload: { size },
      createdAt: new Date().toISOString(),
      completedAt: null
    };

    jobs.push(job);
    res.status(202).json({ data: job });
  } catch (error) {
    next(error);
  }
});

app.get('/api/jobs', (req, res) => {
  const data = jobs.map((job) => ({
    id: job.id,
    status: job.status,
    payload: job.payload,
    createdAt: job.createdAt,
    completedAt: job.completedAt
  }));

  res.json({ data });
});

app.get('/api/jobs/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      throw createHttpError(400, 'Invalid job id.');
    }

    const base = jobs.find((item) => item.id === id);
    if (!base) {
      throw createHttpError(404, 'Job not found.');
    }

    const result = jobResults.get(id) || null;
    res.json({
      data: {
        id: base.id,
        status: base.status,
        payload: base.payload,
        createdAt: base.createdAt,
        completedAt: base.completedAt,
        result
      }
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/cache/compute', (req, res, next) => {
  try {
    const size = Number(req.query.size || 3);
    if (!Number.isInteger(size) || size < 1 || size > 10) {
      throw createHttpError(400, 'Query param size must be an integer between 1 and 10.');
    }

    const cacheKey = `compute:${size}`;
    const cached = getCachedValue(cacheKey);
    if (cached) {
      return res.json({
        data: cached.value,
        meta: {
          fromCache: true,
          cacheKey,
          cachedAt: cached.cachedAt,
          expiresInMs: cached.expiresAt - Date.now()
        }
      });
    }

    const computed = expensiveComputation(size);
    const cachedEntry = setCachedValue(cacheKey, computed);

    return res.json({
      data: computed,
      meta: {
        fromCache: false,
        cacheKey,
        cachedAt: cachedEntry.cachedAt,
        expiresInMs: cachedEntry.expiresAt - Date.now()
      }
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/cache/stats', (req, res) => {
  const now = Date.now();
  const entries = [];

  for (const [key, value] of cacheStore.entries()) {
    entries.push({
      key,
      cachedAt: value.cachedAt,
      expiresInMs: Math.max(0, value.expiresAt - now)
    });
  }

  res.json({
    data: {
      size: cacheStore.size,
      entries
    }
  });
});

app.get('/health', (req, res) => {
  res.json({
    ok: true,
    requestId: req.requestId,
    queue: {
      total: jobs.length,
      queued: jobs.filter((job) => job.status === 'queued').length,
      processing: jobs.filter((job) => job.status === 'processing').length,
      done: jobs.filter((job) => job.status === 'done').length,
      failed: jobs.filter((job) => job.status === 'failed').length
    },
    cacheSize: cacheStore.size
  });
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((error, req, res, next) => {
  const status = error.status || 500;
  res.status(status).json({
    error: error.message || 'Internal Server Error',
    path: req.originalUrl,
    requestId: req.requestId,
    timestamp: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`Task 8 server running at http://localhost:${PORT}`);
});
