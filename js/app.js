/**
 * Main app controller — screens, navigation, workout flow.
 */
(() => {
  let currentDay = null;      // day object being worked out
  let setStates = [];         // per-exercise: [{weight, reps, done}]
  let currentExIdx = 0;
  let warmupDone = false;     // warm-up checklist state for current session

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => [...document.querySelectorAll(sel)];

  // ===== Navigation =====
  function showScreen(name) {
    $$('.screen').forEach((s) => s.classList.remove('active'));
    $(`#screen-${name}`).classList.add('active');
    $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.screen === name));
    const titles = { home: 'LiftTrack', workout: currentDay?.name || '', history: 'History', settings: 'Settings' };
    $('#screen-title').textContent = titles[name] || 'LiftTrack';
    if (name === 'history') renderHistory();
  }

  // ===== Weekly volume chart =====
  async function renderVolumeChart() {
    const workouts = await DB.getAllWorkouts();
    // Group sessions by ISO week (Mon-start), sum tonnage = weight × reps per set
    const weeks = new Map();
    for (const w of workouts) {
      const d = new Date(w.date);
      const monday = new Date(d); monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      const key = monday.toISOString().slice(0, 10);
      let tonnage = 0;
      for (const ex of (w.exercises || [])) {
        for (const s of ex.sets) tonnage += (s.weight || 0) * (s.reps || 0);
      }
      weeks.set(key, (weeks.get(key) || 0) + tonnage);
    }
    // Last 8 weeks, oldest → newest
    const now = new Date();
    const labels = [], values = [];
    for (let i = 7; i >= 0; i--) {
      const ws = new Date(now); ws.setDate(now.getDate() - ((now.getDay() + 6) % 7) - i * 7);
      const key = ws.toISOString().slice(0, 10);
      labels.push({ date: ws.toISOString(), value: weeks.get(key) || 0 });
      values.push(weeks.get(key) || 0);
    }
    Charts.drawLine($('#volume-chart'), labels, { color: '#34c759' });

    const note = $('#volume-note');
    const last = values[values.length - 1], prev = values[values.length - 2];
    if (last === 0 && prev === 0) {
      note.textContent = 'No volume logged yet — complete workouts to see weekly tonnage.';
    } else if (prev > 0) {
      const pct = Math.round(((last - prev) / prev) * 100);
      note.textContent = `This week: ${Math.round(last).toLocaleString()} kg total. ${pct >= 0 ? '▲' : '▼'} ${Math.abs(pct)}% vs last week.`;
    } else {
      note.textContent = `This week: ${Math.round(last).toLocaleString()} kg total (first week with data).`;
    }
  }

  // ===== Progression & deload recommendations =====
  async function renderProgressCards() {
    const plan = await Plan.load();
    const workouts = await DB.getAllWorkouts();
    const container = $('#progress-cards');
    const cards = [];

    for (const day of plan.days) {
      for (const ex of day.exercises) {
        if (!ex.loadKg || ex.loadKg[0] === ex.loadKg[1]) continue; // skip BW / fixed-load
        // Find sessions for this exercise, newest first
        const sessions = workouts
          .filter((w) => (w.exercises || []).some((e) => e.name === ex.name))
          .sort((a, b) => new Date(b.date) - new Date(a.date));
        if (sessions.length < 2) continue;

        // Check: all sets at top of rep range in last 2 sessions?
        const [loReps, hiReps] = ex.reps;
        const recent = sessions.slice(0, 2);
        const allTop = recent.every((w) => {
          const entry = w.exercises.find((e) => e.name === ex.name);
          return entry && entry.sets.length >= ex.sets &&
            entry.sets.every((s) => s.reps >= hiReps);
        });

        if (allTop) {
          cards.push({
            type: 'progress',
            icon: '📈',
            title: ex.name,
            body: `All sets hit ${hiReps} reps in your last 2 sessions. Consider the smallest load increase (target ${ex.loadKg[0]}–${ex.loadKg[1]} kg range).`
          });
        } else {
          // Check rep trend: improving within range?
          const latest = recent[0].exercises.find((e) => e.name === ex.name);
          const older = recent[1].exercises.find((e) => e.name === ex.name);
          if (latest && older) {
            const avgLatest = latest.sets.reduce((s, x) => s + x.reps, 0) / latest.sets.length;
            const avgOlder = older.sets.reduce((s, x) => s + x.reps, 0) / older.sets.length;
            if (avgLatest > avgOlder && avgLatest < hiReps) {
              cards.push({
                type: 'progress',
                icon: '💪',
                title: ex.name,
                body: `Rep trend improving (${avgOlder.toFixed(1)} → ${avgLatest.toFixed(1)} avg). Keep adding technically correct reps within the ${loReps}–${hiReps} range before increasing load.`
              });
            }
          }
        }

        // Deload check: 3+ consecutive sessions with declining max weight
        if (sessions.length >= 3) {
          const maxes = sessions.slice(0, 3).map((w) => {
            const entry = w.exercises.find((e) => e.name === ex.name);
            return entry ? Math.max(...entry.sets.map((s) => s.weight || 0)) : 0;
          });
          if (maxes[0] < maxes[1] && maxes[1] < maxes[2]) {
            cards.push({
              type: 'deload',
              icon: '🔻',
              title: ex.name,
              body: `Max weight declining over 3 sessions (${maxes[2]} → ${maxes[1]} → ${maxes[0]} kg). Consider a deload: reduce sets 30–40% and load as needed.`
            });
          }
        }
      }
    }

    if (!cards.length) {
      container.innerHTML = '<div class="card"><p style="color:var(--text-dim);font-size:0.88rem">No recommendations yet — log a few sessions and progression/deload tips will appear here.</p></div>';
      return;
    }

    // Deduplicate by title+type, keep first (most recent)
    const seen = new Set();
    container.innerHTML = cards.filter((c) => {
      const k = c.title + c.type;
      if (seen.has(k)) return false;
      seen.add(k); return true;
    }).map((c) => `
      <div class="card" style="border-left:3px solid ${c.type === 'deload' ? 'var(--danger)' : 'var(--success)'}">
        <strong>${c.icon} ${c.title}</strong>
        <p style="font-size:0.85rem;color:var(--text-dim);margin-top:4px;line-height:1.4">${c.body}</p>
      </div>`).join('');
  }

  // ===== Home =====
  async function renderHome() {
    const plan = await Plan.load();
    const todayId = Plan.todayDayId();
    const workouts = await DB.getAllWorkouts();
    const doneIds = new Set(workouts.map((w) => w.dayId));

    // Week summary: cardio minutes logged this week + sessions completed
    const now = new Date();
    const weekStart = new Date(now); weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const thisWeek = workouts.filter((w) => new Date(w.date) >= weekStart);
    const cardioMin = thisWeek.reduce((sum, w) => sum + (w.cardioMinutes || 0), 0);

    $('#week-summary').innerHTML = `
      <h3>This week</h3>
      <div class="big">${thisWeek.length}/5 sessions</div>
      <div class="sub">🏃 ${cardioMin} / 150 cardio min · Today: ${todayId ? plan.days.find(d => d.id === todayId).weekday : 'Rest day'}</div>`;

    $('#day-list').innerHTML = plan.days.map((d) => {
      const done = doneIds.has(d.id);
      const isToday = d.id === todayId;
      return `
        <div class="day-card ${done ? 'done' : ''}" data-day="${d.id}">
          <div class="day-info">
            <h3>${isToday ? '🔥 ' : ''}${d.name}</h3>
            <p>${d.exercises.length} exercises · ${d.cardio.minutes} min cardio</p>
          </div>
          <span class="chevron">›</span>
        </div>`;
    }).join('');

    $$('.day-card').forEach((card) => {
      card.addEventListener('click', () => startWorkout(card.dataset.day));
    });
  }

  // ===== Workout =====
  async function startWorkout(dayId) {
    currentDay = Plan.getDay(dayId);
    if (!currentDay) return;
    setStates = currentDay.exercises.map((ex) => ({
      weight: ex.loadKg ? ex.loadKg[0] : '',
      reps: ex.reps[0],
      done: false
    }));
    currentExIdx = 0;
    warmupDone = false;
    showScreen('workout');
    renderWorkout();
  }

  function renderWarmup() {
    const first = currentDay.exercises[0];
    $('#warmup-checks').innerHTML = `
      <div class="set-chip ${warmupDone ? 'done' : ''}" id="warmup-toggle" style="cursor:pointer;padding:10px 14px">
        ${warmupDone ? '✓ Warm-up complete' : 'Mark warm-up done'}
      </div>`;
    $('#warmup-toggle').addEventListener('click', () => {
      warmupDone = !warmupDone;
      renderWarmup();
      if (warmupDone) toast(`Warm-up done — start with ${first.name} 🔥`);
    });
  }

  function renderWorkout() {
    $('#workout-day-name').textContent = currentDay.name;
    renderWarmup();

    $('#exercise-list').innerHTML = currentDay.exercises.map((ex, i) => {
      const st = setStates[i];
      const chips = Array.from({ length: ex.sets }, (_, s) => `
        <div class="set-chip ${st.done && s < ex.sets ? 'done' : ''}">
          S${s + 1}
          ${ex.loadKg != null ? `<input type="number" inputmode="decimal" step="0.25" value="${st.weight}" data-ex="${i}" data-set="${s}" data-field="weight">` : ''}
          <input type="number" inputmode="numeric" value="${st.reps}" data-ex="${i}" data-set="${s}" data-field="reps">
          ${ex.unit ? `<span style="font-size:0.7rem;color:var(--text-dim)">${ex.unit}</span>` : ''}
        </div>`).join('');

      return `
        <div class="exercise-card" data-ex-card="${i}">
          <div class="ex-head">
            <h3>${ex.name}${ex.conditional ? ' ⚠️' : ''}</h3>
            <span class="target">${Plan.formatLoad(ex)} · ${Plan.formatTarget(ex)}</span>
          </div>
          <p class="cue">💡 ${ex.cue}</p>
          <div class="sets-row">${chips}</div>
          <button class="btn btn-primary" style="margin-top:10px;width:100%" data-done="${i}">
            ${st.done ? '✓ Done — tap to undo' : 'Mark set done'}
          </button>
        </div>`;
    }).join('');

    $('#cardio-card').innerHTML = `
      <h3>🏃 Cardio — ${currentDay.cardio.minutes} min</h3>
      <p>${currentDay.cardio.note}</p>`;

    // Wire inputs
    $$('#exercise-list input').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const { ex, set, field } = e.target.dataset;
        setStates[ex][field] = e.target.value;
      });
    });

    // Wire done buttons — auto-start rest timer
    $$('[data-done]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = +btn.dataset.done;
        const st = setStates[i];
        st.done = !st.done;
        renderWorkout();
        if (st.done) {
          const ex = currentDay.exercises[i];
          const nextEx = currentDay.exercises[i + 1];
          Timer.start(ex.restSec, {
            nextUp: nextEx ? `Next: ${nextEx.name}` : 'Last exercise done — finish cardio!',
            onEnd: () => toast('Rest over — go!')
          });
        }
      });
    });

    // Cardio card tap logs cardio minutes
    $('#cardio-card').addEventListener('click', async () => {
      await DB.saveWorkout({
        dayId: currentDay.id,
        date: new Date().toISOString(),
        cardioMinutes: currentDay.cardio.minutes,
        exercises: []
      });
      toast(`+${currentDay.cardio.minutes} min cardio logged 🏃`);
    });

    // Finish workout button
    $('#btn-finish-workout').onclick = finishWorkout;
  }

  // Finish workout via long-press on back? Simpler: "Finish" button appears when all done.
  function checkAllDone() {
    return setStates.length && setStates.every((s) => s.done);
  }

  async function finishWorkout() {
    const workout = {
      dayId: currentDay.id,
      date: new Date().toISOString(),
      cardioMinutes: 0,
      exercises: currentDay.exercises.map((ex, i) => ({
        name: ex.name,
        targetLoad: ex.loadKg,
        sets: setStates[i].done ? Array.from({ length: ex.sets }, () => ({
          weight: +setStates[i].weight || null,
          reps: +setStates[i].reps || 0
        })) : []
      })).filter((e) => e.sets.length)
    };
    await DB.saveWorkout(workout);
    toast('Workout saved 💪');
    showScreen('home');
    renderHome();
  }

  // ===== History =====
  async function renderHistory() {
    const plan = await Plan.load();
    const workouts = await DB.getAllWorkouts();
    const select = $('#history-exercise-select');

    // Unique exercise names across plan
    const names = [...new Set(plan.days.flatMap((d) => d.exercises.map((e) => e.name)))];
    const prev = select.value;
    select.innerHTML = names.map((n) => `<option value="${n}">${n}</option>`).join('');
    if (names.includes(prev)) select.value = prev;

    drawHistoryChart();
    renderVolumeChart();
    renderProgressCards();
  }

  async function drawHistoryChart() {
    const name = $('#history-exercise-select').value;
    const daysRange = +$('#history-range-select').value;
    const workouts = await DB.getAllWorkouts();
    const cutoff = Date.now() - daysRange * 86400000;

    // Collect max weight per session for this exercise
    const points = [];
    for (const w of workouts) {
      if (new Date(w.date).getTime() < cutoff) continue;
      for (const ex of (w.exercises || [])) {
        if (ex.name !== name) continue;
        const weights = ex.sets.map((s) => s.weight).filter((v) => v != null && v > 0);
        if (weights.length) points.push({ date: w.date, value: Math.max(...weights) });
      }
    }
    points.sort((a, b) => new Date(a.date) - new Date(b.date));

    Charts.drawLine($('#history-chart'), points);

    // Stats
    const stats = $('#history-stats');
    if (!points.length) {
      stats.innerHTML = '<div class="stat-box"><div class="value">—</div><div class="label">No data yet</div></div>';
      return;
    }
    const best = Math.max(...points.map((p) => p.value));
    const last = points[points.length - 1].value;
    const first = points[0].value;
    const delta = last - first;
    stats.innerHTML = `
      <div class="stat-box"><div class="value">${best}</div><div class="label">Best (kg)</div></div>
      <div class="stat-box"><div class="value">${last}</div><div class="label">Latest (kg)</div></div>
      <div class="stat-box"><div class="value" style="color:${delta >= 0 ? 'var(--success)' : 'var(--danger)'}">${delta >= 0 ? '+' : ''}${delta.toFixed(1)}</div><div class="label">Change (kg)</div></div>`;
  }

  // ===== Settings & theme =====
  async function initTheme() {
    const saved = await DB.getSetting('theme', 'system');
    applyTheme(saved);
    $('#theme-select').value = saved;
    $('#sound-toggle').checked = await DB.getSetting('sound', true);
    Timer.setSoundEnabled($('#sound-toggle').checked);
  }

  function applyTheme(pref) {
    let theme = pref;
    if (pref === 'system') {
      theme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    document.body.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#0f1115' : '#f4f5f7';
  }

  // ===== Toast =====
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 2500);
  }

  // ===== Init =====
  // Back button: just navigate home (finishing is explicit via the Finish button)
  function bindEvents() {
    $$('.nav-btn').forEach((b) => b.addEventListener('click', () => showScreen(b.dataset.screen)));
    $('#btn-settings').addEventListener('click', () => showScreen('settings'));
    $('#btn-back-home').addEventListener('click', () => { showScreen('home'); renderHome(); });

    // Rest timer controls
    $('#btn-rest-skip').addEventListener('click', () => Timer.stop());
    $('#btn-rest-add').addEventListener('click', () => Timer.addSeconds(30));

    // History controls
    $('#history-exercise-select').addEventListener('change', drawHistoryChart);
    $('#history-range-select').addEventListener('change', drawHistoryChart);

    // Settings
    $('#theme-select').addEventListener('change', async (e) => {
      await DB.setSetting('theme', e.target.value);
      applyTheme(e.target.value);
    });
    $('#sound-toggle').addEventListener('change', async (e) => {
      await DB.setSetting('sound', e.target.checked);
      Timer.setSoundEnabled(e.target.checked);
    });
    $('#btn-clear-data').addEventListener('click', async () => {
      if (confirm('Delete ALL workout history? This cannot be undone.')) {
        await DB.deleteAllWorkouts();
        toast('All data cleared');
        renderHome();
      }
    });

    window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
      if ($('#theme-select').value === 'system') applyTheme('system');
    });
  }

  async function init() {
    await Plan.load();
    await initTheme();
    bindEvents();
    $('#plan-revision').textContent = `Revision ${Plan.load ? '' : ''}`;
    renderHome();

    // Service worker registration
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
