// Task 4: hash-based client-side router + dynamic DOM.  Task 5: talks to our own REST API with fetch.
(function () {
  var app = document.getElementById('app');
  var view = document.getElementById('view');
  var notice = document.getElementById('notice');
  var user = JSON.parse(app.dataset.user);
  var timers = [];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function toast(msg, type) {
    notice.innerHTML = '<div class="alert alert-' + (type || 'success') + ' py-2 mb-3">' + esc(msg) + '</div>';
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { notice.innerHTML = ''; }, 4000);
  }

  // fetch wrapper: JSON in/out, redirects to login on 401, turns API errors into Error objects with .details
  function api(method, url, body) {
    return fetch(url, {
      method: method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      if (res.status === 204) return null;
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.status === 401) { window.location.href = '/login?next=/dashboard'; throw new Error('Session expired'); }
        if (!res.ok) {
          var err = new Error((data.error && data.error.message) || 'Request failed (' + res.status + ')');
          err.details = data.error && data.error.details;
          throw err;
        }
        return data;
      });
    });
  }

  function debounce(fn, ms) {
    var t;
    return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); };
  }

  // ---------- Router ----------
  var routes = { tasks: tasksView, weather: weatherView, jobs: jobsView, profile: profileView };

  function route() {
    timers.forEach(clearInterval);
    timers = [];
    var name = (location.hash.replace('#/', '') || 'tasks').split('?')[0];
    if (!routes[name]) name = 'tasks';
    document.querySelectorAll('[data-route]').forEach(function (a) {
      var active = a.dataset.route === name;
      a.classList.toggle('active', active);
      if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = name.charAt(0).toUpperCase() + name.slice(1) + ' · Cognifyz Task Hub';
    view.innerHTML = '<p class="text-muted">Loading…</p>';
    routes[name]();
  }
  window.addEventListener('hashchange', route);

  // ---------- Tasks ----------
  function tasksView() {
    var state = { status: '', q: '', page: 1, editing: null };

    view.innerHTML = '<div id="tasks-root">' +
      '<div class="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">' +
        '<h1 class="h3 mb-0">Tasks</h1><div id="counts" class="d-flex gap-2"></div></div>' +
      '<form id="task-form" class="form-card mb-4" novalidate>' +
        '<div class="row g-2">' +
          '<div class="col-12 col-lg-5"><label class="form-label" for="t-title">Title</label><input class="form-control" id="t-title" maxlength="100"><div class="invalid-feedback"></div></div>' +
          '<div class="col-6 col-lg-2"><label class="form-label" for="t-priority">Priority</label><select class="form-select" id="t-priority"><option>low</option><option selected>medium</option><option>high</option></select></div>' +
          '<div class="col-6 col-lg-2"><label class="form-label" for="t-status">Status</label><select class="form-select" id="t-status"><option value="todo">todo</option><option value="doing">doing</option><option value="done">done</option></select></div>' +
          '<div class="col-12 col-lg-3"><label class="form-label" for="t-due">Due date</label><input class="form-control" type="date" id="t-due"><div class="invalid-feedback"></div></div>' +
          '<div class="col-12"><label class="form-label" for="t-desc">Notes</label><textarea class="form-control" id="t-desc" rows="2" maxlength="500"></textarea></div>' +
        '</div>' +
        '<div class="mt-3 d-flex gap-2"><button class="btn btn-primary" type="submit" id="t-submit">Add task</button><button class="btn btn-outline-secondary d-none" type="button" id="t-cancel">Cancel edit</button></div>' +
      '</form>' +
      '<div class="row g-2 mb-3">' +
        '<div class="col-sm-7"><input class="form-control" id="f-q" type="search" placeholder="Search tasks" aria-label="Search tasks"></div>' +
        '<div class="col-sm-5"><select class="form-select" id="f-status" aria-label="Filter by status"><option value="">All statuses</option><option value="todo">todo</option><option value="doing">doing</option><option value="done">done</option></select></div>' +
      '</div>' +
      '<div id="task-list"></div><div id="pager" class="d-flex justify-content-between align-items-center mt-3"></div></div>';
    var root = document.getElementById('tasks-root'); // listeners live on a node that is replaced on every visit

    var form = document.getElementById('task-form');
    var f = { title: form.querySelector('#t-title'), priority: form.querySelector('#t-priority'), status: form.querySelector('#t-status'), due: form.querySelector('#t-due'), desc: form.querySelector('#t-desc') };

    function resetForm() {
      state.editing = null;
      form.reset();
      f.priority.value = 'medium';
      document.getElementById('t-submit').textContent = 'Add task';
      document.getElementById('t-cancel').classList.add('d-none');
      [f.title, f.due].forEach(function (i) { i.classList.remove('is-invalid'); });
    }

    function load() {
      var qs = new URLSearchParams({ page: state.page, limit: 5 });
      if (state.status) qs.set('status', state.status);
      if (state.q) qs.set('q', state.q);
      api('GET', '/api/tasks?' + qs).then(function (res) {
        var c = res.meta.counts;
        document.getElementById('counts').innerHTML =
          '<span class="badge text-bg-light border">todo ' + c.todo + '</span><span class="badge text-bg-warning">doing ' + c.doing + '</span><span class="badge text-bg-success">done ' + c.done + '</span>';
        var list = document.getElementById('task-list');
        if (!res.data.length) {
          list.innerHTML = '<div class="empty-state"><p class="mb-0">' + (state.q || state.status ? 'No tasks match this filter.' : 'No tasks yet. Add your first one above.') + '</p></div>';
        } else {
          list.innerHTML = res.data.map(function (t) {
            return '<article class="task-item status-' + t.status + '" data-id="' + t.id + '">' +
              '<div class="task-main"><h2 class="h6 mb-1">' + esc(t.title) + '</h2>' +
              (t.description ? '<p class="small text-muted mb-1">' + esc(t.description) + '</p>' : '') +
              '<span class="badge text-bg-light border me-1">' + esc(t.priority) + '</span>' +
              (t.due_date ? '<span class="small text-muted">due ' + esc(t.due_date) + '</span>' : '') + '</div>' +
              '<div class="task-actions">' +
                '<select class="form-select form-select-sm" data-act="status" aria-label="Change status of ' + esc(t.title) + '">' +
                  ['todo', 'doing', 'done'].map(function (s) { return '<option value="' + s + '"' + (s === t.status ? ' selected' : '') + '>' + s + '</option>'; }).join('') +
                '</select>' +
                '<button class="btn btn-sm btn-outline-dark" data-act="edit">Edit</button>' +
                '<button class="btn btn-sm btn-outline-danger" data-act="delete">Delete</button>' +
              '</div></article>';
          }).join('');
        }
        var m = res.meta;
        document.getElementById('pager').innerHTML = m.pages > 1
          ? '<button class="btn btn-sm btn-outline-dark" id="prev"' + (m.page <= 1 ? ' disabled' : '') + '>Previous</button><span class="small text-muted">Page ' + m.page + ' of ' + m.pages + '</span><button class="btn btn-sm btn-outline-dark" id="next"' + (m.page >= m.pages ? ' disabled' : '') + '>Next</button>'
          : '';
        list.dataset.tasks = JSON.stringify(res.data);
      }).catch(function (e) { toast(e.message, 'danger'); });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var title = f.title.value.trim();
      f.title.classList.toggle('is-invalid', !title);
      if (!title) { f.title.nextElementSibling.textContent = 'Title is required.'; f.title.focus(); return; }
      var payload = { title: title, priority: f.priority.value, status: f.status.value, due_date: f.due.value || null, description: f.desc.value };
      var req = state.editing ? api('PATCH', '/api/tasks/' + state.editing, payload) : api('POST', '/api/tasks', payload);
      req.then(function () {
        toast(state.editing ? 'Task updated.' : 'Task added.');
        resetForm();
        load();
      }).catch(function (err) {
        var d = err.details || {};
        f.title.classList.toggle('is-invalid', Boolean(d.title));
        if (d.title) f.title.nextElementSibling.textContent = d.title;
        f.due.classList.toggle('is-invalid', Boolean(d.due_date));
        if (d.due_date) f.due.nextElementSibling.textContent = d.due_date;
        toast(err.message, 'danger');
      });
    });

    document.getElementById('t-cancel').addEventListener('click', resetForm);

    // Event delegation: one listener handles every task row, including rows added later.
    root.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-act]');
      if (btn && btn.tagName === 'BUTTON') {
        var row = btn.closest('.task-item');
        var id = row.dataset.id;
        var task = JSON.parse(document.getElementById('task-list').dataset.tasks).filter(function (t) { return String(t.id) === id; })[0];
        if (btn.dataset.act === 'delete') {
          if (!window.confirm('Delete "' + task.title + '"?')) return;
          api('DELETE', '/api/tasks/' + id).then(function () { toast('Task deleted.'); load(); }).catch(function (err) { toast(err.message, 'danger'); });
        } else if (btn.dataset.act === 'edit') {
          state.editing = id;
          f.title.value = task.title; f.priority.value = task.priority; f.status.value = task.status; f.due.value = task.due_date || ''; f.desc.value = task.description;
          document.getElementById('t-submit').textContent = 'Save changes';
          document.getElementById('t-cancel').classList.remove('d-none');
          f.title.focus();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
      if (e.target.id === 'prev') { state.page--; load(); }
      if (e.target.id === 'next') { state.page++; load(); }
    });
    root.addEventListener('change', function (e) {
      if (e.target.dataset.act === 'status') {
        var id = e.target.closest('.task-item').dataset.id;
        api('PATCH', '/api/tasks/' + id, { status: e.target.value }).then(function () { toast('Status changed to ' + e.target.value + '.'); load(); }).catch(function (err) { toast(err.message, 'danger'); });
      }
    });
    document.getElementById('f-q').addEventListener('input', debounce(function (e) { state.q = e.target.value.trim(); state.page = 1; load(); }, 300));
    document.getElementById('f-status').addEventListener('change', function (e) { state.status = e.target.value; state.page = 1; load(); });

    load();
  }

  // ---------- Weather (external API) ----------
  function weatherView() {
    view.innerHTML =
      '<h1 class="h3 mb-3">Weather</h1>' +
      '<form id="w-form" class="form-card mb-4 d-flex gap-2 flex-wrap" novalidate>' +
        '<input class="form-control flex-grow-1" id="w-city" value="Sangli" aria-label="City" maxlength="60">' +
        '<button class="btn btn-primary" type="submit">Get forecast</button></form>' +
      '<div id="w-out"></div>';
    var out = document.getElementById('w-out');

    function lookup(city) {
      out.innerHTML = '<p class="text-muted">Looking up ' + esc(city) + '…</p>';
      api('GET', '/api/external/weather?city=' + encodeURIComponent(city)).then(function (res) {
        var w = res.data;
        out.innerHTML =
          '<div class="weather-card"><div><p class="weather-place">' + esc(w.location) + '</p>' +
          '<p class="weather-temp">' + Math.round(w.current.temperatureC) + '°C</p><p class="mb-0">' + esc(w.current.summary) + '</p></div>' +
          '<dl class="weather-meta"><dt>Humidity</dt><dd>' + w.current.humidity + '%</dd><dt>Wind</dt><dd>' + w.current.windKmh + ' km/h</dd></dl></div>' +
          '<div class="row g-2 mt-1">' + w.forecast.map(function (d) {
            return '<div class="col-4"><div class="forecast-day"><strong>' + esc(d.date.slice(5)) + '</strong><span>' + Math.round(d.minC) + '° / ' + Math.round(d.maxC) + '°</span><small>' + esc(d.summary) + '</small></div></div>';
          }).join('') + '</div>' +
          '<p class="small text-muted mt-3">Source: ' + esc(w.source) + (w.cached ? ' (served from the server cache)' : '') + '</p>';
      }).catch(function (err) {
        out.innerHTML = '<div class="alert alert-warning">' + esc(err.message) + '</div>';
      });
    }
    document.getElementById('w-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var city = document.getElementById('w-city').value.trim();
      if (city.length < 2) { out.innerHTML = '<div class="alert alert-warning">Enter a city name.</div>'; return; }
      lookup(city);
    });
  }

  // ---------- Jobs (background queue + cache stats) ----------
  function jobsView() {
    view.innerHTML = '<div class="d-flex justify-content-between align-items-end mb-3"><h1 class="h3 mb-0">Background jobs</h1><span class="small text-muted" id="cache-info"></span></div>' +
      '<p class="text-muted">Your welcome email and task completions are handled by a queue, not by the request that triggered them. This list refreshes every 3 seconds.</p><div id="jobs"></div>';
    function load() {
      api('GET', '/api/jobs').then(function (res) {
        document.getElementById('cache-info').textContent = 'Cache: ' + res.cache.size + ' entries · ' + res.cache.hits + ' hits · ' + res.cache.misses + ' misses';
        document.getElementById('jobs').innerHTML = res.data.length
          ? '<div class="table-responsive"><table class="table align-middle"><thead><tr><th>#</th><th>Type</th><th>Status</th><th>Attempts</th><th>Result</th></tr></thead><tbody>' +
            res.data.map(function (j) {
              var cls = { completed: 'success', failed: 'danger', active: 'primary', retrying: 'warning', queued: 'secondary' }[j.status];
              return '<tr><td>' + j.id + '</td><td>' + esc(j.type) + '</td><td><span class="badge text-bg-' + cls + '">' + j.status + '</span></td><td>' + j.attempts + '/' + j.maxAttempts + '</td><td class="small">' + esc(j.result || j.error || '') + '</td></tr>';
            }).join('') + '</tbody></table></div>'
          : '<div class="empty-state"><p class="mb-0">No jobs yet. Complete a task to create one.</p></div>';
      }).catch(function () {});
    }
    load();
    timers.push(setInterval(load, 3000));
  }

  // ---------- Profile (+ admin-only section: Task 6 authorization) ----------
  function profileView() {
    view.innerHTML = '<h1 class="h3 mb-3">Profile</h1><dl class="profile-list">' +
      '<dt>Name</dt><dd>' + esc(user.name) + '</dd><dt>Email</dt><dd>' + esc(user.email) + '</dd>' +
      '<dt>Role</dt><dd><span class="badge text-bg-dark">' + esc(user.role) + '</span></dd>' +
      '<dt>GitHub linked</dt><dd>' + (user.github ? 'Yes' : 'No') + '</dd></dl><div id="admin"></div>';
    if (user.role === 'admin') {
      api('GET', '/api/admin/users').then(function (res) {
        document.getElementById('admin').innerHTML = '<h2 class="h5 mt-4">All users (admin only)</h2><div class="table-responsive"><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Tasks</th></tr></thead><tbody>' +
          res.data.map(function (u) { return '<tr><td>' + esc(u.name) + '</td><td>' + esc(u.email) + '</td><td>' + esc(u.role) + '</td><td>' + u.tasks + '</td></tr>'; }).join('') + '</tbody></table></div>';
      }).catch(function (err) { toast(err.message, 'danger'); });
    }
  }

  route();
})();
