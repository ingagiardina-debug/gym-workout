/**
 * Rest timer overlay controller.
 */
const Timer = (() => {
  let intervalId = null;
  let endTime = 0;
  let remaining = 0;
  let soundEnabled = true;
  let onEndCallback = null;

  const el = () => document.getElementById('rest-timer');
  const display = () => document.getElementById('rest-time-display');
  const nextUp = () => document.getElementById('rest-next-up');

  function fmt(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function tick() {
    remaining = Math.max(0, Math.round((endTime - Date.now()) / 1000));
    display().textContent = fmt(remaining);
    if (remaining <= 0) {
      stop();
      beep();
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
      if (onEndCallback) onEndCallback();
    }
  }

  function beep() {
    if (!soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch { /* audio not available */ }
  }

  function start(seconds, opts = {}) {
    stop();
    remaining = seconds;
    endTime = Date.now() + seconds * 1000;
    onEndCallback = opts.onEnd || null;
    nextUp().textContent = opts.nextUp || '';
    display().textContent = fmt(remaining);
    el().classList.remove('hidden');
    intervalId = setInterval(tick, 250);
  }

  function stop() {
    if (intervalId) { clearInterval(intervalId); intervalId = null; }
    el().classList.add('hidden');
  }

  function addSeconds(sec) {
    endTime += sec * 1000;
    remaining += sec;
    display().textContent = fmt(remaining);
  }

  function setSoundEnabled(v) { soundEnabled = v; }

  return { start, stop, addSeconds, setSoundEnabled };
})();
