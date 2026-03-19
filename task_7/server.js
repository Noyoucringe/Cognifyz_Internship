const express = require('express');
const path = require('path');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3007;

const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID || '';
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET || '';
const GITHUB_REDIRECT_URI = process.env.GITHUB_REDIRECT_URI || `http://localhost:${PORT}/api/oauth/github/callback`;

const oauthStateStore = new Map();

function createError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  error.details = details;
  return error;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function cleanupOAuthState() {
  const now = Date.now();
  for (const [state, expiresAt] of oauthStateStore.entries()) {
    if (now > expiresAt) {
      oauthStateStore.delete(state);
    }
  }
}

setInterval(cleanupOAuthState, 5 * 60 * 1000).unref();

app.use(express.json());
app.use('/static', express.static(path.join(__dirname, 'public')));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many API requests. Try again in about one minute.'
    });
  }
});

const externalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: 'External API rate limit reached for this minute.'
    });
  }
});

app.use('/api', apiLimiter);
app.use('/api/external', externalLimiter);

app.get('/api/oauth/concepts', (req, res) => {
  res.json({
    data: {
      oauth2: {
        summary: 'OAuth 2.0 delegates access without sharing user passwords.',
        flow: [
          'Client redirects user to provider authorization endpoint',
          'User consents and provider redirects back with authorization code',
          'Server exchanges code for access token',
          'Server calls provider APIs using that token'
        ],
        securityNotes: [
          'Use state parameter to prevent CSRF',
          'Use short-lived tokens and refresh tokens where possible',
          'Store secrets only in environment variables'
        ]
      },
      githubOAuthStatus: {
        configured: Boolean(GITHUB_CLIENT_ID && GITHUB_CLIENT_SECRET),
        missing: {
          GITHUB_CLIENT_ID: !GITHUB_CLIENT_ID,
          GITHUB_CLIENT_SECRET: !GITHUB_CLIENT_SECRET
        },
        redirectUri: GITHUB_REDIRECT_URI
      }
    }
  });
});

app.get('/api/oauth/github/start', (req, res, next) => {
  try {
    if (!GITHUB_CLIENT_ID) {
      throw createError(400, 'GitHub OAuth not configured. Missing GITHUB_CLIENT_ID.');
    }

    const state = crypto.randomBytes(16).toString('hex');
    oauthStateStore.set(state, Date.now() + 10 * 60 * 1000);

    const params = new URLSearchParams({
      client_id: GITHUB_CLIENT_ID,
      redirect_uri: GITHUB_REDIRECT_URI,
      scope: 'read:user user:email',
      state
    });

    const authUrl = `https://github.com/login/oauth/authorize?${params.toString()}`;
    res.json({ data: { authUrl, state } });
  } catch (error) {
    next(error);
  }
});

app.get('/api/oauth/github/callback', async (req, res, next) => {
  try {
    const code = req.query.code;
    const state = req.query.state;

    if (!code || !state) {
      throw createError(400, 'Missing OAuth callback code or state.');
    }

    const expiresAt = oauthStateStore.get(state);
    if (!expiresAt || expiresAt < Date.now()) {
      throw createError(400, 'Invalid or expired OAuth state.');
    }

    oauthStateStore.delete(state);

    if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET) {
      throw createError(400, 'OAuth exchange unavailable. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.');
    }

    const tokenResponse = await fetchWithTimeout(
      'https://github.com/login/oauth/access_token',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          client_id: GITHUB_CLIENT_ID,
          client_secret: GITHUB_CLIENT_SECRET,
          code,
          redirect_uri: GITHUB_REDIRECT_URI,
          state
        })
      },
      8000
    );

    if (!tokenResponse.ok) {
      throw createError(502, 'OAuth token exchange failed with provider.');
    }

    const tokenBody = await tokenResponse.json();
    if (!tokenBody.access_token) {
      throw createError(400, tokenBody.error_description || 'No access token received from provider.');
    }

    const profileResponse = await fetchWithTimeout('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenBody.access_token}`,
        Accept: 'application/vnd.github+json'
      }
    });

    if (!profileResponse.ok) {
      throw createError(502, 'Failed to fetch user profile from GitHub.');
    }

    const profile = await profileResponse.json();
    res.json({
      data: {
        provider: 'github',
        login: profile.login,
        id: profile.id,
        profileUrl: profile.html_url
      }
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/external/weather', async (req, res, next) => {
  try {
    const city = (req.query.city || '').trim();
    if (city.length < 2) {
      throw createError(400, 'Query parameter city must have at least 2 characters.');
    }

    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`;
    const geoResponse = await fetchWithTimeout(geoUrl, {}, 7000);

    if (!geoResponse.ok) {
      throw createError(502, 'Geocoding provider request failed.');
    }

    const geoData = await geoResponse.json();
    const first = geoData.results && geoData.results[0];
    if (!first) {
      throw createError(404, `No location found for city "${city}".`);
    }

    const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${first.latitude}&longitude=${first.longitude}&current=temperature_2m,wind_speed_10m,relative_humidity_2m&timezone=auto`;
    const weatherResponse = await fetchWithTimeout(weatherUrl, {}, 7000);

    if (!weatherResponse.ok) {
      throw createError(502, 'Weather provider request failed.');
    }

    const weatherData = await weatherResponse.json();

    res.json({
      data: {
        location: {
          city: first.name,
          country: first.country,
          latitude: first.latitude,
          longitude: first.longitude,
          timezone: weatherData.timezone
        },
        current: weatherData.current
      }
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      return next(createError(504, 'External API request timed out.'));
    }
    next(error);
  }
});

app.get('/health', (req, res) => {
  res.json({ ok: true, service: 'task_7_api' });
});

app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((error, req, res, next) => {
  const status = error.status || 500;
  res.status(status).json({
    error: error.message || 'Internal Server Error',
    details: error.details || null,
    path: req.path,
    timestamp: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`Task 7 server running at http://localhost:${PORT}`);
});
