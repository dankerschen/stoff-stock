// The user interface. Screens are described by SCHEMA below; one generic list and one
// generic form handle every kind of record.
import { num, fmt, fabricTotals, progress } from './core.js';
import * as store from './store.js';
import * as sync from './sync.js';
import { MEASUREMENTS, figure } from './measure.js';

const $ = sel => document.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const attr = esc;

// ---------- What each kind of record contains ----------
const f = (key, label, kind = 'text', extra = {}) => ({ key, label, kind, ...extra });
const BOUGHT = [f('storage', 'Storage place'), f('boughtFrom', 'Bought from'), f('boughtOn', 'Bought on', 'date'), f('price', 'Price (€)', 'number')];
const NOTES = f('notes', 'Notes', 'textarea');
const PHOTOS = f('photos', 'Photos', 'photos');
const CATEGORIES = ['Top', 'Jacket / coat', 'Trousers', 'Skirt', 'Dress', 'Baby / kids', 'Bag', 'Accessory', 'Home', 'Other'];
const STATUSES = ['To sew', 'In progress', 'Finished'];

const SCHEMA = {
  fabric: { one: 'fabric', title: 'Fabrics', stock: true, fields: [
    PHOTOS, f('name', 'Name', 'text', { required: true }),
    f('fabricType', 'Type', 'text', { options: ['Jersey', 'Woven cotton', 'Jacquard', 'Sweat', 'French terry', 'Denim', 'Linen', 'Viscose', 'Fleece', 'Wool', 'Canvas', 'Oilcloth'] }),
    f('composition', 'Composition'), f('length', 'Length (m)', 'number'), f('width', 'Width (cm)', 'number'),
    f('colour', 'Colour'), ...BOUGHT, f('care', 'Care instructions', 'textarea'), NOTES] },
  haberdashery: { one: 'item', title: 'Haberdashery', stock: true, fields: [
    PHOTOS, f('name', 'Name', 'text', { required: true }),
    f('kind', 'Type', 'text', { options: ['Button', 'Zip', 'Thread', 'Elastic', 'Ribbon', 'Bias binding', 'Cord', 'Snap fastener', 'Interfacing'] }),
    f('length', 'Length', 'measure'), f('width', 'Width', 'measure'), f('diameter', 'Diameter', 'measure', { unit: 'mm' }),
    f('quantity', 'Quantity', 'number'), f('colour', 'Colour'), ...BOUGHT, NOTES] },
  pattern: { one: 'pattern', title: 'Patterns', stock: true, fields: [
    PHOTOS, f('name', 'Name', 'text', { required: true }), f('designer', 'Designer'),
    f('category', 'Category', 'select', { options: CATEGORIES }), f('sizes', 'Sizes'),
    f('link', 'Cloud link (iCloud, Dropbox, OneDrive)', 'url'), NOTES] },
  file: { one: 'file', title: 'Files', stock: true, fields: [
    PHOTOS, f('name', 'Name', 'text', { required: true }),
    f('kind', 'Kind', 'select', { options: ['Embroidery', 'Plotter', 'Appliqué', 'Other'] }),
    f('format', 'File format'), f('link', 'Cloud link', 'url'), NOTES] },
  project: { one: 'project', title: 'Projects', fields: [
    PHOTOS, f('name', 'Name', 'text', { required: true }),
    f('status', 'Status', 'select', { options: STATUSES, default: 'To sew' }),
    f('category', 'Category', 'select', { options: CATEGORIES }),
    f('person', 'Sewing for', 'ref', { to: 'person' }),
    f('start', 'Started on', 'date'), f('deadline', 'Finish by', 'date'),
    f('tasks', 'Tasks', 'tasks'),
    f('patterns', 'Patterns', 'links', { to: 'pattern' }), f('fabrics', 'Fabrics', 'links', { to: 'fabric' }),
    f('haberdashery', 'Haberdashery', 'links', { to: 'haberdashery' }), f('files', 'Files', 'links', { to: 'file' }),
    f('shopping', 'Shopping lists', 'links', { to: 'shopping' }), f('materials', 'Material lists', 'links', { to: 'material' }),
    NOTES] },
  person: { one: 'person', title: 'Measurements', fields: [f('name', 'Name', 'text', { required: true }), f('m', 'Measurements (cm)', 'body'), NOTES] },
  shopping: { one: 'shopping list', title: 'Shopping', fields: [f('name', 'Title', 'text', { required: true }), f('rows', 'Items', 'rows', { check: true }), NOTES] },
  material: { one: 'material list', title: 'Materials', fields: [f('name', 'Title', 'text', { required: true }), f('rows', 'Material needed', 'rows'), NOTES] },
  note: { one: 'note', title: 'Notes', fields: [f('name', 'Title', 'text', { required: true }), f('text', 'Text', 'textarea', { rows: 10 })] },
};

const TABS = {
  fabrics: { label: 'Fabrics', types: ['fabric'] },
  other: { label: 'Other', types: ['haberdashery', 'pattern', 'file'] },
  projects: { label: 'Projects', types: ['project'] },
  notes: { label: 'Notes', types: ['person', 'shopping', 'material', 'note'] },
  settings: { label: 'Backup', types: [] },
};

// ---------- State ----------
const view = { tab: 'fabrics', type: { fabrics: 'fabric', other: 'haberdashery', projects: 'project', notes: 'person' }, folder: null, archive: false, query: '', status: '', kind: '' };
let edit = null;   // { type, draft, newPhotos: Map, dropPhotos: Set, touched }

// ---------- Lists ----------
const byName = (a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base', numeric: true });
const folderOf = r => (r.folderId && store.get(r.folderId)) ? r.folderId : null;   // deleted folder → top level
const thumbOf = r => r.photos?.map(id => store.get(id)).find(Boolean)?.data;

function subtitle(type, r) {
  const join = (...a) => a.filter(Boolean).join(', ');
  const size = k => num(r[k]) != null ? `${fmt(num(r[k]))} ${r[k + 'Unit'] || (k === 'diameter' ? 'mm' : 'cm')}` : '';
  switch (type) {
    case 'fabric': return join(r.fabricType, r.composition, num(r.length) != null && `${fmt(num(r.length))} m`, num(r.width) != null && `${fmt(num(r.width))} cm wide`);
    case 'haberdashery': return join(r.kind, r.colour, size('length'), size('diameter') && '⌀ ' + size('diameter'), num(r.quantity) != null && `×${fmt(num(r.quantity))}`);
    case 'pattern': return join(r.designer, r.category, r.sizes);
    case 'file': return join(r.kind, r.format);
    case 'project': {
      const p = progress(r.tasks);
      return join(r.status, p != null && `${p}%`, r.deadline && `due ${date(r.deadline)}`, store.get(r.person)?.name);
    }
    case 'person': return `${Object.values(r.m || {}).filter(v => String(v).trim()).length} measurements`;
    case 'shopping': { const rows = r.rows || []; return `${rows.filter(x => !x.done).length} to buy`; }
    case 'material': return `${(r.rows || []).length} item${(r.rows || []).length === 1 ? '' : 's'}`;
    default: return (r.text || '').split('\n')[0];
  }
}
const date = s => { const d = new Date(s + 'T00:00'); return isNaN(d) ? s : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };

// ---------- Fabric swatches ----------
// Stand-in cloth for a fabric without a photo, chosen by its type (first match wins).
const ART = ['french terry', 'jersey', 'jacquard', 'sweat', 'denim', 'linen', 'viscose', 'fleece', 'wool', 'canvas', 'oilcloth', 'woven cotton', 'cotton'];
function artFor(fabricType) {
  const t = String(fabricType || '').toLowerCase(), hit = ART.find(a => t.includes(a));
  return `art/${hit === 'cotton' ? 'woven-cotton' : hit ? hit.replace(' ', '-') : 'fabric'}.jpg`;
}

/** Edges cut with pinking shears, as a CSS polygon. */
function pinked(teeth = 13, depth = 3.2) {
  const along = Array.from({ length: teeth * 2 + 1 }, (_, i) => [i * 100 / (teeth * 2), i % 2 ? 0 : depth]);
  const fit = v => (depth + v * (100 - 2 * depth) / 100).toFixed(2);
  const pts = [
    ...along.map(([a, d]) => [fit(a), d]), ...along.map(([a, d]) => [100 - d, fit(a)]),
    ...along.map(([a, d]) => [fit(100 - a), 100 - d]), ...along.map(([a, d]) => [d, fit(100 - a)]),
  ];
  return `polygon(${pts.map(([x, y]) => `${x}% ${y}%`).join(',')})`;
}

/** A measuring tape showing how much is left. The full tile is 3 m. */
function tape(r) {
  const l = num(r.length);
  if (l == null) return '<span class="tape unknown">no length yet</span>';
  return `<span class="tape" style="--left:${Math.max(0, Math.min(100, l / 3 * 100)).toFixed(1)}%"><b>${fmt(l)} m</b></span>`;
}

function swatch(r) {
  const own = thumbOf(r), w = num(r.width);
  return `<li><button class="swatch" data-act="open" data-id="${attr(r.id)}">
    <span class="cut"><img src="${attr(own || artFor(r.fabricType))}" alt="" loading="lazy"></span>
    ${tape(r)}
    <b>${esc(r.name || 'Untitled')}</b>
    <small>${esc([r.fabricType, w != null && `${fmt(w)} cm wide`].filter(Boolean).join(', '))}</small></button></li>`;
}

function empty(type, plain) {
  if (plain) return `<p class="empty">${plain}</p>`;
  const s = SCHEMA[type];
  return `<div class="empty"><img src="art/${type === 'fabric' ? 'empty-stash' : 'empty-bits'}.jpg" alt="">
    <p>No ${esc(s.title.toLowerCase())} saved yet.</p>
    <button class="primary" data-act="new">Add ${esc(s.one === 'item' ? 'an item' : 'a ' + s.one)}</button></div>`;
}

function row(type, r) {
  const t = thumbOf(r);
  return `<li><button class="row" data-act="open" data-id="${attr(r.id)}">
    ${t ? `<img src="${attr(t)}" alt="">` : `<span class="dot">${esc((r.name || '?')[0].toUpperCase())}</span>`}
    <span class="txt"><b>${esc(r.name || 'Untitled')}</b><small>${esc(subtitle(type, r))}</small></span><span class="chev">›</span></button></li>`;
}

const searchText = r => Object.entries(r).filter(([k]) => !['id', 'photos', 'type'].includes(k))
  .map(([, v]) => typeof v === 'string' ? v : '').join(' ').toLowerCase();

function listScreen() {
  const tab = view.tab, type = view.type[tab], s = SCHEMA[type];
  const types = TABS[tab].types;
  const seg = types.length > 1 ? `<nav class="seg">${types.map(t => `<button data-act="type" data-type="${t}" class="${t === type ? 'on' : ''}">${SCHEMA[t].title}</button>`).join('')}</nav>` : '';
  const folder = s.stock && view.folder ? store.get(view.folder) : null;
  if (view.folder && !folder) view.folder = null;
  const title = folder ? folder.name : s.title;

  let kinds = '';
  if (type === 'fabric') {
    const present = [...new Set(store.all('fabric').filter(r => !!r.archived === view.archive).map(r => (r.fabricType || '').trim()).filter(Boolean))].sort();
    if (view.kind && !present.includes(view.kind)) view.kind = '';
    if (present.length > 1) kinds = `<div class="chips kinds" aria-label="Filter by type">${['', ...present].map(k =>
      `<button data-act="kind" data-kind="${attr(k)}" class="${view.kind === k ? 'on' : ''}">${esc(k || 'All types')}</button>`).join('')}</div>`;
  }

  let tools = `<input type="search" id="q" placeholder="Search ${attr(s.title.toLowerCase())}" value="${attr(view.query)}" autocomplete="off">`;
  if (s.stock) tools += `<div class="chips">
      ${folder ? `<button data-act="folder" data-id="">‹ All</button><button data-act="renamefolder">Rename</button><button data-act="delfolder">Delete folder</button>`
               : `<button data-act="newfolder">＋ Folder</button>`}
      <button data-act="archive" class="${view.archive ? 'on' : ''}">Archive</button></div>`;
  if (type === 'project') tools += `<div class="chips">${['', ...STATUSES].map(x => `<button data-act="status" data-status="${x}" class="${view.status === x ? 'on' : ''}">${x || 'All'}</button>`).join('')}</div>`;

  return `<header><h1>${esc(title)}</h1><button class="add" data-act="new" aria-label="Add ${attr(s.one)}">＋</button></header>
    <main>${seg}${tools}${kinds}<div id="results">${results()}</div></main>`;
}

function results() {
  const type = view.type[view.tab], s = SCHEMA[type], q = view.query.trim().toLowerCase();
  let items = store.all(type).sort(byName), folders = '';
  const kind = type === 'fabric' ? view.kind : '';
  const ofKind = r => !kind || (r.fabricType || '').trim() === kind;
  if (s.stock) {
    items = items.filter(r => !!r.archived === view.archive);
    if (!q && !kind && !view.archive) {
      if (!view.folder) {
        folders = store.all('folder').filter(x => x.stock === type).sort(byName).map(x => {
          const inside = items.filter(r => folderOf(r) === x.id);
          return `<li><button class="row" data-act="folder" data-id="${attr(x.id)}"><span class="dot">▤</span>
            <span class="txt"><b>${esc(x.name)}</b><small>${inside.length} item${inside.length === 1 ? '' : 's'}${type === 'fabric' && inside.length ? ', ' + totals(inside) : ''}</small></span><span class="chev">›</span></button></li>`;
        }).join('');
      }
    }
    // Inside a folder, search and type stay inside it. At the top level they look everywhere.
    if (view.folder) items = items.filter(r => folderOf(r) === view.folder);
    else if (!q && !kind && !view.archive) items = items.filter(r => !folderOf(r));
  }
  items = items.filter(ofKind);
  if (type === 'project' && view.status) items = items.filter(r => r.status === view.status);
  if (q) items = items.filter(r => searchText(r).includes(q));
  if (!folders && !items.length) return empty(type,
    q || kind ? 'Nothing found.' : view.archive ? 'The archive is empty.' : view.status ? 'No project with this status.' : view.folder ? 'This folder is empty. Tap + to add to it.' : '');
  // Totals cover everything shown, including what sits inside folders.
  const counted = type === 'fabric' ? store.all('fabric').filter(r => !!r.archived === view.archive && ofKind(r) && (!view.folder || folderOf(r) === view.folder) && (!q || searchText(r).includes(q))) : [];
  const stash = counted.length ? `<p class="stash">${totals(counted)} <span>in ${counted.length} fabric${counted.length === 1 ? '' : 's'}</span></p>` : '';
  const main = !items.length ? '' : type === 'fabric' ? `<ul class="swatches">${items.map(swatch).join('')}</ul>`
    : `<ul class="list">${items.map(r => row(type, r)).join('')}</ul>`;
  return `${stash}${folders ? `<ul class="list folders">${folders}</ul>` : ''}${main}`;
}
function totals(items) {
  const t = fabricTotals(items);
  return `${t.partial ? 'at least ' : ''}<b>${fmt(t.m)} m</b>, ${fmt(t.m2)} m²`;
}

// ---------- Form ----------
function openForm(type, id) {
  const old = id && store.get(id);
  const draft = old ? structuredClone(old) : { id: store.newId(), type };
  if (!old) {
    for (const x of SCHEMA[type].fields) if (x.default) draft[x.key] = x.default;
    if (SCHEMA[type].stock && view.folder) draft.folderId = view.folder;
  }
  edit = { type, draft, isNew: !old, newPhotos: new Map(), dropPhotos: new Set(), touched: false };
  render();
  scrollTo(0, 0);
}

function field(x) {
  const d = edit.draft, v = d[x.key] ?? '', id = 'f-' + x.key;
  const wrap = inner => `<div class="field"><label for="${id}">${esc(x.label)}</label>${inner}</div>`;
  const group = inner => `<fieldset><legend>${esc(x.label)}</legend>${inner}</fieldset>`;
  switch (x.kind) {
    case 'textarea': return wrap(`<textarea id="${id}" data-key="${x.key}" rows="${x.rows || 3}">${esc(v)}</textarea>`);
    case 'number': return wrap(`<input id="${id}" data-key="${x.key}" inputmode="decimal" value="${attr(v)}">`);
    case 'date': return wrap(`<input id="${id}" data-key="${x.key}" type="date" value="${attr(v)}">`);
    case 'measure': {
      const unit = d[x.key + 'Unit'] || x.unit || 'cm';
      return wrap(`<div class="pair"><input id="${id}" data-key="${x.key}" inputmode="decimal" value="${attr(v)}">
        <select data-key="${x.key}Unit" aria-label="${attr(x.label)} unit">${['mm', 'cm', 'm'].map(u => `<option ${u === unit ? 'selected' : ''}>${u}</option>`).join('')}</select></div>`);
    }
    case 'url': return wrap(`<input id="${id}" data-key="${x.key}" type="url" value="${attr(v)}" placeholder="https://">${/^https?:\/\//i.test(v) ? `<a href="${attr(v)}" target="_blank" rel="noopener">Open link</a>` : ''}`);
    case 'select': return wrap(`<select id="${id}" data-key="${x.key}">${x.default ? '' : '<option value="">–</option>'}${x.options.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`);
    case 'ref': return wrap(`<select id="${id}" data-key="${x.key}"><option value="">–</option>${store.all(x.to).sort(byName).map(r => `<option value="${attr(r.id)}" ${r.id === v ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select>`);
    case 'links': {
      const items = store.all(x.to).sort(byName), chosen = new Set(d[x.key] || []);
      const picked = items.filter(r => chosen.has(r.id));
      if (!items.length) return group(`<p class="hint">No ${esc(SCHEMA[x.to].title.toLowerCase())} saved yet.</p>`);
      return group(`${picked.map(r => `<span class="tag">${esc(r.name)}</span>`).join('')}
        <details data-links="${x.key}"><summary>Choose</summary>${items.map(r => `<label class="check"><input type="checkbox" data-link="${x.key}" value="${attr(r.id)}" ${chosen.has(r.id) ? 'checked' : ''}> ${esc(r.name)}</label>`).join('')}</details>`);
    }
    case 'photos': {
      const ids = (d.photos || []).filter(p => edit.newPhotos.has(p) || store.get(p));
      return group(`<div class="photos">${ids.map(p => `<figure><img src="${attr(edit.newPhotos.get(p) || store.get(p).data)}" alt="Photo"><button type="button" data-act="dropphoto" data-id="${attr(p)}" aria-label="Remove photo">✕</button></figure>`).join('')}
        <label class="addphoto">＋<input type="file" id="photo" accept="image/*" multiple hidden></label></div>`);
    }
    case 'tasks': {
      const tasks = d.tasks || [], p = progress(tasks);
      return group(`${p != null ? `<progress max="100" value="${p}"></progress><p class="hint">${p}% done</p>` : ''}
        ${tasks.map((t, i) => `<div class="line"><input type="checkbox" data-task="${i}" data-prop="done" ${t.done ? 'checked' : ''} aria-label="Done">
          <input data-task="${i}" data-prop="text" value="${attr(t.text)}" aria-label="Task" placeholder="Task">
          <button type="button" data-act="taskup" data-i="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button>
          <button type="button" data-act="taskdel" data-i="${i}" aria-label="Delete task">✕</button></div>`).join('')}
        <button type="button" data-act="taskadd">＋ Add task</button>`);
    }
    case 'rows': {
      const rows = d.rows || [];
      return group(`${rows.map((r, i) => `<div class="item">
          <div class="line">${x.check ? `<input type="checkbox" data-row="${i}" data-prop="done" ${r.done ? 'checked' : ''} aria-label="Bought">` : ''}
            <input class="qty" data-row="${i}" data-prop="qty" inputmode="decimal" value="${attr(r.qty)}" placeholder="Qty" aria-label="Quantity">
            <select data-row="${i}" data-prop="unit" aria-label="Unit">${['m', 'cm', 'pcs'].map(u => `<option ${u === r.unit ? 'selected' : ''}>${u}</option>`).join('')}</select>
            <input data-row="${i}" data-prop="article" value="${attr(r.article)}" placeholder="Article" aria-label="Article">
            <button type="button" data-act="rowdel" data-i="${i}" aria-label="Delete item">✕</button></div>
          <input data-row="${i}" data-prop="props" value="${attr(r.props)}" placeholder="Details (colour, width …)" aria-label="Details"></div>`).join('')}
        <button type="button" data-act="rowadd">＋ Add item</button>`);
    }
    case 'body': return group(MEASUREMENTS.map(([key, label, how, spec]) => `<div class="measure">
        <label for="m-${key}">${label}</label><input id="m-${key}" data-body="${key}" inputmode="decimal" value="${attr(d.m?.[key])}">
        <button type="button" data-act="help" data-key="${key}" aria-label="How to measure ${attr(label)}">?</button></div>`).join(''));
    default: return wrap(`<input id="${id}" data-key="${x.key}" value="${attr(v)}" ${x.options ? `list="${id}-list"` : ''} autocomplete="off">
      ${x.options ? `<datalist id="${id}-list">${x.options.map(o => `<option value="${attr(o)}">`).join('')}</datalist>` : ''}`);
  }
}

function formScreen() {
  const s = SCHEMA[edit.type], d = edit.draft;
  let extra = '';
  if (s.stock) {
    const folders = store.all('folder').filter(x => x.stock === edit.type).sort(byName);
    extra = `<div class="field"><label for="f-folderId">Folder</label><select id="f-folderId" data-key="folderId"><option value="">–</option>${folders.map(x => `<option value="${attr(x.id)}" ${d.folderId === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <label class="check"><input type="checkbox" data-key="archived" ${d.archived ? 'checked' : ''}> Archived</label>`;
  }
  return `<header><button data-act="back">‹ Back</button><h1>${edit.isNew ? 'New ' + esc(s.one) : esc(d.name || s.one)}</h1><button data-act="save" class="primary">Save</button></header>
    <main><form id="form" novalidate>${s.fields.map(field).join('')}${extra}
    ${edit.isNew ? '' : `<button type="button" class="danger" data-act="delete">Delete ${esc(s.one)}</button>`}</form></main>`;
}

/** Re-draw the form without losing the scroll position. */
function redraw() {
  const y = scrollY, open = [...document.querySelectorAll('details[open]')].map(e => e.dataset.links);
  render();
  for (const key of open) { const e = document.querySelector(`details[data-links="${key}"]`); if (e) e.open = true; }
  scrollTo(0, y);
}

async function saveForm() {
  const d = edit.draft;
  if (!String(d.name || '').trim()) { alert('Please enter a name first.'); $('#f-name')?.focus(); return; }
  d.name = d.name.trim();
  if (d.tasks) d.tasks = d.tasks.filter(t => t.text.trim());
  if (d.rows) d.rows = d.rows.filter(r => r.article?.trim() || r.qty?.trim() || r.props?.trim());
  const photos = [...edit.newPhotos].filter(([id]) => d.photos.includes(id)).map(([id, data]) => ({ id, type: 'photo', data }));
  try { await store.save([...photos, d], [...edit.dropPhotos]); }
  catch (e) { alert('Saving failed: ' + e.message); return; }
  edit = null;
  render();
}

// ---------- Photos ----------
/** Shrink to fit one cloud document (limit about 1 MB). */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let max = 1200, quality = 0.78, data;
    do {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      data = c.toDataURL('image/jpeg', quality);
      max = Math.round(max * 0.85); quality -= 0.05;
    } while (data.length > 400000 && max > 300);
    return data;
  } finally { URL.revokeObjectURL(url); }
}

// ---------- Backup screen ----------
function cloudStatus() {
  const s = sync.state;
  const last = s.lastSync ? new Date(s.lastSync).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'never';
  const waiting = store.dirty().length;
  return `<p>${s.status === 'syncing' ? 'Syncing…' : s.status === 'offline' ? 'Offline. Will sync when you are back online.' : `Last sync: ${esc(last)}`}
    ${waiting && s.status !== 'syncing' ? `<br>${waiting} change(s) not uploaded yet.` : ''}</p>
    ${s.error ? `<p class="error">${esc(s.error)}</p>` : ''}`;
}

function settingsScreen() {
  const s = sync.state;
  let cloud;
  if (s.status === 'off') cloud = `<p>Cloud backup is not set up yet. See README.md, “Turn on login and sync”.</p>`;
  else if (!s.available) cloud = `<p class="${s.error ? 'error' : ''}">${esc(s.error || 'Loading…')}</p>`;
  else if (s.user) cloud = `<p>Signed in as <b>${esc(s.user.email)}</b></p><div id="cloud">${cloudStatus()}</div>
      <button data-act="syncnow" class="primary">Sync now</button><button data-act="signout">Sign out</button>`;
  else cloud = `<form id="login"><button type="button" data-act="google">Sign in with Google</button>
      <p>Or use an e-mail address and password:</p><div class="field"><label for="email">E-mail</label><input id="email" type="email" autocomplete="username" required></div>
      <div class="field"><label for="password">Password</label><input id="password" type="password" autocomplete="current-password" required minlength="8"></div>
      <p class="error" id="loginerror"></p>
      <button class="primary" type="submit">Sign in</button><button type="button" data-act="signup">Create account</button>
      <button type="button" class="link" data-act="reset">Forgot password?</button></form>`;
  return `<header><h1>Backup</h1></header><main>
    <section><h2>Account and sync</h2>${cloud}</section>
    <section><h2>Backup file</h2><p>Save everything, photos included, to a file (for example in iCloud Drive).</p>
      <button data-act="export">Save backup file</button>
      <label class="button">Restore from file<input type="file" id="import" accept=".json,application/json" hidden></label></section>
    <section><h2>This device</h2><p>${store.count()} saved entries.</p>
      <button class="danger" data-act="erase">Erase data on this device</button></section></main>`;
}

async function exportBackup() {
  const name = `stoff-stock-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(store.exportData())], name, { type: 'application/json' });
  // On iPhone the share sheet offers "Save to Files"; elsewhere download directly.
  if (navigator.maxTouchPoints > 1 && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

async function login(action) {
  const email = $('#email').value.trim(), password = $('#password').value, out = $('#loginerror');
  const messages = {
    'auth/invalid-credential': 'E-mail or password is wrong.', 'auth/email-already-in-use': 'This e-mail already has an account.',
    'auth/weak-password': 'Use at least 8 characters.', 'auth/invalid-email': 'That e-mail address is not valid.',
    'auth/missing-email': 'Enter your e-mail address first.',
    'auth/popup-blocked': 'The Google window was blocked. Tap the button again, or use e-mail and password.',
    'auth/operation-not-allowed': 'This sign-in method is not switched on in Firebase.',
    'auth/admin-restricted-operation': 'New accounts are switched off in Firebase.', 'auth/network-request-failed': 'No connection.',
  };
  out.textContent = '';
  try {
    if (action === 'reset') {
      if (!email) throw { code: 'auth/missing-email' };
      await sync.resetPassword(email);
      out.textContent = 'If that account exists, a reset e-mail is on its way.';
    } else if (action === 'signup') {
      if (password.length < 8) throw { code: 'auth/weak-password' };
      await sync.signUp(email, password);
    } else if (action === 'google') await sync.signInGoogle();
    else await sync.signIn(email, password);
  } catch (e) {
    if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') out.textContent = messages[e.code] || e.message;
  }
}

// ---------- Drawing and events ----------
const ICONS = {
  fabrics: '<path d="M5 6h12a3 3 0 0 1 3 3v9H8a3 3 0 0 1-3-3z"/><path d="M8 6v12M11 10h6M11 14h6"/>',
  other: '<circle cx="12" cy="12" r="8"/><path d="M9.5 9.5h.01M14.5 9.5h.01M9.5 14.5h.01M14.5 14.5h.01"/>',
  projects: '<circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.5 8.8 20 17M8.5 15.2 20 7"/>',
  notes: '<path d="M3 8h18v8H3z"/><path d="M7 8v4M11 8v3M15 8v4M19 8v3"/>',
  settings: '<path d="M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.7 1A3.5 3.5 0 0 1 17 18z"/>',
};

function render() {
  document.body.classList.toggle('mat', !edit && view.tab === 'fabrics');
  $('#screen').innerHTML = edit ? formScreen() : view.tab === 'settings' ? settingsScreen() : listScreen();
  $('#tabs').hidden = !!edit;
  $('#tabs').innerHTML = Object.entries(TABS).map(([k, t]) => `<button data-act="tab" data-tab="${k}" class="${k === view.tab ? 'on' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>${t.label}</button>`).join('');
}

const actions = {
  kind: b => { view.kind = b.dataset.kind; render(); },
  tab: b => { view.kind = ''; view.tab = b.dataset.tab; view.folder = null; view.query = ''; view.archive = false; render(); scrollTo(0, 0); },
  type: b => { view.kind = ''; view.type[view.tab] = b.dataset.type; view.folder = null; view.query = ''; view.archive = false; render(); },
  new: () => openForm(view.type[view.tab]),
  open: b => openForm(view.type[view.tab], b.dataset.id),
  back: () => { if (!edit.touched || confirm('Discard your changes?')) { edit = null; render(); } },
  save: saveForm,
  delete: async () => {
    if (!confirm(`Delete “${edit.draft.name}”? This cannot be undone.`)) return;
    await store.save([], [edit.draft.id, ...(store.get(edit.draft.id)?.photos || [])]);
    edit = null; render();
  },
  folder: b => { view.folder = b.dataset.id || null; view.query = ''; render(); },
  newfolder: async () => {
    const name = prompt('Folder name')?.trim();
    if (name) { await store.save([{ id: store.newId(), type: 'folder', stock: view.type[view.tab], name }]); render(); }
  },
  renamefolder: async () => {
    const folder = store.get(view.folder), name = prompt('Folder name', folder.name)?.trim();
    if (name) { await store.save([{ ...folder, name }]); render(); }
  },
  delfolder: async () => {
    if (!confirm('Delete this folder? Its items stay and move to the top level.')) return;
    await store.save([], [view.folder]); view.folder = null; render();
  },
  archive: () => { view.archive = !view.archive; view.folder = null; render(); },
  status: b => { view.status = b.dataset.status; render(); },
  dropphoto: b => {
    const id = b.dataset.id;
    edit.draft.photos = edit.draft.photos.filter(p => p !== id);
    if (!edit.newPhotos.delete(id)) edit.dropPhotos.add(id);
    edit.touched = true; redraw();
  },
  taskadd: () => { (edit.draft.tasks ||= []).push({ text: '', done: false }); redraw(); document.querySelector(`[data-task="${edit.draft.tasks.length - 1}"][data-prop="text"]`).focus(); },
  taskdel: b => { edit.draft.tasks.splice(+b.dataset.i, 1); edit.touched = true; redraw(); },
  taskup: b => { const t = edit.draft.tasks, i = +b.dataset.i; [t[i - 1], t[i]] = [t[i], t[i - 1]]; edit.touched = true; redraw(); },
  rowadd: () => { (edit.draft.rows ||= []).push({ qty: '', unit: 'm', article: '', props: '', done: false }); redraw(); },
  rowdel: b => { edit.draft.rows.splice(+b.dataset.i, 1); edit.touched = true; redraw(); },
  help: b => {
    const [, label, how, spec] = MEASUREMENTS.find(m => m[0] === b.dataset.key);
    const dlg = $('#help');
    dlg.innerHTML = `<h2>${label}</h2>${figure(spec)}<p>${how}</p><form method="dialog"><button class="primary">Close</button></form>`;
    dlg.showModal();
  },
  export: exportBackup,
  erase: async () => {
    const warn = store.dirty().length ? 'Some changes are NOT in the cloud and will be lost unless you have a backup file.\n\n' : '';
    if (!confirm(warn + 'Erase all data on this device?' + (sync.state.user ? ' You will be signed out. Cloud data stays.' : ''))) return;
    if (sync.state.user) await sync.signOut();
    await store.erase(); render();
  },
  syncnow: () => sync.syncNow(),
  signout: () => sync.signOut(),
  google: () => login('google'),
  signup: () => login('signup'),
  reset: () => login('reset'),
};

addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) actions[b.dataset.act](b);
});

addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { view.query = t.value; $('#results').innerHTML = results(); return; }
  if (!edit) return;
  const d = edit.draft, value = t.type === 'checkbox' ? t.checked : t.value;
  if (t.dataset.key) d[t.dataset.key] = value;
  else if (t.dataset.task) d.tasks[t.dataset.task][t.dataset.prop] = value;
  else if (t.dataset.row) d.rows[t.dataset.row][t.dataset.prop] = value;
  else if (t.dataset.body) (d.m ||= {})[t.dataset.body] = value;
  else if (t.dataset.link) {
    const set = new Set(d[t.dataset.link] || []);
    value ? set.add(t.value) : set.delete(t.value);
    d[t.dataset.link] = [...set];
  } else return;
  edit.touched = true;
});

addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'photo') {
    const current = edit;
    for (const file of t.files) {
      try {
        const data = await shrink(file), id = store.newId();
        if (edit !== current) return;                       // the form was closed meanwhile
        current.newPhotos.set(id, data);
        (current.draft.photos ||= []).push(id);
        current.touched = true;
      } catch { alert(`Could not read ${file.name}.`); }
    }
    redraw();
  } else if (t.id === 'import' && t.files[0]) {
    try {
      const n = await store.importData(JSON.parse(await t.files[0].text()));
      alert(`${n} entries restored.`);
    } catch (err) { alert('Restore failed: ' + err.message); }
    render();
  } else if (edit && (t.dataset.task || t.dataset.link)) redraw();   // update progress and tags
});

addEventListener('submit', e => {
  if (e.target.id === 'login') { e.preventDefault(); login('signin'); }
  if (e.target.id === 'form') { e.preventDefault(); saveForm(); }
});

// Re-draw after cloud news, but never while someone is typing.
function cloudChanged() {
  if (edit) return;
  if (view.tab === 'settings') {
    const box = $('#cloud');
    if (box && sync.state.user && !(sync.state.status === 'ok' && sync.state.received)) box.innerHTML = cloudStatus();
    else render();
  } else if (sync.state.status === 'ok' && sync.state.received) $('#results').innerHTML = results();
}

try {
  document.documentElement.style.setProperty('--pinked', pinked());
  await store.open();
  render();
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.warn);
  sync.init(window.FIREBASE_CONFIG, cloudChanged);
} catch (e) {
  $('#screen').innerHTML = `<main><p class="error">The app cannot store data in this browser (${esc(e.message)}). Private browsing may be on.</p></main>`;
}
