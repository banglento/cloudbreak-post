// The instrument panel: six lit gauges on a 2D canvas — airspeed, attitude,
// altitude, heading, fuel and vertical speed — drawn the way a pilot reads
// them, with bezels, arcs, needles and digital windows. It sits under the
// windscreen in every view, so the instruments are always in frame.

const TAU = Math.PI * 2;

export function createInstruments(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  function bezel(cx, cy, r, label) {
    const rim = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.4, cx, cy, r);
    rim.addColorStop(0, '#3d4a51');
    rim.addColorStop(0.8, '#161e24');
    rim.addColorStop(1, '#05090c');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
    const face = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 0.88);
    face.addColorStop(0, '#18262e');
    face.addColorStop(1, '#0a141a');
    ctx.fillStyle = face;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.88, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#8fb7bd';
    ctx.font = '600 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r * 0.68);
  }

  function arcPoint(cx, cy, r, frac) {
    const a = -Math.PI * 0.75 + frac * Math.PI * 1.5;
    return [cx + Math.sin(a) * r, cy - Math.cos(a) * r, a];
  }

  function ticks(cx, cy, r, min, max, majorEvery, minorEvery, fmt) {
    ctx.strokeStyle = '#cfe3e6';
    ctx.fillStyle = '#cfe3e6';
    ctx.font = '600 8.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let v = min; v <= max + 0.001; v += minorEvery) {
      const frac = (v - min) / (max - min);
      const major = Math.abs(v / majorEvery - Math.round(v / majorEvery)) < 0.001;
      const [x1, y1] = arcPoint(cx, cy, r * 0.86, frac);
      const [x2, y2] = arcPoint(cx, cy, r * (major ? 0.72 : 0.79), frac);
      ctx.lineWidth = major ? 1.6 : 0.8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      if (major && fmt) {
        const [tx, ty] = arcPoint(cx, cy, r * 0.58, frac);
        ctx.fillText(fmt(v), tx, ty);
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  function needle(cx, cy, r, frac, color = '#ffb340') {
    const [, , a] = arcPoint(cx, cy, r, frac);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(255, 179, 64, 0.7)';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(cx - Math.sin(a) * r * 0.18, cy + Math.cos(a) * r * 0.18);
    ctx.lineTo(cx + Math.sin(a) * r * 0.8, cy - Math.cos(a) * r * 0.8);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#d8dee0';
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2, 0, TAU);
    ctx.fill();
  }

  function colorArc(cx, cy, r, min, max, from, to, color, width = 3.4) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    const a0 = -Math.PI * 0.75 + ((from - min) / (max - min)) * Math.PI * 1.5;
    const a1 = -Math.PI * 0.75 + ((to - min) / (max - min)) * Math.PI * 1.5;
    ctx.arc(cx, cy, r, a0 - Math.PI / 2, a1 - Math.PI / 2);
    ctx.stroke();
  }

  function digital(cx, cy, text) {
    ctx.fillStyle = '#05090c';
    ctx.fillRect(cx - 19, cy - 7, 38, 13);
    ctx.strokeStyle = '#33454d';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(cx - 19, cy - 7, 38, 13);
    ctx.fillStyle = '#7dffd4';
    ctx.font = '600 9.5px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(text, cx, cy + 3.5);
  }

  function drawAttitude(cx, cy, r, pitch, roll) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.86, 0, TAU);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-roll);
    const lift = pitch * r * 1.15;
    ctx.fillStyle = '#39739e';
    ctx.fillRect(-r, -r * 1.6 + lift, r * 2, r * 1.6);
    ctx.fillStyle = '#6e5233';
    ctx.fillRect(-r, lift, r * 2, r * 1.6);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-r, lift);
    ctx.lineTo(r, lift);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#ffb340';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.52, cy);
    ctx.lineTo(cx - r * 0.16, cy);
    ctx.lineTo(cx, cy + r * 0.13);
    ctx.lineTo(cx + r * 0.16, cy);
    ctx.lineTo(cx + r * 0.52, cy);
    ctx.stroke();
    ctx.fillStyle = '#ffb340';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2, 0, TAU);
    ctx.fill();
  }

  function drawCompass(cx, cy, r, headingDeg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.86, 0, TAU);
    ctx.clip();
    ctx.fillStyle = '#0a141a';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = '#cfe3e6';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const letters = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
    for (let deg = 0; deg < 360; deg += 15) {
      const rel = ((deg - headingDeg + 540) % 360) - 180;
      if (Math.abs(rel) > 62) continue;
      const x = cx + (rel / 62) * r * 0.8;
      if (deg % 90 === 0) {
        ctx.fillStyle = deg === 0 ? '#ff8a75' : '#e8f2f4';
        ctx.fillText(letters[deg], x, cy - r * 0.3);
      } else {
        ctx.fillRect(x - 0.7, cy - r * 0.52, 1.4, deg % 45 === 0 ? 8 : 5);
      }
    }
    ctx.restore();
    ctx.fillStyle = '#ffb340';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.92);
    ctx.lineTo(cx - 5, cy - r * 0.68);
    ctx.lineTo(cx + 5, cy - r * 0.68);
    ctx.closePath();
    ctx.fill();
    digital(cx, cy + r * 0.42, `${String(Math.round(headingDeg) % 360).padStart(3, '0')}°`);
  }

  return {
    draw(s) {
      ctx.clearRect(0, 0, W, H);
      const cy = 76;
      const r = 45;
      // ASI — knots, with the working arcs of a bush plane.
      bezel(48, cy, r, 'AIRSPEED');
      colorArc(48, cy, r * 0.8, 0, 160, 55, 115, '#57c84f');
      colorArc(48, cy, r * 0.8, 0, 160, 115, 140, '#ffb340');
      colorArc(48, cy, r * 0.8, 0, 160, 148, 152, '#ff5347', 4);
      ticks(48, cy, r, 0, 160, 40, 20, (v) => String(v));
      needle(48, cy, r, clamp01(s.spdKt / 160));
      // Attitude.
      bezel(140, cy, r, 'ATTITUDE');
      drawAttitude(140, cy, r, s.pitchRad, s.rollRad);
      // Altitude — feet, with a digital window.
      bezel(232, cy, r, 'ALTIMETER');
      ticks(232, cy, r, 0, 5000, 1000, 500, (v) => String(v / 1000));
      needle(232, cy, r, clamp01(s.altFt / 5000));
      digital(232, cy + r * 0.4, `${Math.round(s.altFt)}`);
      // Heading.
      bezel(324, cy, r, 'HEADING');
      drawCompass(324, cy, r, s.hdgDeg);
      // Fuel.
      bezel(416, cy, r, 'FUEL');
      colorArc(416, cy, r * 0.8, 0, 100, 0, 14, '#ff5347');
      colorArc(416, cy, r * 0.8, 0, 100, 14, 32, '#ffb340');
      colorArc(416, cy, r * 0.8, 0, 100, 32, 100, '#57c84f');
      ticks(416, cy, r, 0, 100, 25, 12.5, (v) => (v === 0 ? 'E' : v === 100 ? 'F' : ''));
      needle(416, cy, r, clamp01(s.fuel01), s.fuel01 < 0.16 ? '#ff5347' : '#ffb340');
      // Vertical speed — hundred feet per minute, zero at the top.
      bezel(508, cy, r, 'VERT SPEED');
      ticks(508, cy, r, -20, 20, 10, 5, (v) => String(Math.abs(v)));
      needle(508, cy, r, clamp01((s.vsiFpm / 100 + 20) / 40));
      // Throttle quadrant bar.
      ctx.fillStyle = '#8fb7bd';
      ctx.font = '600 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('THR', 559, 26);
      ctx.fillStyle = '#0a141a';
      ctx.fillRect(552, 34, 14, 104);
      ctx.strokeStyle = '#33454d';
      ctx.strokeRect(552, 34, 14, 104);
      const th = s.thr01 * 100;
      ctx.fillStyle = s.thr01 > 0.92 ? '#ff8a5c' : '#ffb340';
      ctx.fillRect(554, 136 - th, 10, th);
    },
  };
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
