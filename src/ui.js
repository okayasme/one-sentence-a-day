export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const paths = {
  home: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>',
  shelf: '<path d="M5 4h4v16H5zM9 7h4v13H9zM13.5 7.6l3.7-1 3.3 12.6-3.7 1z"/>',
  review: '<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 4v4h-4"/>',
  heart: '<path d="M12 19.5S4.5 15 4.5 9.6A4 4 0 0 1 12 7.7a4 4 0 0 1 7.5 1.9C19.5 15 12 19.5 12 19.5z"/>',
  stats: '<path d="M4 20h16M7 16v-4M12 16V6M17 16v-7"/>',
  gear: '<path d="M5 8h8M17 8h2M5 16h2M11 16h8"/><circle cx="15" cy="8" r="2"/><circle cx="9" cy="16" r="2"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  back: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  play: '<path d="M8.5 6v12l9.5-6z"/>',
  pause: '<path d="M9 6.5v11M15 6.5v11"/>',
  replay: '<path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4M4.5 4v4h4"/>',
  dots: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="2.6"/>',
  daily: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5v2.5M12.5 3.5v2.5"/>',
  work: '<path d="M4 8.5h16V19H4zM9 8.5V5.5h6v3M4 13h16M12 12v2"/>',
  travel: '<path d="M6.5 8h11v11h-11zM10 8V4.5h4V8M10 11.5v4M14 11.5v4M8.5 19v1.5M15.5 19v1.5"/>',
  dining: '<path d="M7 4v6.5M4.8 4v4.2a2.2 2.2 0 0 0 4.4 0V4M7 10.5V20M16.5 20v-6.5M16.5 13.5c-2 0-2.8-2-2.8-4.8S15 4 16.5 4z"/>',
  feelings: '<path d="M4.5 6h15v10.5H12L8 20v-3.5H4.5zM9 10v.5M15 10v.5M9.5 13c1.5 1.2 3.5 1.2 5 0"/>',
  relationships: '<circle cx="8.5" cy="9" r="3"/><circle cx="16" cy="10" r="2.4"/><path d="M3 19c.3-3.5 2.5-5 5.5-5s5.2 1.5 5.5 5M16 15c2.6 0 4.5 1.2 5 4"/>',
  questions: '<path d="M9 9a3 3 0 1 1 4.3 2.7c-.9.5-1.3 1-1.3 2.3M12 17.2v.1"/><circle cx="12" cy="12" r="8.5"/>',
  situations: '<path d="M4 11.5a8 8 0 0 1 16 0zM12 11.5V18a2 2 0 0 0 4 0M12 3.5V2.5"/>',
};
export const icon = (name) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] ?? ''}</svg>`;

export const bar = (done, total) =>
  `<span class="bar" aria-hidden="true"><span style="width:${total ? (done / total) * 100 : 0}%"></span></span>`;

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
}

/** 아래에서 올라오는 선택 창. options: [{value, label, note, current}] */
export function choose({ title, lead = '', options }) {
  const dlg = document.getElementById('sheet');
  dlg.innerHTML = `
    <form method="dialog">
      <h2>${esc(title)}</h2>
      ${lead ? `<p class="lead">${esc(lead)}</p>` : ''}
      <div class="options">
        ${options.map((o, i) => `
          <button value="${i}" class="option" ${o.current ? 'aria-current="true"' : ''}>
            <span>${esc(o.label)}</span>${o.note ? `<small>${esc(o.note)}</small>` : ''}
          </button>`).join('')}
      </div>
      <button value="" class="quiet wide">닫기</button>
    </form>`;
  dlg.returnValue = '';
  dlg.onclick = (e) => { if (e.target === dlg) dlg.close(''); };
  dlg.showModal();
  return new Promise((resolve) => {
    dlg.onclose = () => resolve(options[dlg.returnValue === '' ? -1 : Number(dlg.returnValue)]?.value);
  });
}
