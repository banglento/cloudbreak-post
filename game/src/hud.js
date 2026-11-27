// The HUD: everything the DOM says — the big ALT/SPD/HDG readouts, the
// mission objective with its pointer arrow, the score box, the warnings and
// toasts, and the title and debrief overlays. Writes are cached so a frame
// only touches the DOM when a value actually changed.

export function createHud() {
  const el = (id) => document.getElementById(id);
  const nodes = {
    alt: el('ro-alt'), spd: el('ro-spd'), hdg: el('ro-hdg'),
    mission: el('ob-mission'), task: el('ob-task'), arrow: el('ob-arrow'), dist: el('ob-dist'),
    score: el('sc-score'), mail: el('sc-mail'), time: el('sc-time'), best: el('sc-best'),
    stall: el('warn-stall'), fuel: el('warn-fuel'), terrain: el('warn-terrain'),
    toast: el('toast'), title: el('title'), titleBest: el('title-best'),
    debrief: el('debrief'), dbTitle: el('db-title'), dbVerdict: el('db-verdict'),
    dbRings: el('db-rings'), dbDrops: el('db-drops'), dbRescue: el('db-rescue'),
    dbLanding: el('db-landing'), dbBonus: el('db-bonus'), dbTotal: el('db-total'),
    controls: el('controls'),
  };
  const cache = new Map();
  function set(key, node, value) {
    if (cache.get(key) !== value) {
      cache.set(key, value);
      node.textContent = value;
    }
  }
  function show(key, node, on) {
    const value = on ? 'block' : 'none';
    if (cache.get(key) !== value) {
      cache.set(key, value);
      node.style.display = value;
    }
  }
  let toastTimer = 0;

  return {
    setReadouts(altFt, spdKt, hdgDeg) {
      set('alt', nodes.alt, String(Math.max(0, Math.round(altFt))));
      set('spd', nodes.spd, String(Math.max(0, Math.round(spdKt))));
      set('hdg', nodes.hdg, `${String(Math.round(hdgDeg) % 360).padStart(3, '0')}°`);
    },
    setObjective(mission, task) {
      set('mission', nodes.mission, mission);
      set('task', nodes.task, task);
    },
    setPointer(relativeRad, distM) {
      if (relativeRad === null || distM === null) {
        show('pointer', nodes.arrow.parentElement, false);
        return;
      }
      show('pointer', nodes.arrow.parentElement, true);
      const deg = (relativeRad * 180) / Math.PI;
      const transform = `rotate(${deg.toFixed(0)}deg)`;
      if (cache.get('arrowT') !== transform) {
        cache.set('arrowT', transform);
        nodes.arrow.style.transform = transform;
      }
      set('dist', nodes.dist, distM >= 1000 ? `${(distM / 1000).toFixed(1)} km` : `${Math.round(distM)} m`);
    },
    setScore(score, mailText, timeText, best) {
      set('score', nodes.score, String(Math.round(score)));
      set('mail', nodes.mail, mailText);
      set('time', nodes.time, timeText);
      set('best', nodes.best, String(Math.round(best)));
    },
    setWarning(name, on) {
      show(`warn-${name}`, nodes[name], on);
    },
    toast(html, ms = 2600) {
      nodes.toast.innerHTML = html;
      nodes.toast.style.opacity = '1';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        nodes.toast.style.opacity = '0';
      }, ms);
    },
    showTitle(best) {
      nodes.title.classList.remove('hidden');
      nodes.titleBest.textContent = best > 0 ? `BEST DELIVERY — ${Math.round(best)} PTS` : '';
    },
    hideTitle() {
      nodes.title.classList.add('hidden');
    },
    showDebrief({ title, verdict, rings, drops, rescue, landing, bonus, total }) {
      nodes.dbTitle.textContent = title;
      nodes.dbVerdict.textContent = verdict;
      nodes.dbRings.textContent = String(Math.round(rings));
      nodes.dbDrops.textContent = String(Math.round(drops));
      nodes.dbRescue.textContent = String(Math.round(rescue));
      nodes.dbLanding.textContent = String(Math.round(landing));
      nodes.dbBonus.textContent = String(Math.round(bonus));
      nodes.dbTotal.textContent = String(Math.round(total));
      nodes.debrief.classList.remove('hidden');
    },
    hideDebrief() {
      nodes.debrief.classList.add('hidden');
    },
    setControlsVisible(on) {
      nodes.controls.style.opacity = on ? '1' : '0.35';
    },
  };
}

/** Seconds → "m:ss" for the score box clock. */
export function formatClock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
