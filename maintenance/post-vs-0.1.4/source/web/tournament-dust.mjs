export function mountDust(canvas) {
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const particles = Array.from({ length: 160 }, () => ({
    x: Math.random(), y: Math.random(), size: 0.25 + Math.random() * 1.4,
    phase: Math.random(), drift: 0.4 + Math.random() * 0.8,
    opacity: 0.15 + Math.random() * 0.65,
  }));
  let settings = { speed: 35, intensity: 0 };
  let width = 0;
  let height = 0;
  let motion = 0;
  let lastTime;
  let frame;
  const wrap = value => value - Math.floor(value);
  function render(now) {
    frame = undefined;
    const elapsed = lastTime === undefined ? 0 : Math.min(50, now - lastTime) / 1000;
    lastTime = now;
    const animated = !reduced.matches && settings.speed > 0;
    if (animated) motion += elapsed * (0.12 + (settings.speed / 100) ** 2 * 2.15);
    context.clearRect(0, 0, width, height);
    context.fillStyle = '#fff';
    const count = Math.round(particles.length * settings.intensity / 100);
    const scale = Math.max(0.5, Math.min(2, Math.min(width, height) / 850));
    for (let index = 0; index < count; index++) {
      const particle = particles[index];
      const time = motion * particle.drift;
      const pulse = 0.5 - 0.5 * Math.cos((time + particle.phase) * 2 * Math.PI);
      context.globalAlpha = particle.opacity * (0.12 + 0.22 * settings.intensity / 100) * (0.25 + pulse * 0.75);
      context.beginPath();
      context.arc(wrap(particle.x + time * 0.012) * width, wrap(particle.y - time * 0.023) * height, particle.size * scale, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    if (animated && count && !document.hidden) schedule();
    else lastTime = undefined;
  }
  function schedule() {
    if (frame === undefined) frame = requestAnimationFrame(render);
  }
  new ResizeObserver(() => {
    width = canvas.width = Math.max(1, Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2)));
    height = canvas.height = Math.max(1, Math.round(canvas.clientHeight * Math.min(devicePixelRatio || 1, 2)));
    schedule();
  }).observe(canvas);
  reduced.addEventListener('change', schedule);
  document.addEventListener('visibilitychange', schedule);
  return value => { settings = value; schedule(); };
}
