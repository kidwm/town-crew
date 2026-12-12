interface Point { x: number; y: number }
export interface DragHint {
  /** Point from outside a small target without moving the actual path or grip. */
  handSide?: 'left' | 'right' | 'below';
  from: Point; to: Point; via?: Point[]; crane?: { center: Point; radius: number }; direction: 'up' | 'left' | 'right'; label: string;
}
/** Includes press, travel, endpoint dwell and fade; callers may switch only after a whole demonstration. */
export const dragHintCycleLength = (hint: Pick<DragHint, 'via'>) => (hint.via?.length ? 2.5 : 1.25) + 1.15;

/** One gesture demonstration for lifting a bed or driving any vehicle. */
export function createDragHint(host: HTMLElement) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('drag-hint');
  svg.setAttribute('role', 'img');
  svg.style.display = 'none';
  svg.innerHTML = `<path class="drag-hint-line"/><path class="drag-hint-arrow"/><circle class="drag-hint-origin" r="9"/><g class="drag-hint-hand"><circle class="drag-hint-touch" r="16"/><path d="M-5 22V5C-5-2 5-2 5 5v14-5c0-6 9-6 9 0v6-3c0-6 9-6 9 0v5-2c0-6 9-6 9 0v14c0 11-6 17-16 17H9c-6 0-10-3-13-8l-11-16c-4-6 3-11 7-6l6 7"/></g>`;
  const line = svg.querySelector('.drag-hint-line')!, arrow = svg.querySelector('.drag-hint-arrow')!;
  const origin = svg.querySelector('.drag-hint-origin')!, hand = svg.querySelector('.drag-hint-hand')!;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let started = 0, previousKey = '';
  // Finish potentially failing setup before publishing the owned element.
  host.append(svg);
  return {
    update(hint: DragHint | undefined, time: number) {
      svg.style.display = hint ? '' : 'none';
      if (!hint) { previousKey = ''; return; }
      const { from, to, direction, label } = hint;
      const path = [from, ...(hint.via ?? []), to];
      const key = `${hint.handSide}:${hint.crane?.radius}:${direction}:${path.map(p => `${p.x},${p.y}`).join(':')}`;
      const center = hint.crane?.center ?? from;
      if (key !== previousKey) {
        started = time; previousKey = key;
        svg.dataset.direction = direction;
        svg.dataset.handSide = hint.handSide ?? '';
        svg.dataset.crane = String(!!hint.crane);
        line.setAttribute('d', path.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' '));
        origin.setAttribute('cx', String(center.x)); origin.setAttribute('cy', String(center.y));
        origin.setAttribute('r', String(hint.crane?.radius ?? 9));
        if (hint.crane) {
          // Leave the grip clear while retaining the full demonstration path.
          const gap = hint.crane.radius + 3;
          const length = Math.hypot(to.x - from.x, to.y - from.y);
          line.setAttribute('style', `stroke-dasharray: 0 ${gap} ${'5 11 '.repeat(Math.ceil(length / 16))}`);
          origin.setAttribute('pathLength', '100');
        } else {
          line.removeAttribute('style');
          origin.removeAttribute('pathLength');
        }
      }
      svg.setAttribute('aria-label', label);
      const last = path[path.length - 2];
      const angle = Math.atan2(to.y - last.y, to.x - last.x);
      // A stationary hand demonstrates pressing to spray; it has no arrow.
      const short = hint.crane ? Math.hypot(to.x - center.x, to.y - center.y) < hint.crane.radius + 12 : Math.hypot(to.x - from.x, to.y - from.y) < 1;
      line.setAttribute('visibility', hint.crane && short ? 'hidden' : 'visible');
      arrow.setAttribute('visibility', short ? 'hidden' : 'visible');
      arrow.setAttribute('d', `M-12 -9L0 0L-12 9`);
      arrow.setAttribute('transform', `translate(${to.x} ${to.y}) rotate(${angle * 180 / Math.PI})`);
      const duration = hint.via?.length ? 2.5 : 1.25, cycleLength = dragHintCycleLength(hint);
      const cycle = (time - started) % cycleLength;
      const progress = reducedMotion.matches ? 0 : Math.max(0, Math.min(1, (cycle - 0.35) / duration));
      const eased = progress * progress * (3 - 2 * progress);
      const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
      let remaining = lengths.reduce((a, b) => a + b, 0) * eased, position = to;
      for (let i = 0; i < lengths.length; i++) {
        if (remaining <= lengths[i]) { const t = lengths[i] ? remaining / lengths[i] : 0; position = { x: path[i].x + (path[i + 1].x - path[i].x) * t, y: path[i].y + (path[i + 1].y - path[i].y) * t }; break; }
        remaining -= lengths[i];
      }
      if (hint.crane) {
        // Move the hand beside the gesture, pointing inward, even on a horizontal drag.
        const normal = angle + (Math.cos(angle) < 0 ? -1 : 1) * Math.PI / 2;
        const offset = hint.crane.radius + 5;
        const x = position.x + Math.cos(normal) * offset, y = position.y + Math.sin(normal) * offset;
        hand.setAttribute('transform', `translate(${x} ${y}) rotate(${normal * 180 / Math.PI - 90})`);
      } else if (hint.handSide === 'below') {
        hand.setAttribute('transform', `translate(${position.x} ${position.y + 13})`);
      } else if (hint.handSide) {
        const side = hint.handSide === 'left' ? -1 : 1;
        hand.setAttribute('transform', `translate(${position.x + 12 * side} ${position.y}) rotate(${-90 * side})`);
      } else hand.setAttribute('transform', `translate(${position.x} ${position.y})`);
      const fade = hint.crane ? (0.9 - progress) / 0.2 : (cycleLength - 0.25 - cycle) / 0.25;
      hand.setAttribute('opacity', String(reducedMotion.matches ? 1 : Math.max(0, Math.min(1, fade))));
    },
    dispose() { svg.remove(); },
  };
}
