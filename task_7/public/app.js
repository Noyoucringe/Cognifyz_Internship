const oauthOutput = document.getElementById('oauthOutput');
const weatherOutput = document.getElementById('weatherOutput');
const weatherMessage = document.getElementById('weatherMessage');
const weatherForm = document.getElementById('weatherForm');
const cityInput = document.getElementById('cityInput');
const loadConceptsBtn = document.getElementById('loadConceptsBtn');
const startGithubOAuthBtn = document.getElementById('startGithubOAuthBtn');
const burstTestBtn = document.getElementById('burstTestBtn');
const logContainer = document.getElementById('logContainer');

function addLog(entry) {
  const item = document.createElement('article');
  item.className = 'log-item';
  item.innerHTML = `
    <div><strong>Time:</strong> ${new Date().toLocaleTimeString()}</div>
    <div><strong>Path:</strong> ${entry.path}</div>
    <div><strong>Status:</strong> ${entry.status}</div>
    <div><strong>Rate Left:</strong> ${entry.rateRemaining}</div>
    <div><strong>Note:</strong> ${entry.note}</div>
  `;

  logContainer.prepend(item);
}

function setWeatherMessage(text, kind) {
  weatherMessage.textContent = text;
  weatherMessage.className = 'message';
  if (kind) {
    weatherMessage.classList.add(kind);
  }
}

async function callApi(path) {
  const response = await fetch(path);
  const rateRemaining = response.headers.get('ratelimit-remaining') || response.headers.get('x-ratelimit-remaining') || 'n/a';

  let body;
  try {
    body = await response.json();
  } catch {
    body = { error: 'Non-JSON response received.' };
  }

  addLog({
    path,
    status: response.status,
    rateRemaining,
    note: response.ok ? 'Request succeeded' : body.error || 'Request failed'
  });

  if (!response.ok) {
    const error = new Error(body.error || 'Request failed.');
    error.payload = body;
    throw error;
  }

  return body;
}

loadConceptsBtn.addEventListener('click', async () => {
  try {
    const result = await callApi('/api/oauth/concepts');
    oauthOutput.textContent = JSON.stringify(result, null, 2);
  } catch (error) {
    oauthOutput.textContent = JSON.stringify(error.payload || { error: error.message }, null, 2);
  }
});

startGithubOAuthBtn.addEventListener('click', async () => {
  try {
    const result = await callApi('/api/oauth/github/start');
    oauthOutput.textContent = JSON.stringify(result, null, 2);

    const opened = window.open(result.data.authUrl, '_blank', 'noopener,noreferrer');
    if (!opened) {
      addLog({
        path: '/api/oauth/github/start',
        status: 200,
        rateRemaining: 'n/a',
        note: 'Popup blocked. Copy authUrl from output manually.'
      });
    }
  } catch (error) {
    oauthOutput.textContent = JSON.stringify(error.payload || { error: error.message }, null, 2);
  }
});

weatherForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const city = cityInput.value.trim();

  if (city.length < 2) {
    setWeatherMessage('Enter at least 2 characters for city.', 'error');
    return;
  }

  try {
    const result = await callApi(`/api/external/weather?city=${encodeURIComponent(city)}`);
    weatherOutput.textContent = JSON.stringify(result, null, 2);
    setWeatherMessage('Weather fetched successfully.', 'success');
  } catch (error) {
    weatherOutput.textContent = JSON.stringify(error.payload || { error: error.message }, null, 2);
    setWeatherMessage(error.message, 'error');
  }
});

burstTestBtn.addEventListener('click', async () => {
  const city = cityInput.value.trim() || 'Delhi';
  setWeatherMessage('Running rate-limit test (8 rapid calls)...', 'success');

  for (let index = 0; index < 8; index += 1) {
    try {
      await callApi(`/api/external/weather?city=${encodeURIComponent(city)}`);
    } catch (error) {
      weatherOutput.textContent = JSON.stringify(error.payload || { error: error.message }, null, 2);
      setWeatherMessage(`Rate limit/error reached on request ${index + 1}: ${error.message}`, 'error');
      return;
    }
  }

  setWeatherMessage('Burst test completed without hitting rate limit.', 'success');
});
