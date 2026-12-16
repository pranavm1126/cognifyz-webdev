// Tasks 4 + 6: dynamic DOM updates for the sign-up and login forms.

function showFormError(msg) {
  var box = document.getElementById('form-error');
  box.textContent = msg;
  box.classList.remove('d-none');
}

function setFieldError(input, msg) {
  input.classList.toggle('is-invalid', Boolean(msg));
  var fb = input.parentElement.querySelector('.invalid-feedback') || input.closest('.mb-3, .mb-2, .mb-4').querySelector('.invalid-feedback');
  if (fb && msg) fb.textContent = msg;
}

function postJson(url, body) {
  return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(function (res) { return res.json().catch(function () { return {}; }).then(function (data) { return { ok: res.ok, status: res.status, data: data }; }); });
}

function initRegister() {
  var form = document.getElementById('register-form');
  var pw = document.getElementById('password');
  var confirm = document.getElementById('confirm');
  var bar = document.getElementById('strength-bar');
  var label = document.getElementById('strength-label');
  var btn = document.getElementById('submit-btn');

  // Same rules as the server (src/validators.js)
  var tests = {
    length: function (p) { return p.length >= 8; },
    lower: function (p) { return /[a-z]/.test(p); },
    upper: function (p) { return /[A-Z]/.test(p); },
    digit: function (p) { return /\d/.test(p); },
    symbol: function (p) { return /[^A-Za-z0-9]/.test(p); }
  };
  var levels = [
    { text: 'too weak', color: '#d64545' }, { text: 'weak', color: '#d64545' }, { text: 'fair', color: '#e8a317' },
    { text: 'good', color: '#7ab317' }, { text: 'strong', color: '#12a36b' }, { text: 'very strong', color: '#12a36b' }
  ];

  function updateStrength() {
    var value = pw.value;
    var passed = 0;
    Object.keys(tests).forEach(function (id) {
      var ok = tests[id](value);
      if (ok) passed++;
      document.querySelector('[data-rule="' + id + '"]').classList.toggle('ok', ok);
    });
    if (value.length >= 12 && passed === 5) passed = 5; // 12+ chars with all rules = top level
    var level = value ? levels[passed] : null;
    bar.style.width = value ? (passed / 5) * 100 + '%' : '0%';
    bar.style.background = level ? level.color : 'transparent';
    label.textContent = value ? 'Strength: ' + level.text : 'Strength: enter a password';
    return passed === 5;
  }

  pw.addEventListener('input', function () { updateStrength(); if (confirm.value) checkConfirm(); });
  function checkConfirm() {
    var mismatch = confirm.value !== pw.value;
    confirm.classList.toggle('is-invalid', mismatch);
    confirm.classList.toggle('is-valid', !mismatch && confirm.value !== '');
    return !mismatch;
  }
  confirm.addEventListener('input', checkConfirm);

  document.getElementById('toggle-pw').addEventListener('click', function (e) {
    var show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    e.target.textContent = show ? 'Hide' : 'Show';
    e.target.setAttribute('aria-pressed', String(show));
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    document.getElementById('form-error').classList.add('d-none');
    var strongEnough = updateStrength();
    if (!strongEnough) { setFieldError(pw, 'Meet every rule in the checklist.'); pw.focus(); return; }
    setFieldError(pw, '');
    if (!checkConfirm() || !confirm.value) { confirm.classList.add('is-invalid'); confirm.focus(); return; }

    btn.disabled = true;
    btn.textContent = 'Creating account…';
    postJson('/api/auth/register', { name: form.name.value, email: form.email.value, password: pw.value }).then(function (r) {
      if (r.ok) { window.location.href = '/dashboard'; return; }
      btn.disabled = false;
      btn.textContent = 'Create account';
      var details = (r.data.error && r.data.error.details) || {};
      ['name', 'email', 'password'].forEach(function (f) { setFieldError(form.elements[f], details[f] || ''); });
      showFormError((r.data.error && r.data.error.message) || 'Could not create the account.');
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'Create account';
      showFormError('Could not reach the server. Check your connection and try again.');
    });
  });
}

function initLogin() {
  var form = document.getElementById('login-form');
  var btn = document.getElementById('submit-btn');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    document.getElementById('form-error').classList.add('d-none');
    if (!form.email.value.trim() || !form.password.value) { showFormError('Enter your email and password.'); return; }
    btn.disabled = true;
    btn.textContent = 'Logging in…';
    postJson('/api/auth/login', { email: form.email.value, password: form.password.value }).then(function (r) {
      if (r.ok) { window.location.href = form.dataset.next || '/dashboard'; return; }
      btn.disabled = false;
      btn.textContent = 'Log in';
      showFormError((r.data.error && r.data.error.message) || 'Could not log in.');
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = 'Log in';
      showFormError('Could not reach the server. Check your connection and try again.');
    });
  });
}
