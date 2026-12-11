// In-memory demo only. Never use real credentials here.
const $ = id => document.getElementById(id);
const accounts = new Map();
const notify = text => { $('message').textContent = text; };
const email = id => $(id).value.trim().toLowerCase();

const show = mode => {
  $('login').hidden = mode !== 'login';
  $('register').hidden = mode !== 'register';
  $('loginTab').setAttribute('aria-pressed', mode === 'login');
  $('registerTab').setAttribute('aria-pressed', mode === 'register');
  notify('');
};

$('loginTab').addEventListener('click', () => show('login'));
$('registerTab').addEventListener('click', () => show('register'));

document.querySelectorAll('[data-show]').forEach(box => {
  box.addEventListener('change', () => {
    box.dataset.show.split(',').forEach(id => {
      $(id).type = box.checked ? 'text' : 'password';
    });
  });
});

$('register').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('name').value.trim();
  const key = email('re');
  const password = $('rp').value;
  if (!name) return notify('Enter your name.');
  if (password.length < 8) return notify('Use at least 8 characters.');
  if (password !== $('cp').value) return notify('Passwords do not match.');
  if (accounts.has(key)) return notify('Email already registered.');
  accounts.set(key, { name, password });
  event.currentTarget.reset();
  $('rp').type = $('cp').type = 'password';
  show('login');
  $('le').value = key;
  notify('Registration successful. Please log in.');
  $('lp').focus();
});

$('login').addEventListener('submit', event => {
  event.preventDefault();
  const account = accounts.get(email('le'));
  if (!account || account.password !== $('lp').value) {
    return notify('Invalid email or password.');
  }
  event.currentTarget.reset();
  $('lp').type = 'password';
  $('auth').hidden = true;
  $('dashboard').hidden = false;
  $('welcome').textContent = `Welcome, ${account.name}!`;
  notify('Login successful.');
  $('logout').focus();
});

$('logout').addEventListener('click', () => {
  $('dashboard').hidden = true;
  $('auth').hidden = false;
  show('login');
  notify('Logged out successfully.');
  $('le').focus();
});
