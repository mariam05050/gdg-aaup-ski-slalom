// A bounded set of CSS animations, with no JavaScript animation loops.
export function mountParticles(host) {
  const layer = document.createElement('div');
  layer.className = 'particles';
  layer.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < 12; index += 1) {
    const particle = document.createElement('span');
    particle.className = index % 3 === 0 ? 'particle code-symbol' : 'particle';
    particle.textContent = index % 3 === 0 ? '<>' : '';
    particle.style.setProperty('--x', `${5 + (index * 31) % 90}%`);
    particle.style.setProperty('--y', `${8 + (index * 23) % 82}%`);
    particle.style.setProperty('--delay', `${-index * 1.7}s`);
    particle.style.setProperty('--drift-color', ['var(--color-blue)', 'var(--color-red)', 'var(--color-yellow)', 'var(--color-green)'][index % 4]);
    layer.append(particle);
  }
  host.prepend(layer);
  return () => layer.remove();
}
