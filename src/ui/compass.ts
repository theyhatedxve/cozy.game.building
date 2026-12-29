export function createCompass(onResetNorth: () => void) {
  const host = document.querySelector<HTMLElement>('#editor')!;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'compass';
  btn.title = 'Compass (click to reset view facing North)';
  btn.setAttribute('aria-label', 'Room compass: click to reset view');
  btn.innerHTML = `
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="none" stroke="rgba(255,246,229,0.22)" stroke-width="1.2"/>
      <g class="compass-dial">
        <polygon points="24,11 27,24 21,24" fill="#f2be88"/>
        <polygon points="24,37 27,24 21,24" fill="rgba(255,246,229,0.38)"/>
        <text x="24" y="9" text-anchor="middle" fill="#ffe2b3" font-size="7" font-weight="800">N</text>
        <text x="41" y="26.5" text-anchor="middle" fill="rgba(255,246,229,0.72)" font-size="6.2" font-weight="700">E</text>
        <text x="24" y="44.5" text-anchor="middle" fill="rgba(255,246,229,0.72)" font-size="6.2" font-weight="700">S</text>
        <text x="7" y="26.5" text-anchor="middle" fill="rgba(255,246,229,0.72)" font-size="6.2" font-weight="700">W</text>
      </g>
      <circle cx="24" cy="24" r="2.2" fill="#fff6e5"/>
    </svg>
  `;
  btn.onclick = onResetNorth;
  host.append(btn);

  const dial = btn.querySelector<SVGGElement>('.compass-dial')!;

  return {
    update(azimuthRad: number) {
      const deg = (azimuthRad * 180) / Math.PI;
      dial.setAttribute('transform', `rotate(${deg.toFixed(1)} 24 24)`);
    },
  };
}
