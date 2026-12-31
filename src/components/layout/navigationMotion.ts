interface Position {
  slot: number;
  depth: number;
  hop: number;
  scale: number;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
function ease(value: number) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

// The two small shoulder arcs meet the circle tangentially. Limit their radius
// near the first and last destinations so they never cross the outer corners.
function outline(width: number, height: number, center: number, radius: number, depth: number) {
  const edge = 0.65;
  const right = width - edge;
  const bottom = height - edge;
  const cut = Math.max(0.01, (radius + 5.2) * depth);
  const room = Math.min(center - edge, right - center) - 3;
  const shoulder = Math.max(0.05, Math.min(10 * depth, (room * room - cut * cut) / (2 * cut)));
  const reach = Math.sqrt(cut * cut + 2 * cut * shoulder);
  const dx = reach * cut / (cut + shoulder);
  const y = edge + shoulder * cut / (cut + shoulder);
  const leftCorner = Math.min(19, Math.max(0.1, center - reach - edge));
  const rightCorner = Math.min(19, Math.max(0.1, right - center - reach));

  return [
    'M', edge, edge + leftCorner, 'A', leftCorner, leftCorner, 0, 0, 1, edge + leftCorner, edge,
    ...(depth < 0.003 ? [] : [
      'H', center - reach, 'A', shoulder, shoulder, 0, 0, 1, center - dx, y,
      'A', cut, cut, 0, 0, 0, center + dx, y,
      'A', shoulder, shoulder, 0, 0, 1, center + reach, edge,
    ]),
    'H', right - rightCorner, 'A', rightCorner, rightCorner, 0, 0, 1, right, edge + rightCorner,
    'V', bottom - 22, 'A', 22, 22, 0, 0, 1, right - 22, bottom,
    'H', 22 + edge, 'A', 22, 22, 0, 0, 1, edge, bottom - 22, 'Z',
  ].join(' ');
}

export function animateNavigation(nav: HTMLElement, current: Position, target: number) {
  const orb = nav.querySelector<HTMLElement>('.nav-orb')!;
  const path = nav.querySelector<SVGPathElement>('.nav-surface path')!;
  const circle = nav.querySelector<SVGCircleElement>('.nav-surface circle')!;
  const icons = Array.from(nav.querySelectorAll<HTMLElement>('.nav-base'));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const start = { ...current };
  const slot = target < 0 ? start.slot : target;
  const depth = target < 0 ? 0 : 1;
  if (start.depth < 0.01) start.slot = slot;
  const distance = Math.abs(slot - start.slot);
  const duration = target < 0 ? 235 : Math.min(432, 307 + distance * 34);
  const began = performance.now();
  let width = 0, height = 0, step = 0, radius = 0, frame = 0;

  function measure() {
    ({ width, height } = nav.getBoundingClientRect());
    step = (width - parseFloat(getComputedStyle(nav).paddingLeft) * 2) / icons.length;
    radius = Math.round(Math.min(27, step * 0.398));
    orb.style.width = orb.style.height = radius * 2 + 'px';
    draw();
  }

  function draw() {
    if (radius < 2) return;
    const { slot, depth, hop, scale } = current;
    const center = width / 2 + (slot - (icons.length - 1) / 2) * step;
    circle.setAttribute('cx', String(center));
    circle.setAttribute('r', String((radius + 6) * depth));
    path.setAttribute('d', outline(width, height, center, radius, depth));
    const top = 1 - radius + (1 - depth) * 20 - hop;
    orb.style.transform = 'translate3d(' + (center - radius) + 'px,' + top + 'px,0) scale(' + depth * scale + ')';
    orb.style.opacity = String(clamp(depth * 1.5));
    icons.forEach((icon, index) => {
      const gap = Math.abs(index - slot) * step;
      const covered = depth * ease((radius + 26 - gap) / (radius - 1));
      icon.style.opacity = String(1 - covered);
      icon.style.transform = 'translateY(' + (-9 * covered) + 'px) scale(' + (1 - 0.12 * covered) + ')';
    });
  }

  function animate(now: number) {
    const elapsed = reduced.matches ? duration + 150 : now - began;
    const t = clamp(elapsed / duration);
    const move = ease(t * 1.17);
    const arc = Math.sin(Math.PI * t);
    current.slot = start.slot + (slot - start.slot) * move;
    current.depth = start.depth + (depth - start.depth) * ease(t * 1.4);
    current.hop = start.hop * (1 - move) + depth * 4.5 * arc * arc;
    current.scale = 1 + (start.scale - 1) * (1 - move) - depth * 0.08 * Math.sin(2 * Math.PI * t) * arc;
    // Briefly lift the tapped destination, then reveal the Home shortcut.
    const name = depth * (1 - ease((elapsed - duration + 12) / 135));
    nav.style.setProperty('--name', String(name));
    orb.style.setProperty('--lift', String(name * ease((t - 0.14) / 0.44)));
    draw();
    if (t < 1 || name > 0) frame = requestAnimationFrame(animate);
  }

  measure();
  if (distance || depth !== start.depth || start.hop > 0.01) animate(began);
  const observer = new ResizeObserver(measure);
  observer.observe(nav);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  };
}
