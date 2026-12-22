// Електричні схеми в стилі VAG: плюс (клема 30) зверху, маса (31) знизу, струм іде згори вниз.
const COLR = { ro: ['#d3202f', 'червоний'], sw: ['var(--ink)', 'чорний'], br: ['#8a5a34', 'коричневий'], ge: ['#d9a400', 'жовтий'], gn: ['#1f8f4e', 'зелений'], ws: ['var(--dim)', 'білий'], or: ['#ec6a16', 'помаранчевий'], li: ['#8c5cc4', 'фіолетовий'], bl: ['#3a6fe0', 'синій'] };
// елементи доріжки: [тип, id деталі, підпис]; дріт: '2,5 ro'
const SCHEMES = {
  light: { h: 7, tr: [
    { x: 0, it: ['0,75 ro', ['fuse', 'F2', 'F2 5 А'], '0,75 ge', ['switch', 'SW', 'Перемикач'], '0,75 ws', ['coil', 'K1', 'K1: 86–85'], '0,75 br'], end: 'G1' },
    { x: 1.35, it: ['2,5 ro', ['fuse', 'F1', 'F1 15 А'], '2,5 ro', ['contact', 'K1', 'K1: 30–87'], '2,5 gn', ['dot', 'X1', 'X1'], '1,5 gn', ['lamp', 'EL', 'Ліва фара'], '1,5 br'], end: 'GL' },
    { x: 2.7, from: 5, it: ['1,5 gn', ['lamp', 'ER', 'Права фара'], '1,5 br'], end: 'GR' }], links: [['0K1', '1K1']] },
  leak: { tr: ['A', 'B', 'C', 'D'].map((k, i) => ({ x: i, it: ['1,5 ro', ['fuse', 'F' + k, 'F' + (i + 1)], '0,75 ro', ['box', 'M' + k, ['Медіа', 'Комфорт', 'Трекер', 'Клімат'][i]], '0,75 br'], end: 'G1' })) },
  crank: { tr: [{ x: 0, it: ['2,5 ro', ['switch', 'K', 'Кнопка'], '2,5 ge', ['box', 'S', '50 втягувальне'], '25 sw'], end: 'GE' }, { x: 1.4, it: ['25 ro', ['motor', 'S', 'Стартер 30–31'], '25 sw'], end: 'GE' }] },
  charge: { tr: [{ x: 0, it: ['25 ro', ['gen', 'GEN', 'Генератор B+'], '25 br'], end: 'G1' }, { x: 1.4, it: ['2,5 ro', ['fuse', 'F1', 'F1 30 А'], '2,5 ro', ['heat', 'H', 'Обігрів скла'], '2,5 br'], end: 'G2' }] },
  fan: { tr: [{ x: 0, it: ['0,75 ro', ['fuse', 'F4', 'F4 5 А'], '0,75 ge', ['switch', 'S1', 'S1 термо'], '0,75 ws', ['coil', 'K2', 'K2: 86–85'], '0,75 br'], end: 'G1' }, { x: 1.4, it: ['2,5 ro', ['fuse', 'F3', 'F3 20 А'], '2,5 ro', ['contact', 'K2', 'K2: 30–87'], '2,5 gn', ['motor', 'V7', 'V7 вентилятор'], '2,5 br'], end: 'G2' }], links: [['0K2', '1K2']] },
  ntc: { top: '5 В усередині блока двигуна', tr: [{ x: 0, it: ['0,35 li', ['res', 'ECU', '2,2 кОм, у блоці'], '0,35 ge', ['ntc', 'T1', 'Датчик t° (1–2)'], '0,35 br'], end: 'ECU' }], note: 'Блок міряє напругу в точці між двома резисторами, на жовтому дроті. Унизу контакт GND блока, усередині він іде на масу.' },
  five: { top: '5 В з блока двигуна', tr: [{ x: 0, it: ['0,35 li', ['pot', 'PA', 'Датчик педалі'], '0,35 br'], end: 'ECU' }, { x: 1.4, it: ['0,35 li', ['pot', 'PB', 'Датчик тиску'], '0,35 br'], end: 'ECU' }], note: 'Стрілка на резисторі це повзунок: з нього сигнал S1 (жовтий) і S2 (зелений) іде на входи блока. Живлення 5 В і маса в обох датчиків спільні.' },
  led: { tr: [{ x: 0, it: ['0,35 ro', ['res', 'R3', 'Резистор (порахуй)'], '0,35 ge', ['led', 'D', 'Світлодіод A–K'], '0,35 br'], end: 'bat' }] },
  mos: { tr: [{ x: 0, it: ['0,75 ro', ['switch', 'SW', 'Кнопка'], '0,75 ws', ['res', 'R1', 'R1 1 кОм'], '0,75 ws', ['res', 'R2', 'R2 10 кОм'], '0,75 br'], end: 'G1' }, { x: 1.5, it: ['1,5 ro', ['fuse', 'F1', 'F1 5 А'], '1,5 ro', ['lamp', 'L', 'Лампа'], '1,5 gn', ['mos', 'Q1', 'Q1: D–S'], '1,5 br'], end: 'G1' }], links: [['0R2', '1Q1', -40]], note: 'Пунктир веде від точки між R1 і R2 на затвор G.' },
  can: { bus: 1, tr: [['M19', '19 Шлюз', 'F1', '0,75', 'G1'], ['M09', '09 BCM', 'F2', '1,5', 'G1'], ['M17', '17 Панель', 'F3', '0,75', 'G2'], ['M5F', '5F Медіа', 'F4', '1,5', 'G2']].map(([m, t, f, s, g], i) => ({ x: i, it: [s + ' ro', ['fuse', f, f], s + ' ro', ['box', m, t], s + ' br'], end: g })) },
};
function drawScheme(k) {
  const D = SCHEMES[k], CW = 128, RH = 62, X = t => 70 + t.x * CW, top = 46; let s = '', max = 0; const pos = {};
  const T = (x, y, t, o = '') => `<text x="${x}" y="${y}" ${o}>${t}</text>`, ln = (x1, y1, x2, y2, c = 'var(--ink)', w = 3) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
  D.tr.forEach((t, ti) => { t.y0 = top + (t.from || 0) * RH; let y = t.y0; t.it.forEach(e => { if (typeof e !== 'string') { pos[ti + e[1]] = [X(t), y + RH / 2]; } y += typeof e === 'string' ? RH * .8 : RH; }); t.y1 = y; max = Math.max(max, y); });
  const par = D.tr.find(t => t.from) && Object.entries(pos).find(([k]) => k.endsWith('X1')); // спільна точка двох гілок
  D.tr.forEach(t => {
    const x = X(t); let y = t.y0; if (t.from && par) { y = par[1][1]; s += ln(par[1][0], y, x, y, COLR.gn[0]); }
    t.it.forEach(e => {
      if (typeof e === 'string') { const [mm, c] = e.split(' '), h = RH * .8; s += ln(x, y, x, y + h, COLR[c][0], 3.5) + T(x + 9, y + h / 2 + 5, e, 'class="wl"'); y += h; return; }
      const [ty, id, lab] = e, m = y + RH / 2, b = y + RH, I = 'var(--ink)', st = `fill="var(--bg)" stroke="${I}" stroke-width="2.5"`; let g = '';
      if (ty === 'fuse') g = ln(x, y, x, b) + `<rect x="${x - 9}" y="${m - 19}" width="18" height="38" ${st}/>` + ln(x, m - 19, x, m + 19, I, 2);
      if (ty === 'switch' || ty === 'contact') g = ln(x, y, x, m - 14) + ln(x, m + 14, x, b) + ln(x, m + 14, x - 15, m - 14) + `<circle cx="${x}" cy="${m - 14}" r="3.5" fill="${I}"/><circle cx="${x}" cy="${m + 14}" r="3.5" fill="${I}"/>`;
      if (ty === 'coil') g = ln(x, y, x, b) + `<rect x="${x - 20}" y="${m - 13}" width="40" height="26" ${st}/>` + ln(x - 20, m + 13, x + 20, m - 13, I, 2);
      if (ty === 'lamp') g = ln(x, y, x, b) + `<circle cx="${x}" cy="${m}" r="18" ${st}/>` + ln(x - 12.7, m - 12.7, x + 12.7, m + 12.7, I, 2.5) + ln(x + 12.7, m - 12.7, x - 12.7, m + 12.7, I, 2.5);
      if (ty === 'motor' || ty === 'gen') g = ln(x, y, x, b) + `<circle cx="${x}" cy="${m}" r="20" ${st}/>` + T(x, m + 7, ty === 'gen' ? 'G' : 'M', 'text-anchor="middle" font-size="21" font-weight="700"');
      if (ty === 'heat') g = ln(x, y, x, b) + `<rect x="${x - 11}" y="${m - 21}" width="22" height="42" ${st}/>` + [-9, 0, 9].map(q => ln(x - 11, m + q, x + 11, m + q, I, 2)).join('');
      if (ty === 'res' || ty === 'ntc' || ty === 'pot') g = ln(x, y, x, b) + `<rect x="${x - 9}" y="${m - 20}" width="18" height="40" ${st}/>` + (ty === 'ntc' ? ln(x - 18, m + 16, x + 18, m - 16, I, 2) + T(x - 34, m + 24, 't°') : ty === 'pot' ? `<path d="M${x - 34} ${m}H${x - 11}M${x - 18} ${m - 6}L${x - 10} ${m}L${x - 18} ${m + 6}" fill="none" stroke="${I}" stroke-width="2.5"/>` : '');
      if (ty === 'led') g = ln(x, y, x, b) + `<path d="M${x - 15} ${m - 12}H${x + 15}L${x} ${m + 12}ZM${x - 15} ${m + 12}H${x + 15}" ${st}/><path d="M${x - 20} ${m - 4}l-12 8m2 -7l-2 7l7 1" fill="none" stroke="${I}" stroke-width="2"/>`;
      if (ty === 'mos') g = ln(x, y, x, m - 14) + ln(x, m + 14, x, b) + ln(x - 14, m - 18, x - 14, m + 18, I, 3) + ln(x - 14, m - 14, x, m - 14) + ln(x - 14, m + 14, x, m + 14) + ln(x - 21, m - 14, x - 21, m + 14) + ln(x - 38, m, x - 21, m);
      if (ty === 'box') g = ln(x, y, x, b) + `<rect x="${x - 22}" y="${m - 20}" width="44" height="40" ${st}/>`;
      if (ty === 'dot') g = ln(x, y, x, b, COLR.gn[0], 3.5) + `<circle cx="${x}" cy="${m}" r="6" fill="${I}"/>`;
      s += `<g data-id="${id}" role="button" tabindex="0"><rect x="${x - 30}" y="${y}" width="${CW - 14}" height="${RH}" fill="transparent"/>${g}${ty === 'dot' ? T(x - 32, m - 8, lab, 'class="el"') : T(x + 27, m + (ty === 'coil' ? 22 : 5), lab, 'class="el"')}</g>`; y = b;
    });
    s += ln(x, y, x, max + 14, COLR.br[0], 3.5) + ln(x - 13, max + 14, x + 13, max + 14, 'var(--ink)', 3) + T(x + 18, max + 20, '31', 'class="wl"');
  });
  const R = X(D.tr[D.tr.length - 1]); s = ln(24, top, Math.max(...D.tr.filter(t => !t.from).map(X)) + 20, top, COLR.ro[0], 5) + T(24, top - 12, D.top || '30: постійний плюс, 12 В', 'class="el"') + s;
  let H = max + 40; for (const [p, q, up = -7] of D.links || []) { const a = pos[p], b = pos[q]; s += `<path d="M${a[0] + (up < -20 ? 2 : 20)} ${a[1] + up}H${a[0] + 118}V${b[1]}H${b[0] - (up < -20 ? 38 : 10)}" fill="none" stroke="var(--dim)" stroke-width="2" stroke-dasharray="6 5"/>`; }
  if (D.bus) { for (const [n, c, dy] of [['CAN-H', 'or', 0], ['CAN-L', 'li', 26]]) { const y = max + 62 + dy; s += ln(48, y, R + 60, y, COLR[c][0], 4) + T(R + 66, y + 5, n, 'class="wl"'); D.tr.forEach(t => { s += `<circle cx="${X(t) - (dy ? 8 : 16)}" cy="${y}" r="4.5" fill="${COLR[c][0]}"/>` + ln(X(t) - (dy ? 8 : 16), y, X(t) - (dy ? 8 : 16), max - RH * .8 - RH / 2 + 20, COLR[c][0], 2); }); } H = max + 150; s += T(48, max + 118, 'По 120 Ω усередині блоків 19 і 5F', 'class="wl"'); }
  const used = [...new Set(D.tr.flatMap(t => t.it.filter(e => typeof e === 'string').map(e => e.split(' ')[1])))];
  return `<div class="scroll"><svg class="sch" viewBox="0 0 ${R + 130} ${H}" style="min-width:${D.tr.length > 3 ? 520 : 0}px">${s}</svg></div>${D.note ? `<p>${D.note}</p>` : ''}<p>${used.map(c => `<b>${c}</b> ${COLR[c][1]}`).join(', ')}. Число перед кольором це товщина дроту в мм². Натисни на деталь, і вона підсвітиться на столі.</p>`;
}
