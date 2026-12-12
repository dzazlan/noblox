// Small inline SVG icons for the HUD.
export function icon(name, color = '#fff') {
  switch (name) {
    case 'cheese': return `<svg viewBox="0 0 40 32" class="ic"><path d="M2 26 L36 26 L36 14 L6 6 Z" fill="#ffc928" stroke="#a86a10" stroke-width="2"/><path d="M6 6 L36 14" stroke="#ffe27a" stroke-width="2"/><circle cx="14" cy="18" r="3" fill="#d08a20"/><circle cx="26" cy="21" r="2.5" fill="#d08a20"/><circle cx="29" cy="16" r="1.8" fill="#d08a20"/></svg>`;
    case 'key': return `<svg viewBox="0 0 40 24" class="ic"><circle cx="9" cy="12" r="6.5" fill="none" stroke="${color}" stroke-width="4"/><rect x="15" y="10" width="22" height="4.5" rx="1" fill="${color}"/><rect x="29" y="13" width="3.5" height="7" fill="${color}"/><rect x="23" y="13" width="3" height="5" fill="${color}"/></svg>`;
    case 'plank': return `<svg viewBox="0 0 40 24" class="ic"><rect x="3" y="7" width="34" height="10" rx="1.5" fill="#f08a24" stroke="#8a4a10" stroke-width="2"/><line x1="8" y1="12" x2="30" y2="11" stroke="#b85e14" stroke-width="1.5"/></svg>`;
    case 'axe': return `<svg viewBox="0 0 40 32" class="ic"><rect x="17" y="4" width="4" height="26" rx="1" fill="#a0632a"/><path d="M21 5 L34 3 Q38 10 34 17 L21 15 Z" fill="#cfd6dd" stroke="#6b7480" stroke-width="1.5"/></svg>`;
    case 'soda': return `<svg viewBox="0 0 24 32" class="ic"><rect x="4" y="3" width="16" height="27" rx="3" fill="#7b2bd6"/><rect x="4" y="12" width="16" height="8" fill="#ffd23f"/><rect x="6" y="1" width="12" height="3" rx="1" fill="#ccc"/></svg>`;
    case 'pause': return `<svg viewBox="0 0 24 24" class="ic"><rect x="5" y="4" width="5" height="16" rx="1.5" fill="#fff"/><rect x="14" y="4" width="5" height="16" rx="1.5" fill="#fff"/></svg>`;
    case 'jump': return `<svg viewBox="0 0 48 48" class="ic"><path d="M24 8 L38 24 L29 24 L29 40 L19 40 L19 24 L10 24 Z" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>`;
    case 'run': return `<svg viewBox="0 0 48 48" class="ic"><circle cx="30" cy="9" r="4.5" fill="#fff"/><path d="M14 22 L22 15 L31 18 L27 28 L35 34 M27 28 L20 34 L12 36 M31 18 L38 22" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'hand': return `<svg viewBox="0 0 48 48" class="ic"><path d="M18 26 V10 a3 3 0 0 1 6 0 V22 V7 a3 3 0 0 1 6 0 V22 V10 a3 3 0 0 1 6 0 V30 Q36 42 26 42 Q18 42 14 34 L9 26 a3 3 0 0 1 5 -3 Z" fill="#fff"/></svg>`;
    default: return '';
  }
}
