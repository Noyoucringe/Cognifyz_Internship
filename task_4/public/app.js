const STORAGE_KEY = 'task4-submissions';

const state = {
  form: {
    fullName: '',
    email: '',
    username: '',
    age: '',
    password: '',
    confirmPassword: '',
    bio: '',
    terms: false
  },
  strengthLabel: 'Not set'
};

function getStoredSubmissions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function setStoredSubmissions(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function evaluatePassword(password) {
  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
    spaces: !/\s/.test(password)
  };

  const passed = Object.values(checks).filter(Boolean).length;
  let label = 'Very Weak';
  let fill = 16;
  let color = 'linear-gradient(90deg, #ef4444, #f97316)';

  if (passed >= 6) {
    label = 'Strong';
    fill = 100;
    color = 'linear-gradient(90deg, #16a34a, #22c55e)';
  } else if (passed >= 5) {
    label = 'Good';
    fill = 80;
    color = 'linear-gradient(90deg, #22c55e, #84cc16)';
  } else if (passed >= 4) {
    label = 'Medium';
    fill = 62;
    color = 'linear-gradient(90deg, #eab308, #f59e0b)';
  } else if (passed >= 3) {
    label = 'Weak';
    fill = 42;
    color = 'linear-gradient(90deg, #f97316, #fb7185)';
  }

  return { checks, passed, label, fill, color };
}

function validateForm(formData) {
  if (formData.fullName.trim().length < 3) {
    return 'Full name must be at least 3 characters.';
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
    return 'Please enter a valid email address.';
  }

  if (!/^[a-zA-Z0-9_]{4,15}$/.test(formData.username.trim())) {
    return 'Username must be 4-15 chars and can contain letters, numbers, or underscores.';
  }

  const age = Number(formData.age);
  if (!Number.isInteger(age) || age < 16 || age > 99) {
    return 'Age must be an integer between 16 and 99.';
  }

  const passwordResult = evaluatePassword(formData.password);
  if (passwordResult.passed < 6) {
    return 'Password does not meet all strength rules.';
  }

  if (formData.confirmPassword !== formData.password) {
    return 'Confirm password must match password.';
  }

  if (formData.bio.trim().length < 20 || formData.bio.trim().length > 200) {
    return 'Bio must be between 20 and 200 characters.';
  }

  if (!formData.terms) {
    return 'You must accept the terms and privacy policy.';
  }

  return '';
}

function updatePreview() {
  const name = state.form.fullName.trim();
  const username = state.form.username.trim();

  const previewName = document.getElementById('previewName');
  const previewUsername = document.getElementById('previewUsername');
  const previewEmail = document.getElementById('previewEmail');
  const previewAge = document.getElementById('previewAge');
  const previewBio = document.getElementById('previewBio');
  const previewStrength = document.getElementById('previewStrength');
  const avatar = document.getElementById('avatar');

  if (!previewName) {
    return;
  }

  previewName.textContent = name || 'No name yet';
  previewUsername.textContent = username ? `@${username}` : '@username';
  previewEmail.textContent = state.form.email.trim() || '-';
  previewAge.textContent = state.form.age || '-';
  previewBio.textContent = state.form.bio.trim() || '-';
  previewStrength.textContent = state.strengthLabel || 'Not set';

  const initials = name
    .split(' ')
    .filter(Boolean)
    .map((item) => item[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  avatar.textContent = initials || '?';
}

function renderSubmissions() {
  const target = document.getElementById('submissionList');
  if (!target) {
    return;
  }

  const submissions = getStoredSubmissions();
  if (submissions.length === 0) {
    target.innerHTML = '<p class="hint">No submissions yet.</p>';
    return;
  }

  target.innerHTML = submissions
    .map((entry, index) => {
      return `
      <article class="submission-item">
        <p><strong>#${index + 1}</strong> ${entry.fullName} (@${entry.username})</p>
        <p>Email: ${entry.email}</p>
        <p>Age: ${entry.age}</p>
        <p>Password Strength: ${entry.strength}</p>
        <p>Bio: ${entry.bio}</p>
      </article>`;
    })
    .join('');
}

function bindFormEvents() {
  const form = document.getElementById('signupForm');
  if (!form) {
    return;
  }

  const fullName = document.getElementById('fullName');
  const email = document.getElementById('email');
  const username = document.getElementById('username');
  const age = document.getElementById('age');
  const password = document.getElementById('password');
  const confirmPassword = document.getElementById('confirmPassword');
  const bio = document.getElementById('bio');
  const terms = document.getElementById('terms');

  const strengthFill = document.getElementById('strengthFill');
  const strengthText = document.getElementById('strengthText');
  const bioCount = document.getElementById('bioCount');
  const formError = document.getElementById('formError');
  const formSuccess = document.getElementById('formSuccess');
  const togglePassword = document.getElementById('togglePassword');
  const seedData = document.getElementById('seedData');

  function syncState() {
    state.form = {
      fullName: fullName.value,
      email: email.value,
      username: username.value,
      age: age.value,
      password: password.value,
      confirmPassword: confirmPassword.value,
      bio: bio.value,
      terms: terms.checked
    };

    const result = evaluatePassword(state.form.password);
    state.strengthLabel = result.label;
    strengthFill.style.width = `${result.fill}%`;
    strengthFill.style.background = result.color;
    strengthText.textContent = `Strength: ${result.label}`;

    const rules = document.querySelectorAll('#passwordRules li');
    rules.forEach((rule) => {
      const key = rule.getAttribute('data-rule');
      if (key && result.checks[key]) {
        rule.classList.add('valid');
      } else {
        rule.classList.remove('valid');
      }
    });

    bioCount.textContent = String(state.form.bio.length);
    updatePreview();
  }

  form.addEventListener('input', syncState);

  togglePassword.addEventListener('click', function () {
    const nextType = password.type === 'password' ? 'text' : 'password';
    password.type = nextType;
    confirmPassword.type = nextType;
    togglePassword.textContent = nextType === 'password' ? 'Show' : 'Hide';
  });

  seedData.addEventListener('click', function () {
    fullName.value = 'Demo Candidate';
    email.value = 'demo.candidate@example.com';
    username.value = 'demo_user_7';
    age.value = '21';
    password.value = 'Demo@1234';
    confirmPassword.value = 'Demo@1234';
    bio.value = 'I enjoy building interactive web experiences with strong UX patterns.';
    terms.checked = true;
    formError.textContent = '';
    formSuccess.textContent = '';
    syncState();
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    syncState();

    const error = validateForm(state.form);
    if (error) {
      formError.textContent = error;
      formSuccess.textContent = '';
      return;
    }

    const submissions = getStoredSubmissions();
    submissions.unshift({
      fullName: state.form.fullName.trim(),
      email: state.form.email.trim(),
      username: state.form.username.trim(),
      age: Number(state.form.age),
      bio: state.form.bio.trim(),
      strength: state.strengthLabel
    });

    setStoredSubmissions(submissions.slice(0, 10));
    formError.textContent = '';
    formSuccess.textContent = 'Submission saved. Redirecting to submissions...';

    setTimeout(() => {
      navigate('/submissions');
    }, 450);
  });

  syncState();
}

function render(route) {
  const app = document.getElementById('app');
  const routeMap = {
    '/form': 'form-view-template',
    '/preview': 'preview-view-template',
    '/submissions': 'submissions-view-template'
  };

  const normalized = routeMap[route] ? route : '/form';
  const templateId = routeMap[normalized];
  const template = document.getElementById(templateId);

  app.innerHTML = '';
  app.appendChild(template.content.cloneNode(true));

  document.querySelectorAll('[data-link]').forEach((link) => {
    const href = link.getAttribute('href');
    if (href === normalized) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });

  if (normalized === '/form') {
    bindFormEvents();
  }

  if (normalized === '/preview') {
    updatePreview();
  }

  if (normalized === '/submissions') {
    renderSubmissions();
    const clearButton = document.getElementById('clearSubmissions');
    clearButton.addEventListener('click', function () {
      setStoredSubmissions([]);
      renderSubmissions();
    });
  }
}

function navigate(path) {
  if (window.location.pathname !== path) {
    history.pushState({}, '', path);
  }
  render(path);
}

document.addEventListener('click', (event) => {
  const link = event.target.closest('[data-link]');
  if (!link) {
    return;
  }

  event.preventDefault();
  const href = link.getAttribute('href');
  navigate(href);
});

window.addEventListener('popstate', () => {
  render(window.location.pathname);
});

if (!['/form', '/preview', '/submissions'].includes(window.location.pathname)) {
  history.replaceState({}, '', '/form');
}

render(window.location.pathname);
