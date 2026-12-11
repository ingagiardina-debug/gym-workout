/**
 * Plan loader — fetches data/plan.json and exposes helpers.
 */
const Plan = (() => {
  let data = null;

  async function load() {
    if (data) return data;
    const res = await fetch('data/plan.json');
    data = await res.json();
    return data;
  }

  function getDay(dayId) {
    return data?.days.find((d) => d.id === dayId) || null;
  }

  /** Format a load range for display, e.g. "130–140 kg" or "BW". */
  function formatLoad(ex) {
    if (ex.loadKg == null) return 'BW';
    const [lo, hi] = ex.loadKg;
    if (lo === hi) return `${lo} kg`;
    return `${lo}–${hi} kg`;
  }

  /** Format the set×rep target, e.g. "3 × 10–12" or "2 × 30 sec/leg". */
  function formatTarget(ex) {
    const [lo, hi] = ex.reps;
    const reps = lo === hi ? `${lo}` : `${lo}–${hi}`;
    const unit = ex.unit ? ` ${ex.unit.replace('/side', '/side')}` : '';
    return `${ex.sets} × ${reps}${unit}${ex.perSide ? '/side' : ''}`;
  }

  /** Today's planned day id based on weekday, or null if rest day. */
  function todayDayId(date = new Date()) {
    const map = { 1: 'day1', 2: 'day2', 4: 'day3', 5: 'day4', 0: 'day5' };
    return map[date.getDay()] || null;
  }

  return { load, getDay, formatLoad, formatTarget, todayDayId };
})();
