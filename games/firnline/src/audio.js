export function createAudio() {
  let ctx,
    gain,
    filter,
    enabled = false;
  function init() {
    if (ctx) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    ctx = new Audio();
    const data = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate),
      a = data.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < a.length; i++) {
      previous = (previous + (Math.random() * 2 - 1) * 0.025) / 1.02;
      a[i] = previous * 3;
    }
    const source = ctx.createBufferSource();
    source.buffer = data;
    source.loop = true;
    filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 800;
    gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }
  return {
    toggle() {
      init();
      enabled = !enabled;
      if (enabled) ctx?.resume();
      return enabled;
    },
    update(run, playing) {
      if (!ctx) return;
      gain.gain.setTargetAtTime(
        enabled && playing
          ? 0.018 + run.speed * 0.002 + Math.abs(run.edge) * 0.016
          : 0,
        ctx.currentTime,
        0.12,
      );
      filter.frequency.setTargetAtTime(
        450 + run.speed * 55 + Math.abs(run.edge) * 650,
        ctx.currentTime,
        0.16,
      );
    },
  };
}
