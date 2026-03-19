const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3003;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use('/static', express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.render('index', {
    highlights: [
      { title: 'Responsive Grid', text: 'Layouts adapt smoothly from mobile to desktop breakpoints.' },
      { title: 'Custom Motion', text: 'Transitions and subtle animation add depth without hurting readability.' },
      { title: 'Framework + Custom CSS', text: 'Bootstrap provides structure while custom CSS defines personality.' }
    ],
    stats: [
      { label: 'Projects', value: '18+' },
      { label: 'UI Components', value: '45' },
      { label: 'Avg. Load', value: '0.8s' }
    ]
  });
});

app.listen(PORT, () => {
  console.log(`Task 3 server running at http://localhost:${PORT}`);
});
