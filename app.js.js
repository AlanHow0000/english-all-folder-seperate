// ============================
// 🔧 Voiceflow project IDs
// ============================
const VF_PROJECT = {
  ordering:    '68985df43b90d9d386b3e573',
  appointment: '689af5bc3b90d9d386b4b06f',
  telephone:   '689af8fe3b90d9d386b4b1c9',
  travel:      '689b05df3b90d9d386b4b87f',
  smalltalks:  '689b0e5c3b90d9d386b4ba66',
  interview:   '689b2fa13b90d9d386b4c4f5',
  negotiating: '689b32823b90d9d386b4c5e2',
  networking:  '689b35373b90d9d386b4c76a',
  presentation:'689b376e9f2f40a7aa3ea337',
  prospects:   '689b3ef19f2f40a7aa3ea834',
};

// ============================
// ⚙️ Config
// ============================
const POINTS_PER_COMPLETION = 50;
const GATE_SECONDS = 240;       // 4 minutes before "Mark Completed" auto-enables
const SESSION_SECONDS = 600;    // 10 minute soft timer
const DAILY_BONUS = 20;
const WEEKLY_BONUS = 100;
const WEEK_TARGET = 5;

// ============================
// 🧠 Local state
// ============================
const state = {
  name: localStorage.getItem('ll_name') || '',
  points: Number(localStorage.getItem('ll_points') || 0),
  completedCount: Number(localStorage.getItem('ll_completed') || 0),
  lastScenario: localStorage.getItem('ll_lastScenario') || '',
  lastActiveDate: localStorage.getItem('ll_lastDate') || '',
  streak: Number(localStorage.getItem('ll_streak') || 0),

  sessionStart: 0,
  timerId: null,
};

// Level math
function pointsForLevel(level){ if (level<=1) return 0; let total=0, base=100; for(let i=1;i<level;i++){ total+=base; base=Math.round(base*1.2);} return total; }
function currentLevel(points){ let L=1; while(points>=pointsForLevel(L+1)) L++; return L; }

// UI refs
const el = {
  points: document.getElementById('points'),
  streak: document.getElementById('streak'),
  completed: document.getElementById('completed'),
  level: document.getElementById('level'),
  levelBar: document.getElementById('levelBar'),
  nextLevelAt: document.getElementById('nextLevelAt'),
  resumeBtn: document.getElementById('resumeBtn'),
  resetBtn: document.getElementById('resetBtn'),
  saveNameBtn: document.getElementById('saveNameBtn'),
  nameInput: document.getElementById('studentName'),
  year: document.getElementById('year'),

  // modal
  backdrop: document.getElementById('modalBackdrop'),
  title: document.getElementById('modalTitle'),
  badge: document.getElementById('scenarioBadge'),
  frame: document.getElementById('vfFrame'),
  closeBtn: document.getElementById('closeModalBtn'),
  markBtn: document.getElementById('markCompleteBtn'),
  timer: document.getElementById('timer'),

  // challenges
  dailyStatus: document.getElementById('dailyStatus'),
  weeklyStatus: document.getElementById('weeklyStatus'),

  // toast/confetti
  toast: document.getElementById('toast'),
  confetti: document.getElementById('confetti'),
};

function fmtDate(d){ return d.toISOString().slice(0,10); }
function pad(n){ return String(n).padStart(2,'0'); }

// Persist
function persist(){
  localStorage.setItem('ll_name', state.name);
  localStorage.setItem('ll_points', String(state.points));
  localStorage.setItem('ll_completed', String(state.completedCount));
  localStorage.setItem('ll_lastScenario', state.lastScenario);
  localStorage.setItem('ll_lastDate', state.lastActiveDate);
  localStorage.setItem('ll_streak', String(state.streak));
}

// Render header stats
function render(){
  el.points.textContent = state.points;
  el.streak.textContent = state.streak;
  el.completed.textContent = state.completedCount;
  const lvl = currentLevel(state.points);
  el.level.textContent = lvl;
  const next = pointsForLevel(lvl+1), prev = pointsForLevel(lvl);
  el.nextLevelAt.textContent = next;
  const width = Math.max(2, Math.min(100, Math.round(((state.points - prev)/(next - prev))*100)));
  el.levelBar.style.width = width + '%';
  el.resumeBtn.disabled = !state.lastScenario;
  el.year.textContent = new Date().getFullYear();
  el.nameInput.value = state.name;
  renderChallenges();
}

// 🔥 Streak
function updateStreakOnActivity(){
  const today = fmtDate(new Date());
  if (!state.lastActiveDate){ state.streak = 1; }
  else {
    const diff = Math.round((new Date(today) - new Date(state.lastActiveDate))/(1000*60*60*24));
    if (diff === 1) state.streak += 1;
    else if (diff > 1) state.streak = 1;
  }
  state.lastActiveDate = today;
}

// ===== Challenges (local-only) =====
function weekStartStr(d=new Date()){
  const dt = new Date(d);
  const day = (dt.getDay()+6)%7; // Monday=0
  dt.setHours(0,0,0,0);
  dt.setDate(dt.getDate()-day);
  return dt.toISOString().slice(0,10);
}
function getWeekSet(){
  const id = weekStartStr();
  const key = 'll_weekSet_'+id;
  const raw = localStorage.getItem(key);
  return { id, key, set: new Set(raw ? JSON.parse(raw) : []) };
}
function setWeekSet(ws){
  localStorage.setItem(ws.key, JSON.stringify([...ws.set]));
}
function weeklyAwarded(){
  const id = weekStartStr();
  return localStorage.getItem('ll_weekAwarded_'+id) === '1';
}
function setWeeklyAwarded(){
  const id = weekStartStr();
  localStorage.setItem('ll_weekAwarded_'+id, '1');
}
function dailyAwardedToday(){
  const today = fmtDate(new Date());
  return localStorage.getItem('ll_dailyBonusDate') === today;
}
function setDailyAwardedToday(){
  const today = fmtDate(new Date());
  localStorage.setItem('ll_dailyBonusDate', today);
}
function renderChallenges(){
  el.dailyStatus.textContent = dailyAwardedToday() ? 'Done ✓' : 'Not done';
  const ws = getWeekSet();
  const count = ws.set.size;
  el.weeklyStatus.textContent = (weeklyAwarded() ? 'Completed ✓' : `${count} / ${WEEK_TARGET}`);
}

// ===== Modal: Voiceflow loader (embedded) =====
function recreateVFFrame() {
  const old = el.frame;
  const fresh = document.createElement('iframe');
  fresh.id = 'vfFrame';
  fresh.title = 'Voiceflow Chat';
  fresh.src = 'about:blank';
  fresh.setAttribute('allow', 'microphone; clipboard-read; clipboard-write;');
  old.parentNode.replaceChild(fresh, old);
  el.frame = fresh;
  return fresh;
}

function loadVFInIframe(projectID){
  const doc = el.frame.contentWindow.document;
  const html = `
<!DOCTYPE html><html><head>
<meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  html,body{margin:0;height:100%;background:#0b112d;color:#e6e9f7;font-family:Inter,system-ui,Arial}
  .vfrc-launcher{display:none !important;}
  .vfrc-widget{
    position: static !important; inset:auto !important;
    margin:18px auto !important; box-shadow:none !important;
    width:min(900px,96%) !important; height:calc(100vh - 36px) !important;
    border-radius:16px !important;
  }
  .vfrc-chat,.vfrc-widget__container{height:100% !important; max-height:none !important;}
</style>
</head><body>
<script type="text/javascript">
(function(d,t){
  var v=d.createElement(t);
  v.type="text/javascript";
  v.src="https://cdn.voiceflow.com/widget-next/bundle.mjs";
  v.onload=function(){
    try{
      window.voiceflow.chat.load({
        verify:{ projectID:"${projectID}" },
        url:"https://general-runtime.voiceflow.com",
        versionID:"production",
        voice:{ url:"https://runtime-api.voiceflow.com" }
      });
      window.voiceflow.chat.open?.();
      setTimeout(()=>window.voiceflow.chat.open?.(), 600);
    }catch(e){ console.error(e); }
  };
  (d.head||d.body).appendChild(v);
})(document,"script");
<\/script>
</body></html>`;
  doc.open(); doc.write(html); doc.close();
}

const scenarioMeta = {
  ordering:    { title:'Ordering Food',              badge:'Daily' },
  appointment: { title:'Making an Appointment',      badge:'Daily' },
  telephone:   { title:'Telephone Talk',             badge:'Daily' },
  travel:      { title:'Travel',                     badge:'Daily' },
  smalltalks:  { title:'Small Talks',                badge:'Daily' },
  interview:   { title:'Interview',                  badge:'Workplace' },
  negotiating: { title:'Negotiating',                badge:'Workplace' },
  networking:  { title:'Networking',                 badge:'Workplace' },
  presentation:{ title:'Presentation (Signposting)', badge:'Workplace' },
  prospects:   { title:'Talking to Prospects',       badge:'Workplace' },
};

// Timer + gating
function startTimer(){
  stopTimer();
  state.sessionStart = Date.now();
  el.markBtn.disabled = true;
  tickTimer();
  state.timerId = setInterval(tickTimer, 1000);
}
function stopTimer(){
  if (state.timerId){ clearInterval(state.timerId); state.timerId = null; }
}
function secondsSinceStart(){
  if (!state.sessionStart) return 0;
  return Math.floor((Date.now() - state.sessionStart) / 1000);
}
function tickTimer(){
  const elapsed = secondsSinceStart();
  const remain = Math.max(0, SESSION_SECONDS - elapsed);
  el.timer.textContent = `${pad(Math.floor(remain/60))}:${pad(remain%60)}`;
  const canComplete = elapsed >= GATE_SECONDS; // strictly time-gated
  el.markBtn.disabled = !canComplete;
}

// Open/close scenario
function openScenario(key){
  const meta = scenarioMeta[key];
  const id = VF_PROJECT[key];
  if (!meta || !id) return;

  state.lastScenario = key; persist();
  el.title.textContent = meta.title;
  el.badge.textContent = meta.badge;

  el.backdrop.style.display = 'flex';
  recreateVFFrame();
  loadVFInIframe(id);
  startTimer();

  updateStreakOnActivity(); persist(); render();
}
function closeModal(){
  el.backdrop.style.display = 'none';
  stopTimer();
}

// Toast + confetti
function showToast(msg){
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  setTimeout(()=> el.toast.classList.remove('show'), 1600);
}
function burstConfetti(){
  const c = el.confetti;
  c.innerHTML = '';
  const N = 80;
  for (let i=0;i<N;i++){
    const p = document.createElement('i');
    const left = Math.random()*100;
    const dur = 0.9 + Math.random()*0.8;
    const delay = Math.random()*0.2;
    const rotate = Math.random()*360;
    p.style.left = left+'vw';
    p.style.top = '-20px';
    p.style.transform = `rotate(${rotate}deg)`;
    p.style.animation = `fall ${dur}s cubic-bezier(.2,.7,.2,1) ${delay}s forwards`;
    if (Math.random()<.33) p.style.background = 'linear-gradient(180deg,#FFD66E,#FF8BA7)';
    else if (Math.random()<.66) p.style.background = 'linear-gradient(180deg,#8EF0D0,#6E9CFF)';
    c.appendChild(p);
  }
  setTimeout(()=>{ c.innerHTML=''; }, 1800);
}

// Points awarding (with streak bonus + challenges)
function markCompleted(){
  if (el.markBtn.disabled) return;

  const base = POINTS_PER_COMPLETION;
  const mult = Math.min(2, 1 + 0.1 * (state.streak - 1)); // cap x2
  const streakPct = Math.round((mult - 1) * 100);
  let gained = Math.round(base * mult);

  if (!dailyAwardedToday()){
    gained += DAILY_BONUS;
    setDailyAwardedToday();
  }

  const ws = getWeekSet();
  ws.set.add(state.lastScenario);
  setWeekSet(ws);
  if (!weeklyAwarded() && ws.set.size >= WEEK_TARGET){
    gained += WEEKLY_BONUS;
    setWeeklyAwarded();
  }

  state.points += gained;
  state.completedCount += 1;
  persist(); render();

  burstConfetti();
  showToast(`Session saved! +${gained} pts${streakPct>0?` (streak bonus +${streakPct}%)`:''}`);
  setTimeout(closeModal, 1100);
}

// Reset + name save
function resetProgress(){
  if (!confirm('Reset local progress (points, streak, completed, challenges)?')) return;
  state.points = 0; state.completedCount = 0; state.streak = 0; state.lastActiveDate = '';
  localStorage.removeItem('ll_dailyBonusDate');
  const id = weekStartStr();
  localStorage.removeItem('ll_weekSet_'+id);
  localStorage.removeItem('ll_weekAwarded_'+id);
  persist(); render();
  showToast('Progress reset');
}
function saveName(){
  state.name = (el.nameInput.value || '').trim(); persist();
  showToast('Saved ✓');
}

// Events
document.querySelectorAll('.scenario').forEach(card => {
  card.addEventListener('click', ()=> openScenario(card.dataset.scenario));
});
el.closeBtn.addEventListener('click', closeModal);
el.markBtn.addEventListener('click', markCompleted);
el.resetBtn.addEventListener('click', resetProgress);
el.saveNameBtn.addEventListener('click', saveName);
el.resumeBtn.addEventListener('click', ()=> state.lastScenario && openScenario(state.lastScenario));

// Init
document.getElementById('year').textContent = new Date().getFullYear();
render();
