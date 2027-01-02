// Demo data uses the dashboard's fixed date. Timer durations are in seconds.
const focusToday = '2026-12-30';
const focusLog = [
  [30, 40, 'Sketch wireframes', 'UI/UX Competition', 'Competition', 10],
  [30, 45, 'Update project notes', 'UI/UX Competition', 'Competition', 8, true],
  [29, 55, 'Test API endpoints', 'Web Development', 'Academic', 10],
  [28, 90, 'Prepare lab exercises', 'Database Systems', 'Lab Assistant', 14],
  [26, 25, 'Review lecture notes', '', 'Academic', 9],
  [24, 60, 'Design review', 'UI/UX Competition', 'Competition', 10],
  [22, 50, 'Read references', 'Research Methods', 'Academic', 15, true],
  [16, 30, 'Refine typography', 'Personal Portfolio', 'Personal', 8]
].map(([day, minutes, title, project, category, hour, completed]) =>
  ({date: '2026-12-' + day, seconds: minutes * 60, title, project, category, hour, completed, source: 'Timer'}));

const focusPresets = [
  {name: 'Classic', minutes: 25, short: 5, long: 15, interval: 4},
  {name: 'Deep work', minutes: 50, short: 10, long: 30, interval: 3}
];
let focusPreset = focusPresets[0], focusMode = 'Countdown', focusMinutes = 25;
let focusTask = null, focusName = '', focusCategory = '', focusSession = null;

function focusDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  return minutes ? (minutes >= 60 ? Math.floor(minutes / 60) + 'h ' : '') + minutes % 60 + 'm' : seconds + 's';
}

function focusTotal(entries) {
  return entries.reduce((sum, entry) => sum + entry.seconds, 0);
}

function focusSummary() {
  return focusDuration(focusTotal(focusLog.filter(entry => entry.date === focusToday)));
}

function startFocus(task) {
  if (modal.open) modal.close();
  if (!focusSession) {
    focusTask = task || null;
    focusName = focusCategory = '';
  }
  go('Focus Mode');
  if (focusSession) notify('Finish the current session before starting another.');
}

function focusOptions(selected) {
  return work.map((task, i) => !visible(task) || task.done || task.status === 'Cancelled' ? '' :
    `<option value="${i}" ${selected === task ? 'selected' : ''}>${escapeText(task.title)}</option>`).join('');
}

function focusCategories() {
  return `<datalist id="focusCategories">${categories
    .map(name => `<option>${escapeText(name)}</option>`).join('')}</datalist>`;
}

function focusLimit() {
  if (focusMode === 'Stopwatch') return 0;
  return (focusMode === 'Pomodoro' ? focusPreset.minutes : focusMinutes) * 60;
}

function focusElapsed() {
  const s = focusSession;
  if (!s) return 0;
  const ms = s.ms + (s.start ? Date.now() - s.start : 0);
  return Math.min(Math.floor(ms / 1000), s.limit || Infinity);
}

function focusClock() {
  const limit = focusSession?.limit ?? focusLimit();
  const seconds = limit ? limit - focusElapsed() : focusElapsed();
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

function focusPage() {
  const s = focusSession;
  if (!s && focusTask && (!visible(focusTask) || focusTask.done || focusTask.status === 'Cancelled')) focusTask = null;
  const pomodoro = focusMode === 'Pomodoro';
  return `<div class="columns">
    <section class="block" style="text-align:center">
      ${s ? `<div class="eyebrow">${focusMode} · ${s.break ? 'Break' : s.start ? 'Focusing' : 'Paused'}${pomodoro ? ' · Round ' + s.round : ''}</div>
        <h2>${escapeText(s.title)}</h2>` :
        `<div class="tabs" style="justify-content:center">${['Stopwatch','Countdown','Pomodoro'].map(mode =>
          `<button class="${mode === focusMode ? 'active' : ''}" onclick="focusMode='${mode}';render()">${mode}</button>`).join('')}</div>`}
      <div id="focusRing" style="--fill:${s?.limit ? focusElapsed()/s.limit*100 : 0}%;margin:26px auto;width:min(100%,265px);aspect-ratio:1;border-radius:50%;padding:8px;background:conic-gradient(var(--accent) var(--fill),var(--soft) 0)">
        <div style="display:grid;place-content:center;background:var(--panel);height:100%;border-radius:50%">
          <strong id="focusClock" role="timer" style="font:600 clamp(34px,5vw,58px)/1.35 'Segoe UI';font-variant-numeric:tabular-nums;letter-spacing:-2px">${focusClock()}</strong>
          <small>${focusMode === 'Stopwatch' ? 'Elapsed' : 'Remaining'}</small>
        </div>
      </div>
      <div class="tools" style="justify-content:center">${s ? focusControls() :
        `<button class="primary" onclick="focusBegin()">${icon('play')} Start Focus</button>`}</div>
      ${s ? `<p style="margin-top:16px"><button onclick="focusWidget()">Show mini widget</button>
        <button onclick="focusSimulate()">Simulate interruption</button>
        ${s.limit ? '<button onclick="focusFastForward()">Skip to timer end</button>' : ''}</p>` : ''}
    </section>
    <div><section class="block"><h3>${s ? 'Session details' : 'Session setup'}</h3>
      ${s ? `<p>${escapeText(s.task?.next || s.category || 'Quick Focus')}</p>
        <p class="muted">Breaks are excluded from your focus time.</p>` : focusSetup()}
    </section><section class="block"><div class="eyebrow">Focused today</div><h2>${focusSummary()}</h2>
      <div class="tools"><button class="outline" onclick="go('Insights')">View Insights</button>
      <button onclick="focusManual()">Add time</button></div></section></div></div>`;
}

function focusSetup() {
  return `<div class="fields" style="grid-template-columns:minmax(0,1fr)">
    <label>Task<select onchange="focusTask=work[this.value] || null;render()">
      <option value="">Quick Focus · No task</option>${focusOptions(focusTask)}</select></label>
    ${focusTask ? `<p class="muted">${escapeText(focusTask.next || focusTask.project || '')}</p>` :
      `<label>Session name (optional)<input type="text" value="${escapeText(focusName)}" oninput="focusName=this.value"></label>
       <label>Category (optional)<input type="text" value="${escapeText(focusCategory)}" list="focusCategories" oninput="focusCategory=this.value"></label>${focusCategories()}`}
    ${focusMode === 'Countdown' ? `<label>Minutes<input type="number" min="1" max="720" value="${focusMinutes}"
      onchange="this.value=focusMinutes=Math.min(720,Math.max(1,Math.round(this.value)));focusTick()"></label>` : ''}
    ${focusMode === 'Pomodoro' ? `<label>Preset<select onchange="focusPreset=focusPresets[this.value];render()">
      ${focusPresets.map((p,i) => `<option value="${i}" ${p === focusPreset ? 'selected' : ''}>${escapeText(p.name)} · ${p.minutes}/${p.short} min</option>`).join('')}</select></label>
      <small>${focusPreset.long} min break every ${focusPreset.interval} rounds</small>
      <div class="tools"><button class="outline" onclick="focusEdit(false)">Edit preset</button><button onclick="focusEdit(true)">New preset</button></div>` : ''}
  </div>`;
}

function focusEdit(create) {
  const p = focusPreset;
  show(create ? 'New preset' : 'Edit preset', `<form onsubmit="focusSavePreset(this,${create});return false">
    <div class="fields"><label>Name<input type="text" name="title" value="${create ? '' : escapeText(p.name)}" required pattern=".*\\S.*"></label>
    ${Object.entries({minutes:'Focus (min)',short:'Short break (min)',long:'Long break (min)',interval:'Rounds per long break'})
      .map(([key,label]) => `<label>${label}<input name="${key}" type="number" value="${p[key]}" min="1" max="180" required></label>`).join('')}
    <label><input type="checkbox" name="auto" ${p.auto ? 'checked' : ''}> Auto-start next phase</label>
    <label><input type="checkbox" name="sound" ${p.sound ? 'checked' : ''}> Notification sound (preview only)</label></div>
    <div class="actions"><button class="primary">Save preset</button>
    ${!create && focusPresets.length > 1 ? '<button type="button" onclick="focusPresets.splice(focusPresets.indexOf(focusPreset),1);focusPreset=focusPresets[0];modal.close();render()">Delete preset</button>' : ''}</div></form>`);
}

function focusSavePreset(form, create) {
  const data = new FormData(form);
  if (create) focusPresets.push(focusPreset = {});
  Object.assign(focusPreset, {name:data.get('title').trim(), auto:data.has('auto'), sound:data.has('sound')});
  for (const key of ['minutes','short','long','interval']) focusPreset[key] = Number(data.get(key));
  modal.close();
  render();
}

function focusBegin() {
  focusSession = {
    title: focusTask?.title || focusName.trim() || 'Quick Focus',
    task: focusTask, category: focusTask?.category || focusCategory.trim(),
    hour: new Date().getHours(), start: Date.now(), ms: 0, limit: focusLimit(),
    total: 0, break: false, round: 1
  };
  focusRefresh();
}

function focusControls() {
  const s = focusSession;
  const ended = s.limit && focusElapsed() === s.limit;
  return `<button class="primary" onclick="${ended ? 'focusTransition()' : 'focusToggle()'}">${ended ? 'Next steps' : s.start ? 'Pause' : 'Resume'}</button>
    <button class="outline" onclick="focusEnd()">Finish Session</button>`;
}

function focusRefresh() {
  if (byId('focusRing')) render();
  if (byId('focusMini')) focusWidget();
  focusTick();
}

function focusPause() {
  const s = focusSession;
  if (s.start) s.ms += Date.now() - s.start;
  s.start = null;
}

function focusToggle() {
  if (focusSession.start) focusPause();
  else focusSession.start = Date.now();
  focusRefresh();
}

function focusTick() {
  const s = focusSession;
  if (s?.start && s.limit && focusElapsed() >= s.limit) {
    focusPause();
    if (focusMode === 'Pomodoro' && focusPreset.auto) focusNext(!s.break);
    else {
      focusRefresh();
      if (!modal.open) focusTransition();
      else notify('Timer finished. Open Focus Mode for next steps.');
    }
    return;
  }
  const ring = byId('focusRing');
  if (ring) {
    byId('focusClock').textContent = focusClock();
    ring.style.setProperty('--fill', (s?.limit ? focusElapsed() / s.limit * 100 : 0) + '%');
  }
  if (byId('focusMiniClock')) byId('focusMiniClock').textContent = focusClock();
}
setInterval(() => { if (focusSession?.start) focusTick(); }, 500);

function focusTransition() {
  const s = focusSession;
  show(s.break ? 'Break over' : 'Time’s up', `<p>${escapeText(s.title)}</p><div class="tools">
    ${s.break ? '<button class="primary" onclick="focusNext(false)">Resume focus</button>' :
      `<button class="primary" onclick="focusNext(true)">Take a Break</button>
       <button class="outline" onclick="focusNext(false,900)">Continue for 15 min</button>
       <button class="outline" onclick="focusEnd(true)">Start Another Session</button>`}
    <button onclick="focusEnd()">Finish Session</button></div>`);
}

function focusNext(takeBreak, limit) {
  const s = focusSession;
  if (modal.open && !s.start && !(focusMode === 'Pomodoro' && focusPreset.auto)) modal.close();
  if (!s.break) s.total += focusElapsed();
  if (s.break) s.round++;
  const rest = focusMode !== 'Pomodoro' ? 5 :
    s.round % focusPreset.interval === 0 ? focusPreset.long : focusPreset.short;
  Object.assign(s, {break: takeBreak, limit: takeBreak ? rest * 60 : limit || focusLimit(), start: Date.now(), ms: 0});
  focusRefresh();
  notify(takeBreak ? 'Break started' : 'Focus resumed');
}

function focusSimulate() {
  focusPause();
  focusRefresh();
  const idle = Math.min(focusElapsed(), 300);
  show('Welcome back', `<p>Preview a pause after sleep, or exclude up to five idle minutes from this timer.</p>
    <div class="tools"><button class="primary" onclick="modal.close();focusToggle()">Resume</button>
    <button class="outline" onclick="modal.close()">Keep Time</button>
    <button onclick="focusSession.ms-=${idle * 1000};modal.close();focusRefresh()">Exclude Idle Time · ${focusDuration(idle)}</button></div>`);
}

function focusFastForward() {
  focusSession.ms = focusSession.limit * 1000;
  focusSession.start = Date.now();
  focusTick();
}

function focusEnd(again = false) {
  focusPause();
  focusRefresh();
  const s = focusSession;
  const seconds = s.total + (s.break ? 0 : focusElapsed());
  const linked = s.task && visible(s.task);
  show('Finish Session', `<p>${escapeText(s.title)} · ${focusDuration(seconds)}</p>
    <form onsubmit="focusSave(this,${seconds},${again});return false"><div class="fields">
    <label>Progress Note (optional)<textarea name="note"></textarea></label>
    <label>Next Action (optional)<textarea name="next"></textarea></label></div>
    ${linked && !s.task.done ? '<label class="line"><input type="checkbox" name="done"> Mark task complete</label>' : ''}
    <div class="actions"><button class="primary">${again ? 'Save and start another' : 'Save session'}</button>
    <button type="button" onclick="modal.close()">Back</button></div></form>`);
}

function focusSave(form, seconds, again) {
  const s = focusSession, task = s.task, data = new FormData(form);
  const note = data.get('note').trim(), next = data.get('next').trim(), completed = data.has('done');
  if (task && visible(task)) {
    if (completed && !confirmSteps(task)) return;
    if (note) task.note = note;
    if (next) task.next = next;
    if (completed) {
      task.done = true;
      task.status = 'In Progress';
    }
  }
  focusLog.unshift({title:s.title, date:focusToday, category:s.category, project:task?.project,
    hour:s.hour, seconds, completed, note, next, source:focusMode});
  focusSession = null;
  if (task && (task.done || !visible(task))) focusTask = null;
  byId('focusMini')?.remove();
  modal.close();
  render();
  if (again) focusBegin();
  notify('Session saved to Insights');
}

let focusPosition = 'right:20px;bottom:20px';
function focusWidget() {
  let mini = byId('focusMini');
  if (!mini) {
    mini = document.createElement('section');
    mini.id = 'focusMini';
    mini.className = 'block';
    mini.style.cssText = 'position:fixed;z-index:20;margin:0;width:min(330px,95vw);box-shadow:0 10px 35px #0006;' + focusPosition;
    document.body.append(mini);
  }
  mini.innerHTML = `<div class="line" style="justify-content:space-between">
    <span class="eyebrow" style="cursor:move;touch-action:none">${focusSession.break ? 'Break' : focusMode} · Drag</span>
    <button onclick="byId('focusMini').remove()">Hide</button></div>
    <strong>${escapeText(focusSession.title)}</strong><h2 id="focusMiniClock">${focusClock()}</h2>
    <div class="tools">${focusControls()}</div>`;
  const handle = mini.querySelector('span');
  handle.onpointerdown = event => {
    const x = event.clientX - mini.offsetLeft, y = event.clientY - mini.offsetTop;
    handle.setPointerCapture(event.pointerId);
    handle.onpointermove = e => {
      const left = Math.max(0, Math.min(innerWidth - mini.offsetWidth, e.clientX - x));
      const top = Math.max(0, Math.min(innerHeight - mini.offsetHeight, e.clientY - y));
      focusPosition = 'left:' + left + 'px;top:' + top + 'px';
      Object.assign(mini.style, {left:left+'px', top:top+'px', right:'auto', bottom:'auto'});
    };
    handle.onlostpointercapture = () => handle.onpointermove = null;
  };
}

let insightRange = 'Weekly', insightFrom = '2026-12-28', insightTo = focusToday;

function focusManual() {
  show('Manual Entry', `<form onsubmit="focusRecord(this);return false">
    <div class="fields">
      <label>Activity<input name="activity" type="text" pattern=".*\\S.*" required></label>
      <label>Task (optional)<select name="task" onchange="if(this.value) this.form.elements.category.value=work[this.value].category || ''"><option value="">No task</option>${focusOptions()}</select></label>
      <label>Category<input type="text" name="category" list="focusCategories" pattern=".*\\S.*" required></label>
      ${byId('focusCategories') ? '' : focusCategories()}
      <label>Date<input type="date" name="date" max="${focusToday}" value="${focusToday}" required></label>
      <label>Duration (min)<input type="number" name="duration" min="1" max="1440" value="30" required></label>
    </div><p>Manual entries count toward totals but have no start hour.</p>
    <button class="primary">Save entry</button></form>`);
}

function focusRecord(form) {
  const data = new FormData(form), task = work[data.get('task')];
  const date = data.get('date');
  focusLog.unshift({source:'Manual Entry', date, title:data.get('activity').trim(),
    task:task?.title, project:task?.project, category:data.get('category').trim(),
    seconds:60 * Number(data.get('duration'))});
  if (date < insightFrom || date > insightTo) {
    insightRange = 'Custom';
    insightFrom = insightTo = date;
  }
  modal.close();
  render();
  notify('Manual entry saved');
}

function insightSet(range) {
  insightRange = range;
  if (range !== 'Custom') {
    insightFrom = {Daily:focusToday, Weekly:'2026-12-28', Monthly:'2026-12-01'}[range];
    insightTo = focusToday;
  }
  render();
}

function insightBars(entries, key, fallback) {
  const totals = new Map();
  for (const entry of entries) {
    const label = entry[key] || fallback;
    totals.set(label, (totals.get(label) || 0) + entry.seconds);
  }
  const bars = [...totals].sort(([a,x],[b,y]) => key === 'date' ? a.localeCompare(b) : y - x);
  const max = Math.max(1, ...totals.values());
  return bars.map(([label,seconds]) => `<div style="margin-top:14px">
    <div class="line" style="justify-content:space-between">${escapeText(label)}<small>${focusDuration(seconds)}</small></div>
    <div style="height:8px;border-radius:8px;margin-top:6px;background:var(--soft)">
      <div style="height:100%;width:${seconds/max*100}%;border-radius:8px;background:var(--accent)"></div>
    </div></div>`).join('') || '<p class="muted">No sessions in this range.</p>';
}

function insightPeak(entries, key) {
  const totals = new Map();
  for (const entry of entries) {
    if (entry[key] === undefined) continue;
    totals.set(entry[key], (totals.get(entry[key]) || 0) + entry.seconds);
  }
  return [...totals].sort((a,b) => b[1] - a[1])[0]?.[0];
}

function insightsPage() {
  const entries = focusLog.filter(e => e.date >= insightFrom && e.date <= insightTo);
  const total = focusTotal(entries);
  const prior = 2 * Date.parse(insightFrom) - Date.parse(insightTo) - 86400000;
  const previous = focusTotal(focusLog.filter(e => Date.parse(e.date) >= prior && e.date < insightFrom));
  const days = (Date.parse(insightFrom) - prior) / 86400000;
  const overdue = work.filter(t => visible(t) && !t.done && t.status !== 'Cancelled' && t.due && t.due < focusToday);
  const inactive = projects.filter(p => visible(p) && !focusLog.some(e => e.project === p.title && e.date >= '2026-12-24'));
  const peak = insightPeak(entries, 'hour');
  const stats = [
    ['Focused', focusDuration(total)], ['Sessions', entries.length],
    ['Average', focusDuration(Math.round(total / (entries.length || 1)))],
    ['Tasks finished in focus', entries.filter(e => e.completed).length]
  ];
  return `<div class="tabs">
    ${['Daily','Weekly','Monthly','Custom'].map(range => `<button class="${range === insightRange ? 'active' : ''}"
      onclick="insightSet('${range}')">${range}</button>`).join('')}
    <button class="primary" style="margin-left:auto;color:#12141b" onclick="focusManual()">Add manual entry</button></div>
    ${insightRange === 'Custom' ? `<form class="tools" style="margin-bottom:20px" onsubmit="insightFrom=this.elements.from.value;insightTo=this.elements.to.value;render();return false">
      <label>From<input type="date" name="from" value="${insightFrom}" max="${focusToday}" required onchange="this.form.elements.to.min=this.value"></label>
      <label>To<input type="date" name="to" min="${insightFrom}" value="${insightTo}" max="${focusToday}" required></label>
      <button class="outline">Apply range</button></form>` : ''}
    <div class="stats">${stats.map(([label,value]) => `<div class="stat"><div><b>${value}</b><small>${label}</small></div></div>`).join('')}</div>
    <div class="columns">
      <div><section class="block"><h3>Focus by day</h3>
        <p class="muted">${insightFrom} – ${insightTo} · ${focusDuration(previous)} in the previous ${days === 1 ? 'day' : days + ' days'}</p>
        ${insightBars(entries,'date')}
        <div class="session"><small>Most productive day · ${insightPeak(entries,'date') || '—'}</small>
          <strong>Top start hour · ${peak === undefined ? '—' : String(peak).padStart(2,'0') + ':00'}</strong>
          <small>Based on timer sessions only</small></div>
      </section>
      <section class="block"><h3>Session history</h3>
      ${entries.slice().sort((a,b) => b.date.localeCompare(a.date)).map(e => `<div class="row">
        <div style="flex:1">${escapeText(e.title)}<small>${e.source} · ${e.date} · ${escapeText(e.task || e.category || 'Uncategorized')}</small>
        ${e.note ? '<small>Note · ' + escapeText(e.note) + '</small>' : ''}
        ${e.next ? '<small>Next · ' + escapeText(e.next) + '</small>' : ''}</div>
        <strong>${focusDuration(e.seconds)}</strong></div>`).join('') || '<small>No sessions yet.</small>'}</section></div>
      <div><section class="block"><h3>By category</h3>${insightBars(entries,'category','Uncategorized')}</section>
      <section class="block"><h3>By project</h3>${insightBars(entries,'project','No project')}</section>
      <section class="block"><h3>Needs attention today</h3>
        <p>Overdue tasks · ${overdue.length}</p><small>${overdue.map(t => escapeText(t.title)).join(', ')}</small>
        <p>Projects without focus in 7 days · ${inactive.length}</p><small>${inactive.map(p => escapeText(p.title)).join(', ')}</small>
      </section></div>
    </div>`;
}
