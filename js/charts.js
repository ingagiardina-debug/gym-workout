/**
 * Lightweight canvas chart for exercise history (weight/reps over time).
 */
const Charts = (() => {

  /**
   * Draw a line chart of sets over time.
   * @param {HTMLCanvasElement} canvas
   * @param {Array<{date: string, value: number}>} points sorted by date
   * @param {object} opts { label, color }
   */
  function drawLine(canvas, points, opts = {}) {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const W = rect.width, H = rect.height;
    const pad = { top: 20, right: 16, bottom: 30, left: 44 };
    ctx.clearRect(0, 0, W, H);

    const styles = getComputedStyle(document.body);
    const gridColor = styles.getPropertyValue('--border').trim() || '#2c313a';
    const textColor = styles.getPropertyValue('--text-dim').trim() || '#9aa0a6';
    const lineColor = opts.color || '#4f8cff';

    if (!points.length) {
      ctx.fillStyle = textColor;
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No data yet — log a workout!', W / 2, H / 2);
      return;
    }

    const values = points.map((p) => p.value);
    let min = Math.min(...values), max = Math.max(...values);
    if (min === max) { min -= 1; max += 1; }
    const range = max - min;
    min -= range * 0.1; max += range * 0.1;

    const xOf = (i) => pad.left + (i / Math.max(1, points.length - 1)) * (W - pad.left - pad.right);
    const yOf = (v) => H - pad.bottom - ((v - min) / (max - min)) * (H - pad.top - pad.bottom);

    // Grid lines + Y labels
    ctx.strokeStyle = gridColor;
    ctx.fillStyle = textColor;
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const v = min + (i / steps) * (max - min);
      const y = yOf(v);
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(W - pad.right, y);
      ctx.stroke();
      ctx.fillText(v.toFixed(1), pad.left - 6, y + 4);
    }

    // X labels (first, middle, last)
    ctx.textAlign = 'center';
    const idxs = [0, Math.floor(points.length / 2), points.length - 1];
    for (const i of [...new Set(idxs)]) {
      const d = new Date(points[i].date);
      ctx.fillText(`${d.getMonth() + 1}/${d.getDate()}`, xOf(i), H - 10);
    }

    // Line
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach((p, i) => {
      const x = xOf(i), y = yOf(p.value);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Dots
    ctx.fillStyle = lineColor;
    points.forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(xOf(i), yOf(p.value), 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return { drawLine };
})();
