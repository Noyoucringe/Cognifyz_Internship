const logsOutput = document.getElementById('logsOutput');
const jobsOutput = document.getElementById('jobsOutput');
const cacheOutput = document.getElementById('cacheOutput');

const loadLogsBtn = document.getElementById('loadLogsBtn');
const refreshJobsBtn = document.getElementById('refreshJobsBtn');
const cacheStatsBtn = document.getElementById('cacheStatsBtn');

const jobForm = document.getElementById('jobForm');
const jobSizeInput = document.getElementById('jobSize');
const jobMessage = document.getElementById('jobMessage');

const cacheForm = document.getElementById('cacheForm');
const cacheSizeInput = document.getElementById('cacheSize');
const cacheMessage = document.getElementById('cacheMessage');

let pollingTimer = null;

function setMessage(target, text, kind) {
  target.textContent = text;
  target.className = 'message';
  if (kind) {
    target.classList.add(kind);
  }
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const requestId = response.headers.get('x-request-id') || 'n/a';
  const data = await response.json();

  if (!response.ok) {
    const err = new Error(data.error || 'Request failed.');
    err.requestId = requestId;
    err.payload = data;
    throw err;
  }

  return { data, requestId };
}

async function loadLogs() {
  try {
    const result = await requestJson('/api/middleware/insights');
    logsOutput.textContent = JSON.stringify(
      {
        requestId: result.requestId,
        ...result.data
      },
      null,
      2
    );
  } catch (error) {
    logsOutput.textContent = JSON.stringify(
      {
        error: error.message,
        requestId: error.requestId || 'n/a',
        payload: error.payload || null
      },
      null,
      2
    );
  }
}

async function loadJobs() {
  try {
    const result = await requestJson('/api/jobs');
    jobsOutput.textContent = JSON.stringify(
      {
        requestId: result.requestId,
        ...result.data
      },
      null,
      2
    );
  } catch (error) {
    jobsOutput.textContent = JSON.stringify(
      {
        error: error.message,
        requestId: error.requestId || 'n/a',
        payload: error.payload || null
      },
      null,
      2
    );
  }
}

async function runCachedCompute(size) {
  const result = await requestJson(`/api/cache/compute?size=${encodeURIComponent(size)}`);
  cacheOutput.textContent = JSON.stringify(
    {
      requestId: result.requestId,
      ...result.data
    },
    null,
    2
  );

  const fromCache = result.data.meta && result.data.meta.fromCache;
  if (fromCache) {
    setMessage(cacheMessage, 'Served from cache.', 'success');
  } else {
    setMessage(cacheMessage, 'Computed fresh result and cached it.', 'success');
  }
}

jobForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const size = Number(jobSizeInput.value);

  if (!Number.isInteger(size) || size < 1 || size > 10) {
    setMessage(jobMessage, 'Job size must be an integer between 1 and 10.', 'error');
    return;
  }

  try {
    const result = await requestJson('/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ size })
    });

    setMessage(jobMessage, `Job #${result.data.data.id} queued successfully.`, 'success');
    await loadJobs();
  } catch (error) {
    setMessage(jobMessage, `${error.message} (requestId: ${error.requestId || 'n/a'})`, 'error');
  }
});

cacheForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const size = Number(cacheSizeInput.value);

  if (!Number.isInteger(size) || size < 1 || size > 10) {
    setMessage(cacheMessage, 'Compute size must be an integer between 1 and 10.', 'error');
    return;
  }

  try {
    await runCachedCompute(size);
  } catch (error) {
    cacheOutput.textContent = JSON.stringify(
      {
        error: error.message,
        requestId: error.requestId || 'n/a',
        payload: error.payload || null
      },
      null,
      2
    );
    setMessage(cacheMessage, 'Cache request failed.', 'error');
  }
});

cacheStatsBtn.addEventListener('click', async () => {
  try {
    const result = await requestJson('/api/cache/stats');
    cacheOutput.textContent = JSON.stringify(
      {
        requestId: result.requestId,
        ...result.data
      },
      null,
      2
    );
    setMessage(cacheMessage, 'Loaded cache stats.', 'success');
  } catch (error) {
    setMessage(cacheMessage, 'Failed to load cache stats.', 'error');
  }
});

refreshJobsBtn.addEventListener('click', loadJobs);
loadLogsBtn.addEventListener('click', loadLogs);

function startPolling() {
  if (pollingTimer) {
    clearInterval(pollingTimer);
  }

  pollingTimer = setInterval(() => {
    loadJobs();
  }, 2000);
}

loadLogs();
loadJobs();
startPolling();
