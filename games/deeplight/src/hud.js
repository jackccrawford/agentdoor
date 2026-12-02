// Thin wrapper over the DOM overlay so the game loop never touches elements directly.
export class HUD {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      score: document.getElementById('score'),
      depth: document.getElementById('depth'),
      lightfill: document.getElementById('lightfill'),
      start: document.getElementById('start'),
      gameover: document.getElementById('gameover'),
      finalstats: document.getElementById('finalstats'),
      retry: document.getElementById('retry'),
      loading: document.getElementById('loading'),
    };
  }

  // Swap the start screen's "SUBMERGING…" for the real title once assets are ready.
  ready(onStart) {
    this.el.start.innerHTML = `
      <div class="title">DEEPLIGHT</div>
      <div class="subtitle">a bioluminescent descent</div>
      <div class="prompt" id="dive">DIVE</div>
      <div class="hint">
        <b>MOVE</b> &nbsp;steer with the mouse &nbsp;·&nbsp; <b>BOOST</b> &nbsp;hold click / space<br/>
        eat the cyan light to stay alive &nbsp;·&nbsp; the warm glow in the dark is hunting you
      </div>
      <a class="course-link" href="https://deeplight-course.netlify.app" target="_blank" rel="noopener"><span class="cl-icon">✦</span> See how it's made</a>`;
    document.getElementById('dive').addEventListener('click', onStart);
    this.el.retry.addEventListener('click', onStart);
  }

  showGame() {
    this.el.hud.classList.add('live');
    this.el.start.classList.add('hidden');
    this.el.gameover.classList.add('hidden');
  }

  showGameOver(score, depth) {
    this.el.gameover.classList.remove('hidden');
    this.el.hud.classList.remove('live');
    this.el.finalstats.innerHTML =
      `you reached <span>${depth} m</span><br/>and gathered <span>${score}</span> light`;
  }

  update(score, depth, light01) {
    this.el.score.textContent = score.toLocaleString();
    this.el.depth.innerHTML = `${depth}<small style="font-size:14px">m</small>`;
    this.el.lightfill.style.width = `${Math.max(0, light01 * 100)}%`;
    // The meter shifts from cyan toward danger-red as the light runs low.
    if (light01 < 0.25) {
      this.el.lightfill.style.background =
        'linear-gradient(90deg, #6b1b1b, #ff5a3c 70%, #ffd0c0)';
    } else {
      this.el.lightfill.style.background =
        'linear-gradient(90deg, #1b6f8a, #6ff0ff 60%, #d8feff)';
    }
  }
}
