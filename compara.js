/* Comparație între firme — mai multe CUI-uri, mai mulți ani, date ANAF (bilanț + registrul TVA),
   poziționare în sectorul CAEN, verificări de coerență, grafice, surse și exporturi pentru audit. */
(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const U = window.AEU;
const { esc, lei, pct, num, nf0, nf2, strip } = U;
const MAX = 8;                       // maximum firme într-o comparație (limita paletei de culori a graficelor)
const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const has = v => v != null && isFinite(v);
const z = v => has(v) ? v : 0;
const div = (a, b) => (!has(a) || !has(b) || b === 0) ? null : a / b;
const anafUrl = (cui, an) => `https://webservicesp.anaf.ro/bilant?an=${an}&cui=${cui}`;
const LAST_YEAR = new Date().getFullYear() - 1;

/* ---------------- indicatorii publicați de ANAF (formatul pentru societăți, F10/F20 sintetic) ---------------- */
const RAW = [
  ['ai', 'I1', 'Active imobilizate — total'], ['ac', 'I2', 'Active circulante — total'], ['st', 'I3', '  Stocuri'],
  ['cr', 'I4', '  Creanțe'], ['cb', 'I5', '  Casa și conturi la bănci'], ['chav', 'I6', 'Cheltuieli în avans'],
  ['dat', 'I7', 'Datorii'], ['vav', 'I8', 'Venituri în avans'], ['prov', 'I9', 'Provizioane'],
  ['cp', 'I10', 'Capitaluri — total'], ['cs', 'I11', '  Capital subscris vărsat'], ['pr', 'I12', '  Patrimoniul regiei'],
  ['ca', 'I13', 'Cifra de afaceri netă'], ['vt', 'I14', 'Venituri totale'], ['cht', 'I15', 'Cheltuieli totale'],
  ['pb', 'I16', 'Profit brut'], ['pib', 'I17', 'Pierdere brută'], ['pn', 'I18', 'Profit net'], ['pin', 'I19', 'Pierdere netă'],
  ['sal', 'I20', 'Număr mediu de salariați']
];
const NAME_MAP = [
  [/^active imobilizate/, 'ai'], [/^active circulante/, 'ac'], [/^stocuri/, 'st'], [/^creante/, 'cr'], [/^casa si conturi/, 'cb'],
  [/^cheltuieli in avans/, 'chav'], [/^datorii/, 'dat'], [/^venituri in avans/, 'vav'], [/^provizioane/, 'prov'], [/^capitaluri/, 'cp'],
  [/^capital subscris/, 'cs'], [/^patrimoniul regiei/, 'pr'], [/^cifra de afaceri/, 'ca'], [/^venituri totale/, 'vt'], [/^cheltuieli totale/, 'cht'],
  [/^profit brut/, 'pb'], [/^pierdere bruta/, 'pib'], [/^profit net/, 'pn'], [/^pierdere neta/, 'pin'], [/numar mediu.*salariati/, 'sal']
];
function parseBilant(j) {
  const o = {}; let mapped = 0;
  (j.i || []).forEach(it => {
    const name = strip(it.val_den_indicator); let k = null;
    for (const [re, key] of NAME_MAP) if (re.test(name)) { k = key; break; }
    if (k && o[k] == null) { o[k] = +it.val_indicator; mapped++; }
  });
  const std = ['ai', 'ac', 'dat', 'cp', 'ca', 'vt', 'cht'].every(k => o[k] != null);
  return { o, n: (j.i || []).length, mapped, std };
}

/* ---------------- indicatori derivați (aceleași definiții ca analiza de sector, ca să fie comparabili) ---------------- */
const days = v => has(v) ? nf0.format(v) + ' zile' : '—';
const int = v => has(v) ? nf0.format(v) : '—';
const chg = v => has(v) ? (v >= 0 ? '+' : '') + nf2.format(v * 100) + '%' : '—';
/* [cheie, denumire, format, formulă, direcție (1 = mai mare e mai bine, -1 = mai mic e mai bine, 0 = neutru), cheie sector] */
const DER = [
  ['g', 'Structură'],
  ['at', 'Active totale', lei, 'Active imobilizate + Active circulante + Cheltuieli în avans', 0, 'at'],
  ['rn', 'Rezultat net', lei, 'Profit net − Pierdere netă', 1],
  ['rb', 'Rezultat brut', lei, 'Profit brut − Pierdere brută', 1],
  ['ai_at', 'Active imobilizate / Active totale', pct, 'Structura activului', 0, 'ai_at'],
  ['cb_at', 'Disponibilități / Active totale', pct, 'Casa și conturi / Active totale', 0, 'cb_at'],
  ['dat_at', 'Datorii / Active totale', pct, 'Structura finanțării', -1, 'dat_at'],
  ['cp_at', 'Capitaluri proprii / Active totale (autonomie financiară)', pct, 'Capitaluri / Active totale', 1, 'cp_at'],
  ['g', 'Lichiditate și solvabilitate'],
  ['lg', 'Lichiditate generală (aprox.)', num, 'Active circulante / Datorii totale — ANAF nu publică separat datoriile < 1 an', 1, 'lg'],
  ['li', 'Lichiditate imediată (aprox.)', num, 'Casa și conturi / Datorii totale', 1],
  ['sg', 'Solvabilitate generală', num, 'Active totale / Datorii totale', 1, 'sg'],
  ['gi', 'Grad de îndatorare', num, 'Datorii / Capitaluri proprii (doar cu capitaluri pozitive)', -1, 'gi'],
  ['cpcs', 'Activ net / Capital subscris', num, 'Capitaluri proprii / Capital subscris vărsat — sub 0,5 intră sub art. 153^24 din Legea 31/1990', 1],
  ['g', 'Rentabilitate'],
  ['mn', 'Marja netă', pct, 'Rezultat net / Cifra de afaceri', 1, 'mn'],
  ['mbr', 'Marja brută', pct, '(Venituri totale − Cheltuieli totale) / Cifra de afaceri', 1, 'mbr'],
  ['roa', 'ROA', pct, 'Rezultat net / Active totale', 1, 'roa'],
  ['roe', 'ROE', pct, 'Rezultat net / Capitaluri proprii (doar cu capitaluri pozitive)', 1, 'roe'],
  ['rch', 'Cheltuieli totale / Venituri totale', pct, 'Rata cheltuielilor', -1, 'rch'],
  ['rimp', 'Rata implicită a impozitului', pct, '(Rezultat brut − Rezultat net) / Rezultat brut — impozit pe profit sau micro', 0],
  ['g', 'Activitate și productivitate'],
  ['ra', 'Rotația activelor', num, 'Cifra de afaceri / Active totale', 1, 'ra'],
  ['dso', 'Durata creanțelor', days, 'Creanțe / Cifra de afaceri × 365', -1, 'dso'],
  ['dio', 'Durata stocurilor', days, 'Stocuri / Cifra de afaceri × 365', 0, 'dio'],
  ['cas', 'Cifra de afaceri / salariat', lei, 'CA / Număr mediu de salariați', 1, 'cas'],
  ['rns', 'Rezultat net / salariat', lei, 'Rezultat net / Număr mediu de salariați', 1, 'rns'],
  ['g', 'Dinamică (față de anul anterior)'],
  ['dca', 'Creșterea cifrei de afaceri', chg, '(CA N − CA N-1) / |CA N-1|', 1],
  ['dat_', 'Creșterea activelor totale', chg, '(AT N − AT N-1) / |AT N-1|', 0],
  ['dcp', 'Creșterea capitalurilor proprii', chg, '(CP N − CP N-1) / |CP N-1|', 1],
  ['dsal', 'Variația numărului de salariați', chg, '(Salariați N − Salariați N-1) / Salariați N-1', 0]
];
function derive(d, p) {
  if (!d) return null;
  const at = (has(d.ai) || has(d.ac)) ? z(d.ai) + z(d.ac) + z(d.chav) : null;
  const rn = (has(d.pn) || has(d.pin)) ? z(d.pn) - z(d.pin) : null;
  const rb = (has(d.pb) || has(d.pib)) ? z(d.pb) - z(d.pib) : null;
  const cpPos = has(d.cp) && d.cp > 0;
  const g = (a, b) => (has(a) && has(b) && b !== 0) ? (a - b) / Math.abs(b) : null;
  const atP = p && (has(p.ai) || has(p.ac)) ? z(p.ai) + z(p.ac) + z(p.chav) : null;
  return {
    at, rn, rb,
    ai_at: div(d.ai, at), cb_at: div(d.cb, at), dat_at: div(d.dat, at), cp_at: div(d.cp, at),
    lg: div(d.ac, d.dat), li: div(d.cb, d.dat), sg: div(at, d.dat), gi: cpPos ? div(d.dat, d.cp) : null,
    cpcs: d.cs > 0 ? div(d.cp, d.cs) : null,
    mn: div(rn, d.ca), mbr: has(d.vt) && has(d.cht) ? div(d.vt - d.cht, d.ca) : null, roa: div(rn, at), roe: cpPos ? div(rn, d.cp) : null,
    rch: div(d.cht, d.vt), rimp: rb > 0 && has(rn) ? (rb - rn) / rb : null,
    ra: div(d.ca, at), dso: d.ca > 0 && has(d.cr) ? d.cr / d.ca * 365 : null, dio: d.ca > 0 && has(d.st) ? d.st / d.ca * 365 : null,
    cas: d.sal > 0 ? div(d.ca, d.sal) : null, rns: d.sal > 0 ? div(rn, d.sal) : null,
    dca: p ? g(d.ca, p.ca) : null, dat_: g(at, atP), dcp: p ? g(d.cp, p.cp) : null, dsal: p && p.sal > 0 ? g(d.sal, p.sal) : null
  };
}

/* ---------------- verificări de coerență și semnale pentru expert ---------------- */
function checks(F) {
  const out = []; // [nivel, an, text]
  const yrs = Object.keys(F.y).map(Number).sort();
  yrs.forEach(an => {
    const Y = F.y[an]; if (!Y || !Y.ok) return; const d = Y.o, r = derive(d, F.y[an - 1] && F.y[an - 1].ok ? F.y[an - 1].o : null);
    if (!Y.std) { out.push(['warn', an, 'Bilanțul are alt format decât cel pentru societăți (bancă, IFN, asigurări, entitate non-profit sau IFRS) — indicatorii nu sunt direct comparabili.']); return; }
    const act = r.at, pas = z(d.dat) + z(d.vav) + z(d.prov) + z(d.cp);
    const tol = Math.max(10, Math.abs(act) * 0.01);
    if (has(act) && Math.abs(act - pas) > tol) out.push(['warn', an, `Active totale (${lei(act)}) ≠ Datorii + Venituri în avans + Provizioane + Capitaluri (${lei(pas)}); diferență ${lei(act - pas)}. Poate proveni din structura sintetică publicată de ANAF (ex. subvenții, interese care nu controlează) — de verificat în situațiile financiare complete.`]);
    if (has(d.vt) && has(d.cht)) { const rb = z(d.pb) - z(d.pib); if (Math.abs((d.vt - d.cht) - rb) > Math.max(10, Math.abs(d.vt) * 0.001)) out.push(['warn', an, `Venituri totale − Cheltuieli totale (${lei(d.vt - d.cht)}) nu este egal cu rezultatul brut raportat (${lei(rb)}).`]); }
    if (d.pb > 0 && d.pib > 0) out.push(['warn', an, 'Sunt completate simultan profitul brut și pierderea brută.']);
    if (d.pn > 0 && d.pb > 0 && d.pn > d.pb + 10) out.push(['warn', an, 'Profitul net este mai mare decât profitul brut (impozit negativ / venit din impozit amânat?).']);
    if (has(d.cp) && d.cp < 0) out.push(['bad', an, `Capitaluri proprii negative (${lei(d.cp)}): datoriile depășesc activele.`]);
    else if (d.cs > 0 && has(d.cp) && d.cp < d.cs / 2) out.push(['bad', an, `Activul net (${lei(d.cp)}) este sub jumătate din capitalul subscris (${lei(d.cs)}) — se aplică art. 153^24 din Legea 31/1990 (reconstituire sau reducere de capital).`]);
    if (!d.ca && z(d.cht) > 0) out.push(['warn', an, 'Cifră de afaceri zero, dar cu cheltuieli — firmă fără activitate comercială în acest an.']);
    if (d.ca > 1000000 && !d.sal) out.push(['warn', an, `Cifră de afaceri de ${lei(d.ca)} fără salariați declarați — de verificat substanța economică (subcontractare, personal la altă entitate).`]);
    if (r.dso != null && r.dso > 180) out.push(['warn', an, `Creanțele reprezintă ${nf0.format(r.dso)} zile de cifră de afaceri — risc de încasare sau creanțe față de afiliați.`]);
    if (r.rimp != null && r.rimp > 0.3 && d.ca > 0) out.push(['warn', an, `Rata implicită a impozitului este ${pct(r.rimp)} — cheltuieli nedeductibile semnificative sau impozit minim.`]);
    if (r.dca != null && r.dca < -0.3) out.push(['warn', an, `Cifra de afaceri a scăzut cu ${pct(-r.dca)} față de anul anterior.`]);
    if (r.dca != null && r.dca > 2) out.push(['neu', an, `Cifra de afaceri a crescut de peste 3 ori față de anul anterior (${chg(r.dca)}).`]);
  });
  // pierderi repetate
  let run = 0; yrs.forEach(an => { const Y = F.y[an]; if (Y && Y.ok && z(Y.o.pin) > 0) { run++; if (run === 2) out.push(['bad', an, 'Pierdere netă în cel puțin doi ani consecutivi.']); } else run = 0; });
  // ani lipsă în interval
  const miss = yrs.filter(an => F.y[an] && !F.y[an].ok && !F.y[an].err);
  if (miss.length) out.push(['warn', null, `Nu există bilanț publicat de ANAF pentru: ${miss.join(', ')} (nedepus, firmă înființată ulterior, inactivă sau anul nu este încă publicat).`]);
  const T = F.tva;
  if (T) {
    if (T.radiat) out.push(['bad', null, `Firmă radiată la ANAF${T.dataRadiere ? ' din ' + T.dataRadiere : ''}.`]);
    if (T.inactiv) out.push(['bad', null, `Contribuabil inactiv fiscal${T.dataInactivare ? ' din ' + T.dataInactivare : ''} — facturile nu dau drept de deducere.`]);
    if (/radiere|dizolv|lichid|suspend|faliment|insolv|reorganiz/i.test(T.stare || '')) out.push(['bad', null, `Stare la registru: ${T.stare}.`]);
  }
  return out;
}

/* ---------------- date de sector (aceleași fișiere ca fila Sector) ---------------- */
let SEC = null;
const secLoad = () => SEC || (SEC = fetch('sector.json').then(r => r.ok ? r.json() : null).catch(() => null));
function secKey(D, code) {
  const c = String(code || '').replace(/\D/g, ''); if (!c || !D) return null;
  const c4 = c.padStart(4, '0').slice(0, 4); if (D.d[c4]) return c4;
  const c2 = c4.slice(0, 2); return D.d[c2] ? c2 : null;
}
function pctile(q, v) {
  if (!q || !has(v)) return null; const P = [10, 25, 50, 75, 90];
  if (v <= q[0]) return 'sub P10'; if (v >= q[4]) return 'peste P90';
  for (let i = 0; i < 4; i++) if (v >= q[i] && v <= q[i + 1]) { const t = q[i + 1] === q[i] ? 0.5 : (v - q[i]) / (q[i + 1] - q[i]); return 'P' + Math.round(P[i] + t * (P[i + 1] - P[i])); }
  return null;
}

/* ---------------- stare ---------------- */
let FIRMS = [];   // [{cui, den, y:{an:{ok,o,std,n,raw,url,at,err}}, tva, tvaRaw}]
let YEARS = [];   // anii ceruți
let SEL = [];     // CUI-urile alese (în ordinea adăugării)
let NAMES = {};   // cui -> denumire cunoscută (pentru chip-uri)
const hist = () => U.store.get('cmpHist', []);
function remember(cui, den) {
  if (!den) return; const h = hist().filter(x => x.cui !== cui); h.unshift({ cui, den }); U.store.set('cmpHist', h.slice(0, 60));
}
const CACHE_DAYS = 14;
function cacheGet(cui, an) {
  const c = U.store.get('bil:' + cui + ':' + an, null);
  return c && (Date.now() - c.t) < CACHE_DAYS * 864e5 ? c : null;
}
function cacheSet(cui, an, raw) { const v = { t: Date.now(), raw }; U.store.set('bil:' + cui + ':' + an, v); return v; }

/* ---------------- interfața: alegerea firmelor ---------------- */
const qIn = $('#cmpQ'), sug = $('#cmpSug');
function chips() {
  $('#cmpChips').innerHTML = SEL.length ? SEL.map((c, i) => `<span class="chip"><i style="background:${COLORS[i]}"></i>${esc(NAMES[c] || 'CUI ' + c)} <small>${esc(c)}</small><button type="button" data-rm="${esc(c)}" title="Elimină" aria-label="Elimină ${esc(NAMES[c] || c)}">×</button></span>`).join('')
    : '<span class="hint">Nicio firmă aleasă. Adăugați între 2 și 8 firme după CUI sau denumire.</span>';
  $('#cmpGo').disabled = !SEL.length;
}
function add(cui, den) {
  cui = U.cleanCui(cui); if (!/^\d{2,10}$/.test(cui)) return;
  if (den) NAMES[cui] = den;
  if (!SEL.includes(cui)) { if (SEL.length >= MAX) { $('#cmpMsg').innerHTML = `<div class="msg warn">Maximum ${MAX} firme într-o comparație.</div>`; return; } SEL.push(cui); }
  qIn.value = ''; sug.hidden = true; chips();
}
$('#cmpChips').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (!b) return; SEL = SEL.filter(c => c !== b.dataset.rm); chips(); });

/* căutare după denumire: index static construit din datele deschise ONRC (folderul firme/) */
const STOP = new Set(['sc', 's', 'c', 'sa', 'srl', 'snc', 'scs', 'sca', 'ra', 'societatea', 'societate', 'comerciala', 'compania', 'firma', 'the']);
const toks = s => strip(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
const sig = s => toks(s).filter(t => !STOP.has(t));
let META = null, SHARDS = {};
const metaLoad = () => META || (META = fetch('firme/meta.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null));
async function searchName(q) {
  const t = sig(q); if (!t.length) return { list: [], why: '' };
  const m = await metaLoad();
  const local = hist().filter(h => t.every(w => toks(h.den).some(x => x.startsWith(w)))).map(h => [h.den, h.cui, '', '', 'verificată anterior']);
  if (!m) return { list: local, why: 'nomodule' };
  const first = t[0]; let key = (first + '_').slice(0, 2);
  if ((m.split || []).includes(key)) { if (first.length < 3) return { list: local, why: 'short' }; key = (first + '__').slice(0, 3); }
  if (!SHARDS[key]) SHARDS[key] = fetch(`firme/${key}.json`).then(r => r.ok ? r.json() : []).catch(() => []);
  const rows = await SHARDS[key];
  const res = rows.filter(r => { const n = sig(r[0]); return n[0] && n[0].startsWith(first) && t.slice(1).every(w => n.some(x => x.startsWith(w))); });
  res.sort((a, b) => (sig(a[0])[0] === first ? 0 : 1) - (sig(b[0])[0] === first ? 0 : 1) || a[0].length - b[0].length);
  const seen = new Set(res.map(r => String(r[1])));
  return { list: [...local.filter(l => !seen.has(String(l[1]))), ...res].slice(0, 30), total: res.length, why: '' };
}
let qT = 0, qSeq = 0;
qIn.addEventListener('input', () => { clearTimeout(qT); qT = setTimeout(suggest, 220); });
qIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const f = sug.querySelector('[data-add]'); if (f) f.click(); } if (e.key === 'Escape') sug.hidden = true; });
document.addEventListener('click', e => { if (!e.target.closest('.cmp-search')) sug.hidden = true; });
async function suggest() {
  const q = qIn.value.trim(), seq = ++qSeq;
  if (!q) { sug.hidden = true; return; }
  const parts = q.split(/[\s,;]+/).map(x => U.cleanCui(x)).filter(Boolean);
  if (parts.length && parts.every(p => /^\d{2,10}$/.test(p))) {
    sug.innerHTML = parts.map(p => { const v = U.cuiValid(p); return `<button type="button" class="sg" data-add="${p}"><strong>Adaugă CUI ${esc(p)}</strong>${v.ok ? '' : ` <span class="badge warn">${esc(v.msg)}</span>`}</button>`; }).join('')
      + (parts.length > 1 ? `<button type="button" class="sg" data-addall="${parts.join(',')}"><strong>Adaugă toate cele ${parts.length} CUI-uri</strong></button>` : '');
    sug.hidden = false; return;
  }
  if (sig(q).join('').length < 2) { sug.hidden = true; return; }
  sug.innerHTML = '<div class="sg hint">Se caută…</div>'; sug.hidden = false;
  const { list, total, why } = await searchName(q);
  if (seq !== qSeq) return;
  const note = why === 'nomodule' ? '<div class="sg hint">Indexul de căutare după denumire nu este încă generat pe acest site (vezi README — workflow-ul „Index firme ONRC”). Între timp, introduceți CUI-ul.</div>'
    : why === 'short' ? '<div class="sg hint">Scrieți cel puțin 3 litere din primul cuvânt al denumirii.</div>' : '';
  sug.innerHTML = (list.length ? list.map(r => `<button type="button" class="sg" data-add="${esc(r[1])}" data-den="${esc(r[0])}"><strong>${esc(r[0])}</strong> <span class="hint">CUI ${esc(r[1])}${r[2] ? ' · ' + esc(r[2]) : ''}${r[3] ? ', ' + esc(r[3]) : ''}${r[4] ? ' · ' + esc(r[4]) : ''}</span></button>`).join('')
    : `<div class="sg hint">Nicio firmă găsită pentru „${esc(q)}”. Căutarea pornește de la primul cuvânt al denumirii (ex. „omv petrom”, nu „petrom”).</div>`)
    + (total > 30 ? `<div class="sg hint">${nf0.format(total)} rezultate — afinați căutarea cu încă un cuvânt sau localitatea nu e inclusă; se afișează primele 30.</div>` : '') + note;
}
sug.addEventListener('click', e => {
  const a = e.target.closest('[data-addall]'); if (a) { a.dataset.addall.split(',').forEach(c => add(c)); return; }
  const b = e.target.closest('[data-add]'); if (b) add(b.dataset.add, b.dataset.den);
});

/* perioada */
const yFrom = $('#cmpFrom'), yTo = $('#cmpTo');
for (let y = LAST_YEAR; y >= 2014; y--) { yFrom.add(new Option(y, y)); yTo.add(new Option(y, y)); }
yTo.value = LAST_YEAR; yFrom.value = LAST_YEAR - 4;

/* ---------------- încărcarea datelor ---------------- */
function tvaRow(f) {
  const g = f.date_generale || {}, t = f.inregistrare_scop_Tva || {}, inc = f.inregistrare_RTVAI || {}, ina = f.stare_inactiv || {}, sp = f.inregistrare_SplitTVA || {};
  const per = (t.perioade_TVA || [])[0] || {};
  return { cui: String(g.cui || ''), den: g.denumire, adresa: g.adresa, regcom: g.nrRegCom, dataInreg: g.data_inregistrare, stare: g.stare_inregistrare,
    caen: g.cod_CAEN, fj: g.forma_juridica, fo: g.forma_organizare, fp: g.forma_de_proprietate, organ: g.organFiscalCompetent, efact: !!g.statusRO_e_Factura,
    tva: !!t.scpTVA, tvaDe: per.data_inceput_ScpTVA || '', tvainc: !!inc.statusTvaIncasare, split: !!sp.statusSplitTVA,
    inactiv: !!ina.statusInactivi, dataInactivare: ina.dataInactivare || '', radiat: !!ina.dataRadiere, dataRadiere: ina.dataRadiere || '', data: g.data };
}
async function load() {
  const list = [...SEL]; if (!list.length) return;
  let a = +yFrom.value, b = +yTo.value; if (a > b) [a, b] = [b, a];
  if (b - a > 11) a = b - 11;
  YEARS = []; for (let y = a; y <= b; y++) YEARS.push(y);
  const yrsFetch = [a - 1, ...YEARS]; // un an în plus, pentru dinamica primului an
  const msg = $('#cmpMsg'), btn = $('#cmpGo'); btn.disabled = true;
  FIRMS = list.map(cui => ({ cui, den: NAMES[cui] || '', y: {}, tva: null }));
  try {
    msg.innerHTML = '<div class="msg">Se interoghează registrul ANAF (date de identificare, TVA, inactivi)…</div>';
    const d = await U.anafTva(list);
    (d.found || []).forEach(f => { const r = tvaRow(f); const F = FIRMS.find(x => x.cui === r.cui); if (F) { F.tva = r; F.tvaRaw = f; F.den = r.den || F.den; NAMES[F.cui] = F.den; remember(F.cui, F.den); } });
  } catch (e) { msg.innerHTML = `<div class="msg warn">Registrul ANAF nu a răspuns (${esc(e.message)}); continui cu bilanțurile.</div>`; await sleep(600); }
  const total = FIRMS.length * yrsFetch.length; let done = 0;
  for (const F of FIRMS) {
    for (const an of yrsFetch) {
      done++;
      msg.innerHTML = `<div class="msg">Bilanțuri ANAF: ${esc(F.den || F.cui)} — ${an} (${done}/${total})</div><div class="progress"><div style="width:${done / total * 100}%"></div></div>`;
      let c = cacheGet(F.cui, an);
      if (!c) {
        try { c = cacheSet(F.cui, an, await U.anafBilant(F.cui, an)); await sleep(250); }
        catch (e) { F.y[an] = { ok: false, err: e.message, url: anafUrl(F.cui, an) }; continue; }
      }
      const raw = c.raw || {}, p = parseBilant(raw);
      F.y[an] = { ok: p.n > 0, o: p.o, std: p.std, n: p.n, raw, url: anafUrl(F.cui, an), at: new Date(c.t).toLocaleString('ro-RO') };
      if (p.n && raw.deni && !F.den) { F.den = raw.deni; NAMES[F.cui] = raw.deni; }
      if (p.n) { F.caen = raw.caen; F.denCaen = raw.den_caen; F.caenAn = an; }
      if (p.n) remember(F.cui, F.den || raw.deni);
    }
  }
  btn.disabled = false; msg.innerHTML = '';
  chips();
  history.replaceState(null, '', `#compara?c=${list.join(',')}&ani=${a}-${b}`);
  render();
}
$('#cmpGo').addEventListener('click', load);

/* ---------------- afișare ---------------- */
const nm = (F, i) => `<span class="sw" style="background:${COLORS[i]}"></span>${esc(F.den || 'CUI ' + F.cui)}`;
function yearData(F, an) { const Y = F.y[an]; return Y && Y.ok ? Y.o : null; }
async function render() {
  const D = await secLoad();
  const out = $('#cmpOut');
  const yrsOk = YEARS.filter(an => FIRMS.some(F => yearData(F, an)));
  const anSel = yrsOk.length ? yrsOk[yrsOk.length - 1] : YEARS[YEARS.length - 1];
  out.innerHTML = `
  <p class="row noprint">
    <button class="btn sm" type="button" id="cmpCsv">CSV — date ANAF brute (format lung, cu sursa)</button>
    <button class="btn sm" type="button" id="cmpCsvW">CSV — tabelul comparativ</button>
    <button class="btn sm ghost" type="button" id="cmpJson">JSON — răspunsurile ANAF originale</button>
    <button class="btn sm ghost" type="button" id="cmpLink">Copiază linkul comparației</button>
    <button class="btn sm ghost" type="button" onclick="window.print()">Tipărește / PDF</button>
  </p>
  <p class="hint">Generat la ${esc(new Date().toLocaleString('ro-RO'))} · ${FIRMS.length} firme · exercițiile ${YEARS[0]}–${YEARS[YEARS.length - 1]} · sursa: serviciile web publice ANAF (bilanț, Registrul TVA v9)${D ? ` și situațiile financiare ${D.an} publicate de Ministerul Finanțelor pe data.gov.ro (pentru sector)` : ''}.</p>
  <h3 class="sec">1. Identificare și situație fiscală</h3>${identity()}
  <h3 class="sec">2. Comparație pe anul <select id="cmpYear" class="inline">${yrsOk.map(y => `<option${y === anSel ? ' selected' : ''}>${y}</option>`).join('')}</select></h3><div id="cmpCmp"></div>
  <h3 class="sec">3. Evoluție ${YEARS[0]}–${YEARS[YEARS.length - 1]}</h3>${charts()}
  <h3 class="sec">4. Verificări de coerență și semnale de risc</h3>${signals()}
  <h3 class="sec">5. Serii multianuale pe firme (toți indicatorii)</h3>${series()}
  <h3 class="sec">6. Metodologie, surse și limite</h3>${method(D)}`;
  const drawCmp = () => { $('#cmpCmp').innerHTML = compare(+$('#cmpYear').value, D); };
  $('#cmpYear') && $('#cmpYear').addEventListener('change', drawCmp); drawCmp();
  $('#cmpCsv').onclick = csvLong; $('#cmpCsvW').onclick = () => csvWide(+$('#cmpYear').value, D); $('#cmpJson').onclick = jsonRaw;
  $('#cmpLink').onclick = () => { const u = location.href; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => { $('#cmpLink').textContent = 'Link copiat'; }, () => prompt('Linkul comparației:', u)); };
  bindCharts();
}
function identity() {
  const yn = (b, w) => b ? `<span class="badge ${w || 'ok'}">da</span>` : '<span class="badge neu">nu</span>';
  const rows = [
    ['CUI', F => `${esc(F.cui)} ${U.cuiValid(F.cui).ok ? '' : '<span class="badge warn">cifră de control greșită</span>'}`],
    ['Nr. Registrul Comerțului', F => esc(F.tva?.regcom || '—')],
    ['Data înregistrării', F => esc(F.tva?.dataInreg || '—')],
    ['Forma juridică / de proprietate', F => esc([F.tva?.fj, F.tva?.fp].filter(Boolean).join(' · ') || '—')],
    ['Adresa', F => esc(F.tva?.adresa || '—')],
    ['Stare la registru (ANAF)', F => esc(F.tva?.stare || '—')],
    ['Cod CAEN (registru / ultimul bilanț)', F => esc([F.tva?.caen, F.caen ? `${F.caen} ${F.denCaen || ''} (bilanț ${F.caenAn})` : ''].filter(Boolean).join(' · ') || '—')],
    ['Organ fiscal competent', F => esc(F.tva?.organ || '—')],
    ['Plătitor de TVA', F => F.tva ? yn(F.tva.tva) + (F.tva.tvaDe ? ` <span class="f">din ${esc(F.tva.tvaDe)}</span>` : '') : '—'],
    ['TVA la încasare / split TVA', F => F.tva ? `${yn(F.tva.tvainc, 'warn')} / ${yn(F.tva.split, 'warn')}` : '—'],
    ['Registrul RO e-Factura', F => F.tva ? yn(F.tva.efact) : '—'],
    ['Inactiv / radiat', F => F.tva ? `${F.tva.inactiv ? `<span class="badge bad">inactiv${F.tva.dataInactivare ? ' din ' + esc(F.tva.dataInactivare) : ''}</span>` : '<span class="badge ok">activ</span>'} ${F.tva.radiat ? `<span class="badge bad">radiat ${esc(F.tva.dataRadiere)}</span>` : ''}` : '<span class="badge warn">negăsit în registrul TVA</span>'],
    ['Bilanțuri publicate în perioadă', F => { const ok = YEARS.filter(an => yearData(F, an)); return `${ok.length} din ${YEARS.length}` + (ok.length < YEARS.length ? ` <span class="f">lipsă: ${YEARS.filter(an => !yearData(F, an)).join(', ')}</span>` : ''); }],
    ['Verificări suplimentare', F => `<a href="#analiza" data-goan="${esc(F.cui)}">analiză completă</a> · <a href="https://mfinante.gov.ro/apps/agenticod.html?pagina=domenii" target="_blank" rel="noopener">MFinanțe</a> · <a href="https://portal.just.ro" target="_blank" rel="noopener">portal.just.ro</a> · <a href="https://www.onrc.ro" target="_blank" rel="noopener">ONRC / BPI</a>`]
  ];
  return `<div class="tscroll"><table class="ratios cmp"><thead><tr><th></th>${FIRMS.map((F, i) => `<th>${nm(F, i)}</th>`).join('')}</tr></thead><tbody>
  ${rows.map(([l, f]) => `<tr><td>${l}</td>${FIRMS.map(F => `<td>${f(F)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="hint">Registrul ANAF interogat la data de ${esc(U.today())}. Starea juridică definitivă (dizolvare, insolvență, administratori, asociați) se confirmă cu certificatul constatator ONRC și Buletinul Procedurilor de Insolvență.</p>`;
}
function compare(an, D) {
  const cols = FIRMS.map(F => { const d = yearData(F, an), p = yearData(F, an - 1); return { F, d, r: derive(d, p) }; });
  const secOk = D && an === D.an;
  const qOf = (F, sk) => { if (!secOk || !sk) return null; const k = secKey(D, F.caen && F.caenAn === an ? F.caen : null); if (!k) return null; const i = D.ratios.indexOf(sk); return i < 0 ? null : (D.d[k][11] || [])[i]; };
  const best = (vals, dir) => { if (!dir) return [null, null]; const v = vals.filter(has); if (v.length < 2) return [null, null]; return dir > 0 ? [Math.max(...v), Math.min(...v)] : [Math.min(...v), Math.max(...v)]; };
  let h = `<div class="tscroll"><table class="ratios cmp"><thead><tr><th>Indicator</th>${cols.map((c, i) => `<th class="num">${nm(c.F, i)}</th>`).join('')}</tr></thead><tbody>
  <tr class="grp"><td colspan="${cols.length + 1}">Indicatori publicați de ANAF pentru ${an}</td></tr>`;
  RAW.forEach(([k, code, lab]) => {
    if (k === 'pr' && !cols.some(c => c.d && c.d.pr)) return;
    h += `<tr><td>${esc(lab.trim())} <span class="f">${code}</span></td>${cols.map(c => `<td class="num">${c.d ? (k === 'sal' ? int(c.d[k]) : lei(c.d[k])) : '<span class="f">nedepus</span>'}</td>`).join('')}</tr>`;
  });
  DER.forEach(([k, lab, f, form, dir, sk]) => {
    if (k === 'g') { h += `<tr class="grp"><td colspan="${cols.length + 1}">${lab}</td></tr>`; return; }
    const vals = cols.map(c => c.r ? c.r[k] : null); const [hi, lo] = best(vals, dir);
    h += `<tr><td>${lab}<div class="f">${esc(form)}</div></td>${cols.map((c, i) => {
      const v = vals[i]; const q = qOf(c.F, sk); const p = q ? pctile(q, v) : null;
      const cls = has(v) && hi != null && v === hi ? ' best' : has(v) && lo != null && v === lo ? ' worst' : '';
      return `<td class="num${cls}">${f(v)}${p ? `<div class="f" title="Poziția în distribuția sectorului CAEN ${esc(c.F.caen)} (${D.an}); mediana ${esc(f(q[2]))}">${p} în CAEN · med. ${f(q[2])}</div>` : ''}</td>`;
    }).join('')}</tr>`;
  });
  h += `</tbody></table></div>
  <p class="hint"><span class="legend-best">verde</span> = cea mai bună valoare din grup, <span class="legend-worst">roșu</span> = cea mai slabă (doar pentru indicatorii cu sens clar). ${secOk ? `Sub valori: percentila firmei în distribuția tuturor firmelor din clasa CAEN proprie (sau diviziunea, dacă clasa are prea puține firme), din situațiile financiare ${D.an}, și mediana sectorului.` : D ? `Poziționarea în sector este disponibilă pentru anul ${D.an} (anul datelor de sector încărcate).` : ''}</p>`;
  return h;
}
function signals() {
  return FIRMS.map((F, i) => {
    const s = checks(F);
    const n = { bad: s.filter(x => x[0] === 'bad').length, warn: s.filter(x => x[0] === 'warn').length };
    return `<div class="panel"><h4 style="margin:0 0 6px">${nm(F, i)} <span class="badge ${n.bad ? 'bad' : n.warn ? 'warn' : 'ok'}">${n.bad ? n.bad + ' semnale grave' : n.warn ? n.warn + ' de verificat' : 'fără semnale'}</span></h4>
    ${s.length ? '<ul class="sig">' + s.sort((a, b) => (b[1] || 9999) - (a[1] || 9999)).map(([c, an, t]) => `<li class="${c}"><strong>${an || 'General'}:</strong> ${esc(t)}</li>`).join('') + '</ul>' : '<p class="hint">Corelațiile disponibile se verifică pentru toți anii încărcați.</p>'}</div>`;
  }).join('');
}
function series() {
  return FIRMS.map((F, i) => {
    const ys = YEARS.filter(an => F.y[an]);
    return `<details class="panel"><summary>${nm(F, i)} — CUI ${esc(F.cui)}</summary><div class="tscroll"><table class="ratios cmp"><thead><tr><th>Indicator</th>${ys.map(an => `<th class="num">${an}</th>`).join('')}<th class="num">CAGR</th></tr></thead><tbody>
    ${RAW.map(([k, code, lab]) => { const v = ys.map(an => yearData(F, an)?.[k]); const f0 = v.find(has), fl = [...v].reverse().find(has); const n = ys.length - 1;
      const cagr = n > 0 && f0 > 0 && fl > 0 && v[0] != null && v[n] != null ? Math.pow(fl / f0, 1 / n) - 1 : null;
      return `<tr><td>${esc(lab.trim())} <span class="f">${code}</span></td>${v.map(x => `<td class="num">${has(x) ? (k === 'sal' ? int(x) : nf0.format(x)) : '—'}</td>`).join('')}<td class="num">${chg(cagr)}</td></tr>`; }).join('')}
    ${DER.filter(d => d[0] !== 'g').map(([k, lab, f]) => `<tr><td>${lab}</td>${ys.map(an => `<td class="num">${f(derive(yearData(F, an), yearData(F, an - 1))?.[k])}</td>`).join('')}<td></td></tr>`).join('')}
    <tr><td>Sursa</td>${ys.map(an => `<td class="num"><a href="${esc(F.y[an].url)}" target="_blank" rel="noopener" title="${F.y[an].at ? 'preluat ' + esc(F.y[an].at) : esc(F.y[an].err || '')}">ANAF</a></td>`).join('')}<td></td></tr>
    </tbody></table></div><p class="hint">Valori în lei (salariați: număr mediu). CAGR = rata medie anuală de creștere între primul și ultimul an al perioadei.</p></details>`;
  }).join('');
}
function method(D) {
  return `<div class="panel method">
  <p><strong>Sursa datelor financiare.</strong> Serviciul web public ANAF <code>webservicesp.anaf.ro/bilant?an=AN&amp;cui=CUI</code>, care redă indicatorii sintetici din situațiile financiare anuale depuse (formularele F10 bilanț și F20 cont de profit și pierdere): 20 de indicatori (I1–I20) pentru societățile care aplică OMFP 1802/2014. Fiecare valoare din pagină are linkul către răspunsul ANAF din care provine (secțiunea 5), iar exportul JSON conține răspunsurile originale, nemodificate, cu momentul preluării.</p>
  <p><strong>Identificare și statut fiscal.</strong> Serviciul ANAF „Registrul TVA” v9 (date generale, înregistrare în scopuri de TVA, TVA la încasare, split TVA, inactivi/reactivați, RO e-Factura), interogat la data afișată.</p>
  <p><strong>Sectorul.</strong> ${D ? `Distribuțiile (P10, P25, mediana, P75, P90) sunt calculate din toate situațiile financiare ${D.an} publicate de Ministerul Finanțelor pe data.gov.ro, pe clase CAEN ${D.rev && D.rev[0] === 3 ? 'Rev.3' : ''}; percentila firmei se estimează prin interpolare liniară între aceste puncte.` : 'Fișierul de sector nu este disponibil.'}</p>
  <p><strong>Limite de care trebuie ținut cont.</strong></p>
  <ul>
    <li>ANAF publică doar indicatori agregați: nu sunt separate datoriile pe termen scurt de cele pe termen lung, nici cheltuielile cu personalul, amortizarea, dobânzile. De aceea lichiditatea este calculată pe datoriile totale (aproximare prudentă), iar indicatori precum EBITDA, CAF sau scorurile Altman/Conan-Holder nu pot fi calculați comparabil — pentru acestea folosiți fila <a href="#analiza">Analiză financiară</a> cu situațiile financiare complete.</li>
    <li>Băncile, IFN-urile, societățile de asigurare, entitățile non-profit și cele care aplică IFRS depun alte formulare; indicatorii lor sunt semnalați ca necomparabili.</li>
    <li>Corelațiile din secțiunea 4 sunt teste aritmetice pe datele publicate; o abatere este un punct de verificat în documentele contabile, nu o constatare.</li>
    <li>Rata implicită a impozitului include impozitul pe profit, impozitul pe veniturile microîntreprinderilor și impozitul minim pe cifra de afaceri, fără a le distinge.</li>
    <li>Pentru acte oficiale se folosesc situațiile financiare depuse și certificatul constatator ONRC; această pagină este un instrument de analiză preliminară.</li>
  </ul>
  <p><strong>Formulele</strong> fiecărui indicator sunt afișate sub denumirea lui, în secțiunea 2.</p></div>`;
}

/* ---------------- grafice (multipli mici, o linie pe firmă) ---------------- */
const CH = [
  ['ca', 'Cifra de afaceri netă', d => d.ca],
  ['rn', 'Rezultat net', (d, r) => r.rn],
  ['cp', 'Capitaluri proprii', d => d.cp],
  ['at', 'Active totale', (d, r) => r.at],
  ['dat', 'Datorii', d => d.dat],
  ['sal', 'Număr mediu de salariați', d => d.sal],
  ['mn', 'Marja netă', (d, r) => r.mn],
  ['sg', 'Solvabilitate generală', (d, r) => r.sg]
];
const compact = (v, k) => {
  if (!has(v)) return '—'; if (k === 'mn') return nf2.format(v * 100) + '%'; if (k === 'sg') return nf2.format(v); if (k === 'sal') return nf0.format(v);
  const a = Math.abs(v); return a >= 1e9 ? nf2.format(v / 1e9) + ' mld.' : a >= 1e6 ? nf2.format(v / 1e6) + ' mil.' : a >= 1e3 ? nf0.format(v / 1e3) + ' mii' : nf0.format(v);
};
let CHD = [];
function charts() {
  if (YEARS.length < 2) return '<p class="hint">Alegeți cel puțin doi ani pentru grafice.</p>';
  CHD = CH.map(([k, t, f]) => ({ k, t, s: FIRMS.map(F => YEARS.map(an => { const d = yearData(F, an); return d ? f(d, derive(d, yearData(F, an - 1))) : null; })) }));
  const W = 360, H = 210, L = 58, R = 12, T = 14, B = 26;
  const x = i => L + (YEARS.length === 1 ? 0 : i * (W - L - R) / (YEARS.length - 1));
  const legend = `<div class="clegend">${FIRMS.map((F, i) => `<span><i style="background:${COLORS[i]}"></i>${esc(F.den || F.cui)}</span>`).join('')}</div>`;
  return legend + '<div class="charts">' + CHD.map((c, ci) => {
    const all = c.s.flat().filter(has); if (!all.length) return '';
    let lo = Math.min(0, ...all), hi = Math.max(0, ...all); if (hi === lo) hi = lo + 1;
    const raw = (hi - lo) / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    const y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const ticks = []; for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Math.abs(t) < step / 1e6 ? 0 : t);
    const lines = c.s.map((s, fi) => {
      let path = '', pen = false; s.forEach((v, i) => { if (has(v)) { path += (pen ? 'L' : 'M') + x(i).toFixed(1) + ',' + y(v).toFixed(1); pen = true; } else pen = false; });
      return `<path d="${path}" fill="none" stroke="${COLORS[fi]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` +
        s.map((v, i) => has(v) ? `<circle cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4" fill="${COLORS[fi]}" stroke="#fff" stroke-width="2"/>` : '').join('');
    }).join('');
    return `<figure class="chart" data-ci="${ci}"><figcaption>${c.t}</figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.t)} ${YEARS[0]}–${YEARS[YEARS.length - 1]}">
      ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" stroke="#e8ebef"/><text x="${L - 6}" y="${(y(t) + 4).toFixed(1)}" text-anchor="end">${compact(t, c.k)}</text>`).join('')}
      ${lo < 0 ? `<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#9aa5b1"/>` : ''}
      ${YEARS.map((an, i) => (YEARS.length <= 8 || i % 2 === 0 || i === YEARS.length - 1) ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${an}</text>` : '').join('')}
      <line class="xh" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="#5d6b7a" stroke-dasharray="3 3" visibility="hidden"/>
      ${lines}
      <rect class="hit" x="${L - 10}" y="0" width="${W - L - R + 20}" height="${H}" fill="transparent"/>
    </svg><div class="tip" hidden></div></figure>`;
  }).join('') + '</div><p class="hint">Treceți cu mouse-ul peste un grafic pentru valorile exacte ale fiecărei firme. Golurile din linii sunt anii fără bilanț publicat. Valorile complete sunt în tabelele din secțiunile 2 și 5.</p>';
}
function bindCharts() {
  $$('#cmpOut .chart').forEach(fig => {
    const c = CHD[+fig.dataset.ci], svg = fig.querySelector('svg'), tip = fig.querySelector('.tip'), xh = svg.querySelector('.xh');
    const W = 360, L = 58, R = 12;
    const move = e => {
      const b = svg.getBoundingClientRect(); const px = (e.clientX - b.left) / b.width * W;
      const i = Math.max(0, Math.min(YEARS.length - 1, Math.round((px - L) / ((W - L - R) / Math.max(1, YEARS.length - 1)))));
      const xi = L + i * (W - L - R) / Math.max(1, YEARS.length - 1);
      xh.setAttribute('x1', xi); xh.setAttribute('x2', xi); xh.setAttribute('visibility', 'visible');
      tip.innerHTML = `<strong>${YEARS[i]}</strong>` + FIRMS.map((F, fi) => `<div><i style="background:${COLORS[fi]}"></i>${esc((F.den || F.cui).slice(0, 24))}: <b>${['mn', 'sg', 'sal'].includes(c.k) ? compact(c.s[fi][i], c.k) : has(c.s[fi][i]) ? compact(c.s[fi][i], c.k) + ' lei' : 'nedepus'}</b></div>`).join('');
      tip.hidden = false; const left = xi / W * b.width; tip.style.left = (left > b.width / 2 ? Math.max(0, left - 262) : left + 12) + 'px';
    };
    svg.addEventListener('mousemove', move); svg.addEventListener('mouseleave', () => { tip.hidden = true; xh.setAttribute('visibility', 'hidden'); });
  });
}

/* ---------------- exporturi ---------------- */
const q = x => '"' + String(x ?? '').replace(/"/g, '""') + '"';
const numCsv = v => has(v) ? String(Math.round(v * 1e6) / 1e6).replace('.', ',') : '';
function download(name, text, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([type.includes('csv') ? '\uFEFF' + text : text], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
function csvLong() {
  const h = ['CUI', 'Denumire', 'An', 'Cod indicator ANAF', 'Indicator (denumire ANAF)', 'Valoare', 'CAEN bilant', 'Sursa (URL)', 'Preluat la'];
  const rows = [h.join(';')];
  FIRMS.forEach(F => YEARS.forEach(an => { const Y = F.y[an]; if (!Y || !Y.ok) return;
    (Y.raw.i || []).forEach(it => rows.push([F.cui, F.den, an, it.indicator, String(it.val_den_indicator || '').trim(), numCsv(+it.val_indicator), Y.raw.caen, Y.url, Y.at].map(q).join(';'))); }));
  download(`comparatie-anaf-date-brute-${U.today()}.csv`, rows.join('\r\n'), 'text/csv;charset=utf-8');
}
function csvWide(an, D) {
  const rows = [['Indicator', 'Formula', ...FIRMS.map(F => `${F.den} (CUI ${F.cui})`)].map(q).join(';')];
  RAW.forEach(([k, code, lab]) => rows.push([`${lab.trim()} (${code})`, 'ANAF', ...FIRMS.map(F => numCsv(yearData(F, an)?.[k]))].map(q).join(';')));
  DER.filter(d => d[0] !== 'g').forEach(([k, lab, f, form]) => rows.push([lab, form, ...FIRMS.map(F => numCsv(derive(yearData(F, an), yearData(F, an - 1))?.[k]))].map(q).join(';')));
  rows.push(''); rows.push(q(`Exercitiul financiar ${an}. Sursa: webservicesp.anaf.ro/bilant. Procentele sunt exprimate ca fractii (0,05 = 5%). Generat ${new Date().toISOString()}.`));
  download(`comparatie-firme-${an}-${U.today()}.csv`, rows.join('\r\n'), 'text/csv;charset=utf-8');
}
function jsonRaw() {
  const o = { generat: new Date().toISOString(), pagina: location.href, sursa: 'Servicii web publice ANAF: bilant (webservicesp.anaf.ro/bilant) si Registrul TVA v9',
    firme: FIRMS.map(F => ({ cui: F.cui, denumire: F.den, registru_tva: F.tvaRaw || null,
      bilanturi: Object.fromEntries(Object.entries(F.y).map(([an, Y]) => [an, { url: Y.url, preluat_la: Y.at || null, eroare: Y.err || null, raspuns_anaf: Y.raw || null }])) })) };
  download(`comparatie-anaf-${U.today()}.json`, JSON.stringify(o, null, 2), 'application/json');
}

/* ---------------- link partajabil: #compara?c=CUI1,CUI2&ani=2021-2025 ---------------- */
function fromHash() {
  const m = location.hash.match(/^#compara\?(.*)$/); if (!m) return;
  const p = new URLSearchParams(m[1]);
  const cs = (p.get('c') || '').split(',').map(x => U.cleanCui(x)).filter(x => /^\d{2,10}$/.test(x)).slice(0, MAX);
  const an = (p.get('ani') || '').match(/^(\d{4})-(\d{4})$/);
  if (an) { yFrom.value = an[1]; yTo.value = an[2]; }
  hist().forEach(h => { NAMES[h.cui] = NAMES[h.cui] || h.den; });
  if (cs.length) { SEL = cs; chips(); load(); }
}
hist().forEach(h => { NAMES[h.cui] = h.den; });
chips();
// navigarea din app.js afișează fila după id; un hash cu parametri trebuie redirecționat către fila „compara”
if (/^#compara\?/.test(location.hash)) { $$('.tab').forEach(s => s.hidden = s.id !== 'compara'); $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.tab === 'compara')); }
fromHash();
window.addEventListener('hashchange', () => { if (/^#compara\?/.test(location.hash)) { $$('.tab').forEach(s => s.hidden = s.id !== 'compara'); } });
window.AE_compare = { add, load };
})();
/* la tipărire se deschid seriile multianuale, ca să apară în PDF */
window.addEventListener('beforeprint', () => document.querySelectorAll('#compara details').forEach(d => { d.dataset.wasOpen = d.open ? '1' : ''; d.open = true; }));
window.addEventListener('afterprint', () => document.querySelectorAll('#compara details').forEach(d => { d.open = !!d.dataset.wasOpen; }));
