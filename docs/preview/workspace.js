const projects = [
 {title:'UI/UX Competition',goal:'Build my portfolio',milestone:'Design submission',resources:['Competition brief.pdf','Design workspace']},
 {title:'Database Systems',milestone:'Week 12',resources:['Lab 2 materials']},
 {title:'Web Development',goal:'Build my portfolio',milestone:'Final assessment',resources:['API documentation']}
];
const ideas=[{title:'Learn Blender',note:'Model a low-poly island.'},{title:'Build a reading tracker',note:'Explore a local desktop tool.'}];
const goals=[{title:'Build my portfolio',mode:'Automatic'},{title:'Read 12 books',mode:'Numeric',value:5,target:12},{title:'Learn Rust',mode:'Manual',value:40,target:100}];
const work=[
 {title:'Design the landing page',project:'UI/UX Competition',minutes:45,energy:'Medium',next:'Sketch the hero section and its primary action.',note:'Finished the responsive navigation bar.',status:'In Progress',category:'Competition',resources:['Landing page design'],steps:[{title:'Set typography',done:true},{title:'Sketch the hero section',minutes:25}]},
 {title:'Review lab materials',project:'Database Systems',minutes:15,energy:'Low',next:'Check exercise 3 before the afternoon session.',category:'Lab Assistant'},
 {title:'Finish the API report',project:'Web Development',minutes:60,energy:'High',next:'Add the results from the final endpoint test.',category:'Academic'},
 {title:'Update project notes',project:'UI/UX Competition',minutes:20,energy:'Low',done:true},
 {title:'Submit design proposal',project:'UI/UX Competition',minutes:30,energy:'Medium',due:'2026-12-31'},
 {title:'Draft research outline',project:'',minutes:45,energy:'High',due:'2027-01-02'}
];
const today='2026-12-30';
for(const item of work)item.due??=today;
const categories=['Academic','Competition','Lab Assistant','Personal Project','Learning','Personal','Other'];
const statuses=['To Do','In Progress','Waiting','On Hold','Completed','Cancelled'];
const collections={Task:work,Project:projects,Goal:goals,Idea:ideas};
const settings={startup:'Open Dashboard',close:'Minimize to System Tray',frequency:'Daily',retention:'7',backup:true};
const preferences={time:'60',energy:'Medium',filter:'Active'};
let pageName='Today',selectedTask,selectedProject,toastTimeout;
const page=byId('page');
const safe=value=>escapeText(value??'').replaceAll('"','&quot;').replaceAll("'","&#39;");
function notify(message){
 const toast=byId('toast');
 toast.textContent=message;toast.hidden=false;
 clearTimeout(toastTimeout);
 toastTimeout=setTimeout(()=>toast.hidden=true,3200);
}
for(const item of sidebar.querySelectorAll('.nav')){
 const button=document.createElement('button');
 button.className='nav';
 button.title=item.title;
 button.setAttribute('aria-label',item.title);
 button.innerHTML=item.innerHTML;
 button.onclick=()=>go(item.title);
 byId('mobile').add(new Option(item.title,item.title));
 item.replaceWith(button);
}
function go(destination){
 modal.close();
 pageName=destination;
 render();
 window.scrollTo(0,0);
}
function render(){
 const parent=({'Task Workspace':'Tasks','Project Details':'Projects'})[pageName]||pageName;
 byId('mobile').value=parent;
 sidebar.querySelectorAll('.nav').forEach(button=>{
  button.classList.toggle('active',button.title===parent);
  button.setAttribute('aria-current',button.title===parent?'page':'false');
 });
 byId('title').textContent=pageName;
 const screens={Today:dashboard,Tasks:taskList,Projects:()=>catalog('Project'),Goals:()=>catalog('Goal'),Ideas:()=>catalog('Idea'),'Project Details':projectPage,'Task Workspace':workspace,'Lab Assistant':labPage,'Focus Mode':focusPage,Insights:insightsPage,Trash:trash,Settings:settingsPage};
 page.innerHTML=screens[pageName]();
 if(pageName==='Today')paint();
}
function options(values,current){
 return values.map(v=>'<option '+(v===current?'selected':'')+'>'+safe(v)+'</option>').join('');
}
function panel(title,html){
 return '<section class="block"><h3>'+safe(title)+'</h3>'+html+'</section>';
}
function blank(text){return '<p class="muted">'+safe(text)+'</p>'}
function taskStatus(task){return task.done?'Completed':task.status||'To Do'}
function visible(task){return !task.deleted&&!projects.some(p=>p.deleted&&p.title===task.project)}
function actionable(task){return visible(task)&&['To Do','In Progress'].includes(taskStatus(task))}
function confirmSteps(task){
 const open=(task.steps||[]).filter(s=>!s.done);
 if(open.length&&!confirm('Complete this task and all remaining subtasks ('+open.length+')?'))return false;
 for(const step of open)step.done=true;
 return true;
}
function toggleDone(index){
 const task=work[index];
 if(!task.done&&!confirmSteps(task)){render();return}
 task.done=!task.done;task.status='In Progress';
 if(modal.open)modal.close();
 render();
}
function rows(tasks){
 return tasks.map(task=>{
  const i=work.indexOf(task);
  return `<div class="row"><input type="checkbox" aria-label="Complete ${safe(task.title)}" ${task.done?'checked':''} onchange="toggleDone(${i})">
  <button onclick="openTask(${i})"><span>${safe(task.title)}</span><small>${safe(task.project||task.category||'Personal')} · ${taskStatus(task)}</small></button>
  <small>${task.due&&task.due!==today?safe(task.due):task.minutes?task.minutes+' min':'No estimate'}</small></div>`;
 }).join('')||blank('No tasks here.');
}
function dashboard(){
 const active=work.filter(actionable);
 const due=active.filter(t=>t.due&&t.due<=today);
 const time=Number(preferences.time);
 const score=t=>Number(due.includes(t))*5+Number(!time||t.minutes<=time)*3+Number(t.energy===preferences.energy)*2+Number(t.priority==='High')*2;
 const sorted=active.slice().sort((a,b)=>score(b)-score(a));
 const pick=sorted[0];
 const sessions=labRows.filter(s=>s.state==='Upcoming').sort(labOrder);
 const next=sessions[0];
 const agenda=next?`<div class="session"><small>${labDate(next.date)} · ${labTime(next)}</small><strong>${labName(next)}</strong></div>`:blank('No upcoming sessions.');
 const reasons=pick?[due.includes(pick)&&'Due today or overdue',pick.priority==='High'&&'High priority',pick.minutes&&pick.minutes<=time&&'Fits your available time',pick.energy===preferences.energy&&'Matches your energy'].filter(Boolean):[];
 page.onclick=event=>{
  if(event.target.id==='why')show('Why this task?',blank(reasons.join(' · ')||'Available to start now.'));
  if(event.target.id==='alternatives')show('Other suggestions',rows(sorted.slice(1,3)));
 };
 const step=pick?.steps?.find(s=>!s.done&&s.minutes<=time);
 const length=pick?.minutes>time?(step?.minutes||time):pick?.minutes;
 const follow=work.filter(t=>visible(t)&&['Waiting','On Hold'].includes(taskStatus(t))&&t.follow&&t.follow<=today);
 return `<div class="tools"><label>Available time<select onchange="preferences.time=this.value;render()">${[15,30,45,60,120].map(n=>'<option value="'+n+'" '+(time===n?'selected':'')+'>'+n+' min</option>').join('')}</select></label>
 <label>Energy<select onchange="preferences.energy=this.value;render()">${options(['Any','Low','Medium','High'],preferences.energy)}</select></label></div>
 <section class="hero"><canvas aria-hidden="true"></canvas><div class="eyebrow line">${icon('star')} What’s next?</div>
 ${pick?`<h2>${safe(pick.title)}</h2><div class="meta">${safe(pick.project||'Personal')} · ${length?length+' min':'No estimate'} · ${due.includes(pick)?'Due today or earlier':safe(pick.due||'No deadline')}</div>
 <p>${safe(step?.title||pick.next||'Choose the first small step.')}</p>
 <div class="actions"><button class="primary" onclick="openTask(${work.indexOf(pick)},true)">Start Working ${icon('arrow')}</button>
 <button class="secondary" id="alternatives">Other Suggestions</button><button id="why">Why this task?</button></div>`:'<h2>All caught up</h2><button class="primary" onclick="go(\'Ideas\')">Explore Ideas</button>'}</section>
 <div class="stats">${[['tasks',due.filter(t=>t.due===today).length,'Tasks due today'],['clock',focusSummary(),'Focused today'],['lab',sessions.filter(s=>s.date===today).length,'Upcoming labs today']].map(([symbol,value,label])=>`<div class="stat"><div class="tile">${icon(symbol)}</div><div><b>${value}</b><small>${label}</small></div></div>`).join('')}</div>
 ${follow.length?panel('Needs attention',rows(follow)):''}
 <div class="columns"><div>${panel('Due today',rows(work.filter(t=>visible(t)&&t.due===today&&taskStatus(t)!=='Cancelled')))}${panel('Continue working',rows(active.filter(t=>taskStatus(t)==='In Progress')))}</div>
 <div>${panel('Upcoming session',agenda+'<button class="outline" style="margin-top:14px" onclick="go(\'Lab Assistant\')">View schedule</button>')}${panel('Upcoming deadlines',rows(active.filter(t=>t.due>today)))}</div></div>`;
}
function taskList(){
 const filter=preferences.filter;
 const tasks=work.filter(t=>visible(t)&&(filter==='All'||(filter==='Active'?!['Completed','Cancelled'].includes(taskStatus(t)):taskStatus(t)===filter)));
 return `<div class="tabs">${['Active','In Progress','Waiting','On Hold','Completed','All'].map(name=>`<button class="${filter===name?'active':''}" onclick="preferences.filter=this.textContent;render()">${name}</button>`).join('')}</div>${panel('Tasks · '+tasks.length,rows(tasks))}`;
}
function editTask(index,project='',title=''){
 const task=work[index]||{project,title};
 show(work[index]?'Edit task':'Quick Add',`<form id="taskForm"><div class="fields">
 <label>Title<input type="text" name="title" required maxlength="100" autofocus value="${safe(task.title)}"></label>
 <label>Project<select name="project"><option value="">No project</option>${options(projects.filter(p=>!p.deleted).map(p=>p.title),task.project)}</select></label>
 <label>Due date<input type="date" name="due" value="${task.due||''}"></label>
 <label>Duration (minutes)<input type="number" name="minutes" min="1" value="${task.minutes||''}"></label>
 <label>Energy<select name="energy">${options(['Any','Low','Medium','High'],task.energy)}</select></label>
 <label>Priority<select name="priority">${options(['Normal','High','Low'],task.priority)}</select></label>
 <label>Category<select name="category">${options(categories,task.category||'Personal')}</select></label>
 <label>Next action<input type="text" name="next" value="${safe(task.next)}"></label></div>
 <button class="primary">Save Task</button></form>`);
 byId('taskForm').onsubmit=event=>{
  event.preventDefault();
  const fields=Object.fromEntries(new FormData(event.target));
  if(!fields.title.trim())return;
  Object.assign(task,fields,{minutes:Number(fields.minutes)});
  if(!work[index])work.push(task);
  modal.close();render();notify('Task saved');
 };
}
function openTask(index,start=false){
 selectedTask=work[index];
 if(start&&taskStatus(selectedTask)==='To Do')selectedTask.status='In Progress';
 go('Task Workspace');
}
function changeStatus(value){
 const task=selectedTask;
 if(value==='Completed'&&!confirmSteps(task)){render();return}
 task.done=value==='Completed';task.status=task.done?'In Progress':value;
 if(['Waiting','On Hold'].includes(value)){
  show('Follow-up','<div class="fields"><label>Reason (optional)<input type="text" id="reason"></label><label>Follow-up date (optional)<input type="date" id="follow"></label></div><button id="saveFollow" class="primary">Save Changes</button>');
  byId('saveFollow').onclick=()=>{task.follow=byId('follow').value;task.reason=byId('reason').value;modal.close();render()};
 }
 render();
}
function workspace(){
 const t=selectedTask,i=work.indexOf(t),project=projects.find(p=>p.title===t.project);
 const links=[...(t.resources||[]),...(project?.resources||[])];
 return `<section class="block"><div class="eyebrow">${safe(t.project||'Personal')}</div><h2>${safe(t.title)}</h2>
 <div class="tools"><select aria-label="Status" onchange="changeStatus(this.value)">${options(statuses,taskStatus(t))}</select><button class="outline" onclick="editTask(${i})">Edit task</button>
 <button onclick="removeItem('Task',${i})">Move to Trash</button></div>
 <div class="actions"><button class="primary" onclick="startFocus(selectedTask)">${icon('play')} Start Focus</button><button class="outline" onclick="toggleDone(${i})">${t.done?'Reopen Task':'Mark Complete'}</button></div></section>
 ${t.follow?panel('Follow-up',safe(t.follow+' · '+(t.reason||''))):''}
 <div class="columns"><div>${panel('Next action',safe(t.next||'No next action yet.'))}${panel('Last session',safe(t.note||'No notes yet.'))}
 ${panel('Resources','<div class="tools">'+links.map(link=>`<button class="outline" onclick="notify('Shortcut preview · '+this.textContent)">${icon('folder')}${safe(link)}</button>`).join('')+'<button onclick="addDetail(\'resources\')">+ Add shortcut</button></div>')}</div>
 ${panel('Subtasks',(t.steps||[]).map((s,j)=>`<label class="row"><input type="checkbox" ${s.done?'checked':''} onchange="selectedTask.steps[${j}].done=this.checked;selectedTask.done=false;render()">${safe(s.title)}</label>`).join('')+'<button onclick="addDetail(\'steps\')">+ Add subtask</button>')}</div>`;
}
function addDetail(key){
 show(key==='steps'?'Add subtask':'Add shortcut','<form id="detailForm"><input type="text" aria-label="Name or path" placeholder="Name or path" required autofocus><button class="primary">Add</button></form>');
 byId('detailForm').onsubmit=event=>{
  event.preventDefault();
  const title=event.target.querySelector('input').value.trim();
  if(!title)return;
  (selectedTask[key]??=[]).push(key==='steps'?{title}:title);
  modal.close();render();
 };
}
function average(items){
 return items.length?items.reduce((sum,n)=>sum+n,0)/items.length:0;
}
function taskProgress(task){
 if(task.done)return 100;
 return average((task.steps||[]).map(s=>s.done?100:0));
}
function projectProgress(project){
 return average(work.filter(t=>visible(t)&&t.project===project.title&&taskStatus(t)!=='Cancelled').map(taskProgress));
}
function goalProgress(goal){
 if(goal.mode!=='Automatic')return Math.min(100,goal.value/goal.target*100);
 return average([...projects.filter(p=>!p.deleted&&p.goal===goal.title).map(projectProgress),
 ...work.filter(t=>visible(t)&&!t.project&&t.goal===goal.title).map(taskProgress)]);
}
function meter(value){
 return `<progress aria-label="Progress" max="100" value="${value}"></progress><small>${Math.round(value)}% complete</small>`;
}
function catalog(type){
 const cards=collections[type].map((item,i)=>{
  if(item.deleted)return '';
  let info='',buttons='';
  if(type==='Project'){
   info=blank(item.milestone||'No milestone')+meter(projectProgress(item));
   buttons=`<button class="outline" onclick="selectedProject=projects[${i}];go('Project Details')">Open project</button>`;
  }else if(type==='Goal'){
   info=blank(item.mode+(item.mode==='Numeric'?' · '+item.value+' of '+item.target:''))+meter(goalProgress(item));
   buttons=`<button class="outline" onclick="editGoal(${i})">${item.mode==='Automatic'?'Linked work':'Update progress'}</button>`;
  }else{
   info=blank(safe(item.note||'Saved for later'));
   buttons=`<button class="outline" onclick="convertIdea(${i},'Task')">Create task</button><button class="outline" onclick="convertIdea(${i},'Project')">Create project</button>`;
  }
  return panel(item.title,info+`<div class="actions">${buttons}<button aria-label="Move to Trash" onclick="removeItem('${type}',${i})">${icon('trash')}</button></div>`);
 }).join('');
 return `<div class="tabs"><button class="outline" onclick="createItem('${type}')">+ New ${type}</button></div><div class="grid">${cards||blank('Nothing here yet.')}</div>`;
}
function createItem(type){
 show('New '+type,`<form id="createForm"><div class="fields"><label>Title<input type="text" required autofocus name="title"></label>
 ${type==='Goal'?'<label>Tracking<select name="mode">'+options(['Automatic','Numeric','Manual'])+'</select></label><label>Numeric target<input name="target" type="number" min="1" value="10"></label>':type==='Project'?'<label>First milestone<input name="milestone" type="text"></label>':'<label>Description<input name="note" type="text"></label>'}</div>
 <p id="error"></p><button class="primary">Create</button></form>`);
 byId('createForm').onsubmit=event=>{
  event.preventDefault();
  const item=Object.fromEntries(new FormData(event.target));
  item.title=item.title.trim();
  if(!item.title||collections[type].some(t=>t.title===item.title)){byId('error').textContent='Enter a unique title.';return}
  if(type==='Goal'){item.value=0;item.target=item.mode==='Manual'?100:Number(item.target)}
  collections[type].push(item);modal.close();render();
 };
}
function editGoal(i){
 const goal=goals[i];
 const choices=[...projects.filter(p=>!p.deleted),...work.filter(t=>visible(t)&&!t.project)];
 const auto=goal.mode==='Automatic';
 show(goal.title,`<form id="linkForm">${auto?choices.map((item,n)=>`<label class="row"><input type="checkbox" name="linked" value="${n}" ${item.goal===goal.title?'checked':''}>${safe(item.title)}</label>`).join('')||blank('Create a project or a standalone task first.'):`<div class="fields"><label>Progress out of ${goal.target}<input name="value" required type="number" min="0" max="${goal.target}" value="${goal.value}"></label></div>`}<button class="primary">Save</button></form>`);
 byId('linkForm').onsubmit=event=>{
  event.preventDefault();
  const fields=new FormData(event.target);
  if(auto)choices.forEach((item,n)=>{
   if(fields.getAll('linked').includes(String(n)))item.goal=goal.title;
   else if(item.goal===goal.title)item.goal='';
  });
  else goal.value=Number(fields.get('value'));
  modal.close();render();
 };
}
function convertIdea(i,type){
 const idea=ideas[i];
 if(type==='Project'&&projects.some(p=>p.title===idea.title)){notify('This project already exists.');return}
 collections[type].push({title:idea.title,note:idea.note,project:'',due:today});
 ideas.splice(i,1);go(type+'s');notify(type+' created');
}
function projectPage(){
 const p=selectedProject;
 return panel(p.title,blank('Milestone · '+safe(p.milestone||'Unassigned'))+meter(projectProgress(p))+
 `<div class="actions"><button class="primary" onclick="editTask(undefined,selectedProject.title)">+ Add task</button><button onclick="go('Projects')">All projects</button></div>`)+
 panel('Project tasks',rows(work.filter(t=>visible(t)&&t.project===p.title)))+
 panel('Shared resources',(p.resources||[]).map(resource=>`<button class="outline" onclick="notify('Shortcut preview · '+this.textContent)">${safe(resource)}</button>`).join(' ')||blank('No shared resources yet.'));
}
function removeItem(type,index){
 const item=collections[type][index];
 item.deleted=true;
 go(type+'s');notify('Moved to Trash');
}
function trash(){
 const entries=Object.entries(collections).flatMap(([type,items])=>items.map((item,index)=>item.deleted?
 `<div class="row"><div style="flex:1">${safe(item.title)}<small>${type} · 30 days left</small></div>
 <button class="outline" onclick="collections['${type}'][${index}].deleted=false;render();notify('Restored')">Restore</button>
 <button aria-label="Delete permanently" onclick="erase('${type}',${index})">${icon('trash')}</button></div>`:'')).join('');
 return panel('Recently deleted',entries||blank('Trash is empty. Deleted items stay here for 30 days.'));
}
function erase(type,index){
 show('Delete permanently?','<p>This will remove the selected demo item and its contents.</p><button class="primary" id="erase">Delete permanently</button>');
 byId('erase').onclick=()=>{
  const [item]=collections[type].splice(index,1);
  if(type==='Project')for(let j=work.length-1;j>=0;j--)if(work[j].project===item.title)work.splice(j,1);
  if(type==='Goal')for(const child of [...projects,...work])if(child.goal===item.title)child.goal='';
  modal.close();render();
 };
}
let backup;
function saveBackup(){
 backup=structuredClone({work,projects,ideas,goals});
 render();notify('Demo snapshot saved in this tab');
}
function restoreBackup(){
 show('Restore demo snapshot?','<p>Replace the tasks, projects, goals and ideas in this preview with the saved sample data.</p><button class="primary" id="restore">Restore</button>');
 byId('restore').onclick=()=>{
  for(const [name,list] of Object.entries({work,projects,ideas,goals}))list.splice(0,list.length,...structuredClone(backup[name]));
  show('Check resource links','<p>Demo snapshot restored. One linked file is missing.</p><strong>Competition brief.pdf</strong><div class="actions"><button class="primary" id="relink">Relink Resource</button><button id="unlink">Remove Shortcut</button></div>');
  const links=projects[0]?.resources;
  const index=links?.indexOf('Competition brief.pdf')??-1;
  if(index<0){modal.close();notify('Demo snapshot restored');return}
  byId('unlink').onclick=()=>{links.splice(index,1);modal.close();notify('Shortcut removed')};
  byId('relink').onclick=()=>{
   show('Relink Resource','<form id="linkResource"><label>New demo path<input type="text" required></label><button class="primary">Save</button></form>');
   byId('linkResource').onsubmit=e=>{e.preventDefault();links[index]=e.target.querySelector('input').value;modal.close();notify('Resource relinked')};
  };
 };
}
function settingsPage(){
 const select=(title,key,values)=>`<label>${title}<select onchange="settings['${key}']=this.value">${options(values,settings[key])}</select></label>`;
 const toggle=(title,key)=>`<label class="row"><input type="checkbox" ${settings[key]!==false?'checked':''} onchange="settings['${key}']=this.checked">${title}</label>`;
 return panel('Windows preferences','<div class="fields">'+select('Startup','startup',['Open Dashboard','Start in System Tray','Manual Launch'])+select('Close button','close',['Minimize to System Tray','Exit Application','Ask Every Time'])+'</div>')+
 '<div class="columns">'+panel('Backup & recovery',toggle('Automatic backup','backup')+'<div class="fields">'+select('Frequency','frequency',['Daily','Weekly'])+select('Copies to keep','retention',['3','7','14','30'])+'</div>'+blank('Preview only · This snapshot covers workspace data in this tab.')+
 `<div class="actions"><button class="primary" onclick="saveBackup()">Create Backup</button><button class="outline" ${backup?'':'disabled'} onclick="restoreBackup()">Restore Backup</button></div>`)+
 panel('Notifications',['Task deadlines','Overdue tasks','Lab sessions','Pending attendance','Follow-ups','Focus and breaks','Quiet hours'].map((title,i)=>toggle(title,'notify'+i)).join(''))+'</div>';
}
render();
