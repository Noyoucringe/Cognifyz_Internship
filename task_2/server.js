const express = require('express');
const path = require('path');
const { addSubmission, getAllSubmissions } = require('../shared/tempStore');

const app = express();
const PORT = process.env.PORT || 3002;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));

function normalizeSkills(skillsInput) {
  if (!skillsInput) {
    return [];
  }

  return Array.isArray(skillsInput) ? skillsInput : [skillsInput];
}

function validateSubmission(body) {
  const errors = [];
  const name = (body.name || '').trim();
  const email = (body.email || '').trim();
  const age = Number(body.age);
  const role = (body.role || '').trim();
  const skills = normalizeSkills(body.skills);
  const message = (body.message || '').trim();
  const termsAccepted = body.terms === 'on';

  if (name.length < 3) {
    errors.push('Name must be at least 3 characters long.');
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.push('Please enter a valid email address.');
  }

  if (!Number.isInteger(age) || age < 18 || age > 100) {
    errors.push('Age must be an integer between 18 and 100.');
  }

  if (!role) {
    errors.push('Please select your role.');
  }

  if (skills.length === 0) {
    errors.push('Select at least one skill.');
  }

  if (message.length < 10) {
    errors.push('Message must be at least 10 characters long.');
  }

  if (!termsAccepted) {
    errors.push('You must accept the terms before submitting.');
  }

  return {
    errors,
    cleanedData: {
      name,
      email,
      age,
      role,
      skills,
      message,
      termsAccepted
    }
  };
}

app.get('/', (req, res) => {
  res.render('index', {
    errors: [],
    formData: {
      name: '',
      email: '',
      age: '',
      role: '',
      skills: [],
      message: '',
      terms: false
    }
  });
});

app.post('/submit', (req, res) => {
  const { errors, cleanedData } = validateSubmission(req.body);

  if (errors.length > 0) {
    return res.status(400).render('index', {
      errors,
      formData: {
        name: req.body.name || '',
        email: req.body.email || '',
        age: req.body.age || '',
        role: req.body.role || '',
        skills: normalizeSkills(req.body.skills),
        message: req.body.message || '',
        terms: req.body.terms === 'on'
      }
    });
  }

  const savedEntry = addSubmission(cleanedData);

  res.render('result', {
    submission: savedEntry,
    totalSubmissions: getAllSubmissions().length
  });
});

app.get('/submissions', (req, res) => {
  const submissions = getAllSubmissions();
  res.render('submissions', { submissions });
});

app.listen(PORT, () => {
  console.log(`Task 2 server running at http://localhost:${PORT}`);
});
