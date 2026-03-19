(function () {
  const body = document.body;
  const toggle = document.getElementById('themeToggle');

  if (!toggle) {
    return;
  }

  toggle.addEventListener('click', function () {
    body.classList.toggle('theme-contrast');
    toggle.textContent = body.classList.contains('theme-contrast')
      ? 'Switch Default Theme'
      : 'Switch Contrast Theme';
  });
})();
