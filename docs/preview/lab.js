// In-memory preview. Each occurrence owns its attendance and payment state.
const labToday = "2026-12-30";
const labDays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const labRules = [
  { course: "Database Systems", group: "A", room: "Lab 2", day: 3, start: "13:00", end: "14:40", from: "2026-11-25", to: "2027-01-13" },
  { course: "Web Programming", group: "B", room: "Lab 1", day: 1, start: "09:00", end: "10:40", from: "2026-12-21", to: "2027-01-11" }
];
const labRows = [];
let labTab = "Overview";
let labFilter = {};
const labMoney = count => "Rp" + (40500 * count).toLocaleString("id-ID");
const labDate = date => new Date(date + "T12:00").toLocaleDateString("en-GB", {day:"numeric", month:"short", year:"numeric"});
const labName = s => escapeText(s.course + " · Class " + s.group).replaceAll('"', "&quot;");
const labTime = s => `${s.start}–${s.end} · ${escapeText(s.room)}`;

function labDates(rule) {
  const dates = [];
  const d = new Date(rule.from + "T00:00Z");
  d.setUTCDate(d.getUTCDate() + (rule.day - d.getUTCDay() + 7) % 7);
  while (d.toISOString().slice(0, 10) <= rule.to) {
    dates.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return dates;
}

function labAdd(s, date) {
  const past = date < labToday || (date === labToday && s.end <= "12:00");
  labRows.push({...s, id: labRows.length, date, state: past ? "Pending" : "Upcoming"});
}

for (const rule of labRules) labDates(rule).forEach(date => labAdd(rule, date));
labAdd({course:"Data Structures", group:"C", room:"Lab 3", start:"10:00", end:"11:40", covering:"Rani"}, "2026-12-18");
for (const s of labRows) {
  if (["2026-11-25", "2026-12-18"].includes(s.date)) s.state = "Unpaid";
  if (["2026-12-02", "2026-12-09", "2026-12-21"].includes(s.date)) s.state = "Paid";
  if (s.date === "2026-12-16") Object.assign(s, {state:"Covered", by:"Alya"});
}

function labSwitch(tab, state = "") {
  labTab = tab;
  labFilter = {state};
  render();
}

function labPage() {
  const count = state => labRows.filter(s => s.state === state).length;
  const paid = count("Paid"), unpaid = count("Unpaid");
  const stats = [["Unpaid", unpaid], ["Paid", paid], ["Total earned", paid + unpaid]];
  return `<div class="tabs">${["Overview","Sessions","Payments"].map(tab =>
    `<button class="${labTab === tab ? "active" : ""}" aria-pressed="${labTab === tab}" onclick="labSwitch('${tab}')">${tab}</button>`).join("")}
    <button class="outline" style="margin-left:auto" onclick="labForm(false)">Cover a session</button></div>
    <div class="stats">${stats.map(([label,n]) => `<div class="stat"><div><small>${label} · ${n} ${n === 1 ? "session" : "sessions"}</small><b>${labMoney(n)}</b></div></div>`).join("")}</div>
    ${labTab === "Overview" ? labOverview(count("Pending"), unpaid) : labHistory(labTab === "Payments")}`;
}

function labOverview(pending, unpaid) {
  const next = labRows.filter(s => s.state === "Upcoming").sort(labOrder)[0];
  const taught = labRows.filter(s => ["Paid","Unpaid"].includes(s.state));
  const covers = taught.filter(s => s.covering).length;
  return `<div class="columns"><div><section class="block"><div class="eyebrow">Next session</div>
    ${next ? `<h2>${labName(next)}</h2><p>${next.date === labToday ? "Today" : labDate(next.date)} · ${labTime(next)}</p>
    <div class="actions"><button class="outline" onclick="labDetails(${next.id})">Manage session</button></div>` : "<p>No upcoming sessions</p>"}</section>
    <section class="block"><h3>Weekly schedule · ${labRules.length} of 3</h3>
    ${labRules.slice().sort((a,b)=>a.day-b.day).map(r => `<div class="row"><div><strong>${labDays[r.day]} · ${labName(r)}</strong>
    <div>${labTime(r)}</div><small>${labDate(r.from)} – ${labDate(r.to)}</small></div></div>`).join("")}
    <div class="actions"><button class="outline" onclick="labForm(true)" ${labRules.length >= 3 ? "disabled" : ""}>Add weekly class</button></div></section></div>
    <div><section class="block"><h3>To review</h3><p>${pending} awaiting attendance</p>
    <div class="actions"><button class="primary" onclick="labSwitch('Sessions','Pending')">Review attendance</button>
    <button class="outline" onclick="labSwitch('Payments')">Review payments (${unpaid})</button></div></section>
    <section class="block"><h3>Attendance</h3>
    ${[["Regular sessions taught",taught.length-covers],["Covered for others",covers],["Covered by others",labRows.filter(s=>s.by).length]].map(([label,n]) =>
      `<div class="row"><span style="flex:1">${label}</span><b>${n}</b></div>`).join("")}
    <small>Each session you teach earns Rp40.500 once you confirm attendance.</small></section></div></div>`;
}

function labOrder(a,b) {
  return (a.date+a.start).localeCompare(b.date+b.start);
}

function labHistory(payment) {
  const {from="",to="",state="",period=""} = labFilter;
  const rows = labRows.filter(s => (!from || s.date >= from) && (!to || s.date <= to)
    && (!period || (s.date >= labRules[period].from && s.date <= labRules[period].to))
    && (payment ? s.state === "Unpaid" : !state || s.state === state)).sort(labOrder);
  const eligible = payment ? "Unpaid" : "Pending";
  const options = ["Pending","Upcoming","Covered","Absent","Cancelled","Unpaid","Paid"];
  return `<section class="block"><h3>${payment ? "Unpaid sessions" : "Session history"}</h3>
    <form class="tools" onsubmit="event.preventDefault();labFilter=Object.fromEntries(new FormData(this));render()">
    ${payment ? "" : `<label>Period<select name="period"><option value="">All periods</option>${labRules.map((r,i)=>
      `<option value="${i}" ${period === String(i) ? "selected" : ""}>${labDate(r.from)} – ${labDate(r.to)}</option>`).join("")}</select></label>
    <label>Status<select name="state"><option value="">All statuses</option>${options.map(o=>`<option ${o===state?"selected":""}>${o}</option>`).join("")}</select></label>`}
    <label>From<input class="outline" name="from" type="date" value="${from}" onchange="this.form.elements.to.min=this.value"></label>
    <label>To<input class="outline" name="to" type="date" value="${to}" min="${from}"></label>
    <button class="outline">Apply</button><button type="button" onclick="labSwitch(labTab)">Reset</button></form>
    ${rows.some(s=>s.state===eligible) ? `<div class="actions">
    <label class="line"><input type="checkbox" id="labAll" onchange="labSelection(this.checked)"> Select All${payment ? "" : " pending"}</label>
    <span id="labTotal" aria-live="polite">0 selected</span>
    <button class="primary" disabled id="labConfirm" onclick="labUpdate(labSelection(),'${payment ? "Paid" : "Unpaid"}')">${payment ? "Mark as Paid" : "Confirm attendance"}</button></div>` : ""}
    ${rows.map(s=>`<div class="row">
    ${s.state === eligible ? `<input type="checkbox" name="labPick" value="${s.id}" aria-label="Select ${labName(s)} on ${labDate(s.date)}" onchange="labSelection()">` : ""}
    <div style="flex:1;overflow-wrap:anywhere"><strong>${labName(s)}</strong><div class="muted">${labDate(s.date)} · ${labTime(s)}</div>
    ${s.covering ? "Covering for "+escapeText(s.covering) : s.by ? "Covered by "+escapeText(s.by) : "Regular"}</div>
    ${["Pending","Upcoming"].includes(s.state) ? `<button class="outline" onclick="labDetails(${s.id})">${s.state} · Manage</button>` : `<span>${s.state}${["Paid","Unpaid"].includes(s.state) ? " · Rp40.500" : ""}</span>`}</div>`).join("") || "<p>No matching sessions.</p>"}</section>`;
}

function labSelection(all) {
  const boxes = [...document.querySelectorAll('input[name="labPick"]')];
  if (all !== undefined) boxes.forEach(box => box.checked = all);
  const ids = boxes.filter(box=>box.checked).map(box=>Number(box.value));
  byId("labAll").checked = ids.length === boxes.length;
  byId("labAll").indeterminate = ids.length > 0 && ids.length < boxes.length;
  byId("labTotal").textContent = ids.length + " selected · " + labMoney(ids.length);
  byId("labConfirm").disabled = !ids.length;
  return ids;
}

function labUpdate(ids, state, by = "") {
  const allowed = {Paid:["Unpaid"], Unpaid:["Pending"], Absent:["Pending"], Covered:["Pending","Upcoming"], Cancelled:["Pending","Upcoming"]};
  const selected = labRows.filter(s=>ids.includes(s.id) && allowed[state].includes(s.state));
  if (!selected.length || (state === "Covered" && !by.trim())) return;
  selected.forEach(s=>Object.assign(s,{state,by:by.trim()}));
  modal.close();
  render();
  notify(state === "Paid" ? labMoney(selected.length)+" marked as paid" : state === "Unpaid" ? "Attendance confirmed · "+labMoney(selected.length)+" unpaid" : "Session updated");
}

function labDetails(id) {
  const s = labRows[id];
  show(s.course+" · Class "+s.group, `<p>${labDate(s.date)} · ${labTime(s)}</p>
    <p class="muted">${s.covering ? "Covering for "+escapeText(s.covering) : "Changes apply to this session only."}</p>
    <div class="actions">${s.state==="Pending" ? `<button class="primary" onclick="labUpdate([${id}],'Unpaid')">Confirm attendance</button>
    <button class="outline" onclick="labUpdate([${id}],'Absent')">Mark absent</button>` : "<small>Attendance opens after the session ends.</small>"}
    <button onclick="labUpdate([${id}],'Cancelled')">Cancel session</button></div>
    ${s.covering ? "" : `<form class="actions" onsubmit="event.preventDefault();labUpdate([${id}],'Covered',this.elements.assistant.value)">
    <label>Substitute name<input type="text" name="assistant" required pattern=".*\\S.*" maxlength="60"></label><button class="outline">Assign substitute</button></form>`}`);
}

function labForm(weekly) {
  if (weekly && labRules.length >= 3) return;
  show(weekly ? "Add weekly class" : "Cover a session", `<form onsubmit="event.preventDefault();labSave(this,${weekly})" oninput="labBack(this)">
    <div class="fields">${[["Course","course"],["Class","group"],["Laboratory","room"]].map(([label,name]) =>
    `<label>${label}<input required name="${name}" maxlength="60" pattern=".*\\S.*"></label>`).join("")}
    ${weekly ? `<label>Weekday<select name="day">${labDays.map((day,i)=>`<option value="${i}" ${i===3?"selected":""}>${day}</option>`).join("")}</select></label>
    <label>First date<input required name="from" type="date" value="${labToday}"></label><label>Last date<input required name="to" type="date" value="2027-01-13"></label>`
    : `<label>Covering for<input required name="covering" pattern=".*\\S.*" maxlength="60"></label><label>Teaching date<input required name="date" type="date" value="${labToday}"></label>`}
    <label>Start<input required type="time" name="start" value="13:00"></label><label>End<input required type="time" name="end" value="14:40"></label></div>
    <div id="labWarning" role="alert"></div><div class="actions"><button type="button" style="display:none" onclick="labBack(this.form)">Go Back</button>
    <button class="primary" type="submit">Save</button></div></form>`);
}

function labBack(form) {
  byId("labWarning").innerHTML = "";
  form.querySelector('[type="button"]').style.display = "none";
  form.querySelector('[type="submit"]').textContent = "Save";
}

function labOverlap(a,b) {
  const minutes = t => Number(t.slice(0,2))*60 + Number(t.slice(3));
  return Math.max(0, Math.min(minutes(a.end),minutes(b.end)) - Math.max(minutes(a.start),minutes(b.start)));
}

function labSave(form, weekly) {
  const s = Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
  const warning = byId("labWarning");
  if (s.end <= s.start) return warning.textContent = "End time must be later than start time.";
  if (weekly) {
    if (labRules.length >= 3) return warning.textContent = "You already have three weekly classes.";
    if (labRules.some(r=>r.course.toLowerCase()===s.course.toLowerCase() && r.group.toLowerCase()===s.group.toLowerCase()))
      return warning.textContent = "This class already has a weekly schedule.";
    if (s.from > s.to || Date.parse(s.to)-Date.parse(s.from) > 366*86400000)
      return warning.textContent = "Choose a valid period of up to one year for this preview.";
  }
  const dates = weekly ? labDates(s) : [s.date];
  if (!dates.length) return warning.textContent = "The selected period does not include this weekday.";
  const conflicts = labRows.filter(r=>dates.includes(r.date) && !["Cancelled","Covered","Absent"].includes(r.state) && labOverlap(s,r));
  const submit = form.querySelector('[type="submit"]');
  if (conflicts.length && submit.textContent !== "Save Anyway") {
    warning.innerHTML = "<h3>Schedule conflict</h3>" + conflicts.map(r =>
      `<p>${labDate(r.date)} · ${labName(r)} · ${labTime(r)} · ${labOverlap(s,r)} min overlap</p>`).join("");
    form.querySelector('[type="button"]').style.display = "";
    submit.textContent = "Save Anyway";
    return;
  }
  if (weekly) labRules.push(s);
  dates.forEach(date => labAdd(s,date));
  modal.close();
  labSwitch(weekly ? "Overview" : "Sessions");
  notify(weekly ? dates.length+" weekly sessions added" : "Cover session added");
}
