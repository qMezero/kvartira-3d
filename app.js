// Квартира 3D v2 — квартира по планировке, комнаты по промерам, материалы, мебель, свет с тенями, вид изнутри.
// Единицы в данных — САНТИМЕТРЫ, в 3D — метры (÷100). План: x вправо, z вниз (как на бумаге).
// Комната: свои стены (длины + повороты от начального направления ang0), положение pos в квартире.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const M = v => v / 100;
const DEG = Math.PI / 180;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const CUT = 1.15;   // высота «среза» стен в обзоре всей квартиры, м
/* Просмотрщик (страница для телефона на GitHub Pages, window.KV_VIEW): только смотреть — ходить, крутить, открывать двери и ящики;
   правки, перетаскивание, сохранение выключены; проект — из project.json рядом */
const VIEW = !!window.KV_VIEW;
if (VIEW) document.body.classList.add('viewer');
const JOY = { x: 0, y: 0, id: null, h: 0 };
function drawEye() { const el = $('#eyeH'); if (el) el.textContent = Math.round(camera.position.y * 100) + ' см'; }   // экранный джойстик (ходьба пальцем)
const TP = new Map();   // пальцы на сцене (просмотрщик): двумя — щипок

/* ============================== КАТАЛОГИ ============================== */
const FURN = {
  bed:       { cat: 'Спальня', name: 'Кровать', w: 160, d: 210, h: 100, parts: { body: { t: 'Wood066' }, fabric: { t: 'Fabric030' }, linen: '#ece8e0' } },
  wardrobe:  { cat: 'Спальня', name: 'Шкаф распашной', w: 160, d: 60, h: 240, open: 1, parts: { body: { t: 'Wood049' }, front: '#ece6dc' } },
  slider:    { cat: 'Спальня', name: 'Шкаф-купе', w: 200, d: 62, h: 250, open: 1, parts: { body: { t: 'Wood049' }, front: { t: 'Wood049' } } },
  dresser:   { cat: 'Спальня', name: 'Комод', w: 100, d: 45, h: 85, open: 1, parts: { body: { t: 'Wood092' }, front: { t: 'Wood092' } } },
  nightstand:{ cat: 'Спальня', name: 'Тумба прикроватная', w: 45, d: 40, h: 50, open: 1, parts: { body: { t: 'Wood092' }, front: { t: 'Wood092' } } },
  sofa:      { cat: 'Гостиная', name: 'Диван', w: 220, d: 95, h: 85, parts: { fabric: { t: 'Fabric022' }, body: '#2f3238' } },
  armchair:  { cat: 'Гостиная', name: 'Кресло', w: 85, d: 85, h: 85, parts: { fabric: { t: 'Fabric061' }, body: '#2f3238' } },
  tvstand:   { cat: 'Гостиная', name: 'ТВ-тумба', w: 180, d: 42, h: 50, open: 1, parts: { body: { t: 'Wood066' }, front: '#e9e4da' } },
  tv:        { cat: 'Гостиная', name: 'Телевизор 55″', w: 123, d: 7, h: 72, elev: 80, parts: { body: '#16171a' } },
  bookcase:  { cat: 'Гостиная', name: 'Стеллаж с книгами', w: 90, d: 35, h: 200, parts: { body: { t: 'Wood049' } } },
  table:     { cat: 'Гостиная', name: 'Стол обеденный', w: 140, d: 80, h: 75, parts: { top: { t: 'Wood066' }, body: '#2b2b2b' } },
  chair:     { cat: 'Гостиная', name: 'Стул', w: 45, d: 50, h: 90, parts: { body: { t: 'Wood066' }, fabric: { t: 'Fabric030' } } },
  rug:       { cat: 'Гостиная', name: 'Ковёр', w: 200, d: 140, h: 1, parts: { fabric: { t: 'Carpet016' } } },
  desk:      { cat: 'Кабинет', name: 'Письменный стол', w: 120, d: 60, h: 75, open: 1, parts: { top: { t: 'Wood049' }, body: '#ece8e2', front: '#ece8e2' } },
  shelf:     { cat: 'Кабинет', name: 'Полка навесная', w: 100, d: 25, h: 30, elev: 150, parts: { body: { t: 'Wood049' } } },
  kbase:     { cat: 'Кухня', name: 'Нижний модуль (дверцы)', w: 60, d: 60, h: 90, open: 1, parts: { body: '#efece6', front: '#e9e4da', top: { t: 'Marble021' } } },
  kdrawers:  { cat: 'Кухня', name: 'Нижний модуль (ящики)', w: 60, d: 60, h: 90, open: 1, parts: { body: '#efece6', front: '#e9e4da', top: { t: 'Marble021' } } },
  ksink:     { cat: 'Кухня', name: 'Модуль с мойкой', w: 80, d: 60, h: 90, open: 1, parts: { body: '#efece6', front: '#e9e4da', top: { t: 'Marble021' } } },
  kstove:    { cat: 'Кухня', name: 'Плита с духовкой', w: 60, d: 60, h: 90, open: 1, parts: { body: '#efece6', front: '#e9e4da', top: { t: 'Marble021' } } },
  kwall:     { cat: 'Кухня', name: 'Верхний модуль', w: 60, d: 32, h: 72, elev: 145, open: 1, parts: { body: '#efece6', front: '#e9e4da' } },
  fridge:    { cat: 'Кухня', name: 'Холодильник', w: 60, d: 65, h: 200, open: 1, parts: { body: '#dfe2e5' } },
  hood:      { cat: 'Кухня', name: 'Вытяжка', w: 60, d: 45, h: 80, elev: 155, parts: { body: '#c9cdd1' } },
  bathtub:   { cat: 'Ванная', name: 'Ванна', w: 170, d: 70, h: 58, parts: { body: '#f7f7f5' } },
  shower:    { cat: 'Ванная', name: 'Душевая', w: 90, d: 90, h: 200, parts: { body: '#f7f7f5' } },
  toilet:    { cat: 'Ванная', name: 'Унитаз', w: 38, d: 65, h: 80, parts: { body: '#f7f7f5' } },
  sinkcab:   { cat: 'Ванная', name: 'Тумба с раковиной', w: 60, d: 46, h: 85, open: 1, parts: { body: '#efece6', front: '#efece6' } },
  washer:    { cat: 'Ванная', name: 'Стиральная машина', w: 60, d: 55, h: 85, open: 1, parts: { body: '#f4f4f2' } },
  mirror:    { cat: 'Ванная', name: 'Зеркало', w: 60, d: 3, h: 80, elev: 110, parts: { body: '#c9ccd1' } },
  hallway:   { cat: 'Прихожая', name: 'Вешалка с обувницей', w: 100, d: 35, h: 190, parts: { body: { t: 'Wood049' } } },
  box:       { cat: 'Прихожая', name: 'Коробка (любой предмет)', w: 60, d: 60, h: 60, parts: { body: '#9aa4b1' } },
  // ---- добавлено 13.12 ----
  bed1:      { cat: 'Спальня', name: 'Кровать односпальная', w: 90, d: 205, h: 90, parts: { body: { t: 'Wood049' }, fabric: { t: 'Fabric032' }, linen: '#f1eee8' } },
  bunk:      { cat: 'Спальня', name: 'Кровать двухъярусная', w: 95, d: 205, h: 170, parts: { body: { t: 'Wood088' }, linen: '#eef0f3' } },
  vanity:    { cat: 'Спальня', name: 'Туалетный столик с зеркалом', w: 100, d: 45, h: 75, open: 1, parts: { body: '#f1eee8', front: '#f1eee8', top: { t: 'Wood087' } } },
  cornersofa:{ cat: 'Гостиная', name: 'Угловой диван', w: 260, d: 170, h: 85, parts: { fabric: { t: 'Fabric031' }, body: '#2f3238' } },
  coffeetable:{ cat: 'Гостиная', name: 'Журнальный столик', w: 100, d: 60, h: 42, parts: { top: { t: 'Wood066' }, body: { t: 'Metal028' } } },
  roundtable:{ cat: 'Гостиная', name: 'Стол круглый', w: 100, d: 100, h: 75, parts: { top: { t: 'Wood087' }, body: '#2b2b2b' } },
  pouf:      { cat: 'Гостиная', name: 'Пуф', w: 50, d: 50, h: 42, parts: { fabric: { t: 'Fabric045' } } },
  openshelf: { cat: 'Гостиная', name: 'Стеллаж открытый (металл)', w: 80, d: 35, h: 180, parts: { body: { t: 'Metal028' }, top: { t: 'Wood088' } } },
  curtain:   { cat: 'Гостиная', name: 'Шторы', w: 200, d: 10, h: 260, parts: { fabric: { t: 'Fabric032' }, body: { t: 'Metal028' } } },
  painting:  { cat: 'Гостиная', name: 'Картина', w: 80, d: 3, h: 60, elev: 140, parts: { body: '#1c1d20', front: '#c96b4a' } },
  plant:     { cat: 'Гостиная', name: 'Растение в кашпо', w: 45, d: 45, h: 120, parts: { body: '#e8e4dc', fabric: '#3f6b3a' } },
  roundrug:  { cat: 'Гостиная', name: 'Ковёр круглый', w: 160, d: 160, h: 1, parts: { fabric: { t: 'Carpet001' } } },
  monitor:   { cat: 'Кабинет', name: 'Монитор', w: 60, d: 20, h: 45, elev: 75, parts: { body: '#1c1d20' } },
  tallcab:   { cat: 'Кабинет', name: 'Шкаф-пенал', w: 45, d: 40, h: 200, open: 1, parts: { body: { t: 'Wood049' }, front: '#ece6dc' } },
  island:    { cat: 'Кухня', name: 'Кухонный остров', w: 180, d: 90, h: 90, open: 1, parts: { body: '#efece6', front: '#e9e4da', top: { t: 'Granite002A' } } },
  barcounter:{ cat: 'Кухня', name: 'Барная стойка', w: 150, d: 40, h: 110, parts: { top: { t: 'Wood066' }, body: { t: 'Metal028' } } },
  barstool:  { cat: 'Кухня', name: 'Барный стул', w: 40, d: 40, h: 100, parts: { fabric: { t: 'Leather037' }, body: { t: 'Metal028' } } },
  stool:     { cat: 'Кухня', name: 'Табурет', w: 35, d: 35, h: 45, parts: { top: { t: 'Wood087' }, body: { t: 'Wood087' } } },
  dishwasher:{ cat: 'Техника', name: 'Посудомоечная машина (встроенная)', w: 60, d: 57, h: 82, open: 1, parts: { front: '#e9e4da', body: '#dfe2e5' } },
  ovencol:   { cat: 'Техника', name: 'Пенал: духовка + СВЧ', w: 60, d: 58, h: 214, open: 1, parts: { body: '#efece6', front: '#e9e4da' } },
  microwave: { cat: 'Техника', name: 'Микроволновка', w: 48, d: 36, h: 28, elev: 90, open: 1, parts: { body: '#e8e9eb' } },
  coffee:    { cat: 'Техника', name: 'Кофемашина', w: 24, d: 40, h: 34, elev: 90, parts: { body: '#1c1d20' } },
  fridge2:   { cat: 'Техника', name: 'Холодильник двухдверный', w: 91, d: 72, h: 178, open: 1, parts: { body: '#d4d7da' } },
  dryer:     { cat: 'Техника', name: 'Сушильная машина', w: 60, d: 60, h: 85, open: 1, parts: { body: '#f4f4f2' } },
  ac:        { cat: 'Техника', name: 'Кондиционер (настенный блок)', w: 80, d: 20, h: 28, elev: 225, parts: { body: '#f6f6f4' } },
  radiator:  { cat: 'Техника', name: 'Радиатор отопления', w: 80, d: 10, h: 50, elev: 12, parts: { body: '#f4f4f2' } },
  boiler:    { cat: 'Техника', name: 'Водонагреватель', w: 45, d: 45, h: 80, elev: 150, parts: { body: '#f4f4f2' } },
  wallsink:  { cat: 'Ванная', name: 'Раковина подвесная', w: 55, d: 45, h: 18, elev: 72, parts: { body: '#f8f8f6' } },
  walltoilet:{ cat: 'Ванная', name: 'Унитаз подвесной (инсталляция)', w: 50, d: 55, h: 110, parts: { body: '#f8f8f6', front: { t: 'Tiles107' } } },
  towelrail: { cat: 'Ванная', name: 'Полотенцесушитель', w: 50, d: 10, h: 80, elev: 90, parts: { body: { t: 'Metal012' } } },
  bathcab:   { cat: 'Ванная', name: 'Пенал для ванной', w: 35, d: 30, h: 170, open: 1, parts: { body: '#f1eee8', front: '#f1eee8' } },
  basket:    { cat: 'Ванная', name: 'Корзина для белья', w: 40, d: 35, h: 55, parts: { body: { t: 'Wicker010A' } } },
  shoecab:   { cat: 'Прихожая', name: 'Обувница', w: 80, d: 30, h: 100, open: 1, parts: { body: { t: 'Wood049' }, front: '#ece6dc' } },
  coatstand: { cat: 'Прихожая', name: 'Вешалка напольная', w: 50, d: 50, h: 175, parts: { body: { t: 'Wood066' } } },
  floormirror:{ cat: 'Прихожая', name: 'Зеркало напольное', w: 60, d: 5, h: 170, parts: { body: { t: 'Metal034' } } },
};
const PART_RU = { body: 'Корпус', front: 'Фасад', top: 'Столешница', fabric: 'Обивка / ткань', linen: 'Бельё' };
const LAMPS = {
  bulb: { name: 'Люстра / лампа', lm: 1200, k: 3000, y: 235 },
  line: { name: 'Линейная лампа', lm: 1100, k: 4000, y: 262, len: 120 },
  spot: { name: 'Точечный (встроенный)', lm: 450, k: 3500, y: 268 },
};
let MATCAT = [], MATBY = {}, MODCAT = [];
const MAT_CATS = { floor: 'Пол', tile: 'Плитка, камень', wall: 'Стены', wood: 'Дерево', fabric: 'Ткани', leather: 'Кожа', metal: 'Металл' };

/* ============================== ДАННЫЕ ============================== */
const VIEW_DEF = { day: true, sunAz: 200, sunAlt: 32, exposure: 1, shadows: 'room', wallsRoom: 'auto', wallsWhole: 'cut', quality: 'auto', snapWall: true, snapItems: true, noOut: true, planSnap: true, embedCeil: false, mergeWalls: true };
function rectWalls(a, b) { return [{ len: a, dir: 'R', ang: 90 }, { len: b, dir: 'R', ang: 90 }, { len: a, dir: 'R', ang: 90 }, { len: b, dir: 'R', ang: 90 }]; }
function defFin(name = '') {
  const wet = /сан|ванн|туал|с\/у|душ/i.test(name), balc = /балк|лодж/i.test(name);
  return { wall: wet ? { t: 'Tiles107' } : '#e8e2d8', floor: wet ? { t: 'Tiles040' } : balc ? { t: 'Tiles110' } : { t: 'WoodFloor051' }, ceil: '#f6f5f1', base: '#f1eee8' };
}
function newItem(type, x, z, rot = 0) { const c = FURN[type]; return { id: uid(), type, name: c.name, w: c.w, d: c.d, h: c.h, x, z, rot, elev: c.elev || 0, mat: {} }; }
function newLamp(type, x, z) { const c = LAMPS[type]; return { id: uid(), type, name: c.name, x, z, y: c.y, lm: c.lm, k: c.k, len: c.len || 0, rot: 0, dir: 'down', on: true }; }
function defaultRoom(name = 'Комната 1') {
  return { id: uid(), name, height: 270, thick: 12, pos: { x: 0, z: 0 }, ang0: 0, walls: rectWalls(420, 360), fin: defFin(name),
    openings: [{ id: uid(), type: 'door', wall: 0, off: 30, w: 80, h: 205, hinge: 'L', swing: 'in' }, { id: uid(), type: 'window', wall: 2, off: 135, w: 150, h: 150, sill: 85 }],
    items: [newItem('wardrobe', 390, 115, -90), newItem('bed', 105, 215, 90), newItem('dresser', 330, 337.5, 180), newItem('nightstand', 20, 320, 90)],
    lights: [newLamp('bulb', 210, 180)] };
}
let P = { version: 2, rooms: [defaultRoom()], active: 0, whole: false, view: { ...VIEW_DEF }, plan: null };
const room = () => P.rooms[P.active];
function migrate(d) {
  if (!d || !Array.isArray(d.rooms) || !d.rooms.length) return null;
  d.rooms.forEach(r => {
    r.pos = r.pos || { x: 0, z: 0 }; r.ang0 = r.ang0 || 0; r.thick = r.thick || 12; r.height = r.height || 270;
    if (!r.fin) { const c = r.colors || {}; r.fin = { wall: c.wall || '#e8e2d8', floor: c.floorKind === 'parquet' || !c.floorKind ? { t: 'WoodFloor051' } : (c.floor || '#b08458'), ceil: c.ceil || '#f6f5f1', base: c.base || '#f1eee8' }; delete r.colors; }
    r.openings = r.openings || []; r.lights = r.lights || []; r.items = r.items || [];
    r.items.forEach(it => { if (!it.mat) { it.mat = {}; if (it.body) it.mat.body = it.body; if (it.front) it.mat.front = it.front; if (it.fabric) it.mat.fabric = it.fabric; delete it.body; delete it.front; delete it.fabric; } });
  });
  d.version = 2; d.view = Object.assign({ ...VIEW_DEF }, d.view || {});
  if (typeof d.view.shadows === 'boolean') d.view.shadows = d.view.shadows ? 'room' : 'off';
  if (d.view.walls) { d.view.wallsRoom = d.view.walls; delete d.view.walls; }
  d.active = clamp(d.active | 0, 0, d.rooms.length - 1); d.whole = !!d.whole; d.plan = d.plan || null;
  return d;
}

/* ============================== ГЕОМЕТРИЯ ПЛАНА ============================== */
function roomGeom(r) {
  const pts = [{ x: 0, z: 0 }]; let a = (r.ang0 || 0) * DEG;
  r.walls.forEach(w => { const p = pts[pts.length - 1]; pts.push({ x: p.x + w.len * Math.cos(a), z: p.z + w.len * Math.sin(a) }); a += (w.dir === 'L' ? -1 : 1) * (w.ang ?? 90) * DEG; });
  const end = pts.pop(), gap = Math.hypot(end.x, end.z), n = pts.length; let area = 0;
  for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; area += p.x * q.z - q.x * p.z; }
  const sg = area >= 0 ? 1 : -1;
  const walls = pts.map((A, i) => {
    const B = pts[(i + 1) % n], L = Math.hypot(B.x - A.x, B.z - A.z) || 1e-6, d = { x: (B.x - A.x) / L, z: (B.z - A.z) / L };
    const nin = { x: -d.z * sg, z: d.x * sg };
    return { i, A, B, L, d, nin, nout: { x: -nin.x, z: -nin.z }, mid: { x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 } };
  });
  let cx = 0, cz = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  pts.forEach(p => { cx += p.x; cz += p.z; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); });
  return { pts, walls, gap, area: Math.abs(area) / 2, c: { x: cx / n, z: cz / n }, bb: { x0, x1, z0, z1 } };
}
const GM = new Map();   // id комнаты → геометрия (пересчёт в buildAll)
function geom(r) { let g = GM.get(r.id); if (!g) { g = roomGeom(r); GM.set(r.id, g); } return g; }
function inPoly(pts, x, z) { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c; } return c; }
function worldPts(r) { const G = geom(r); return G.pts.map(p => ({ x: p.x + r.pos.x, z: p.z + r.pos.z })); }
// многоугольник (в см квартиры) → стены комнаты: pos — первая точка, ang0 — направление первой стены
function cleanPoly(pts) {   // убрать «стены» короче 4 см и точки на прямой (поворот < 2°)
  let p = pts.map(q => ({ x: q.x, z: q.z })), ch = true;
  while (ch && p.length > 3) { ch = false;
    for (let i = 0; i < p.length; i++) { const a = p[(i - 1 + p.length) % p.length], b = p[i], c = p[(i + 1) % p.length];
      const l1 = Math.hypot(b.x - a.x, b.z - a.z), l2 = Math.hypot(c.x - b.x, c.z - b.z);
      const t = Math.abs(((Math.atan2(c.z - b.z, c.x - b.x) - Math.atan2(b.z - a.z, b.x - a.x)) / DEG + 540) % 360 - 180);
      if (l2 < 4 || l1 < 0.5 || t < 2) { p.splice(i, 1); ch = true; break; } } }
  return p;
}
function setRoomPoly(r, pts) {
  const n = pts.length; if (n < 3) return;
  r.pos = { x: +pts[0].x.toFixed(1), z: +pts[0].z.toFixed(1) };
  const hd = i => { const a = pts[i], b = pts[(i + 1) % n]; return Math.atan2(b.z - a.z, b.x - a.x); };
  r.ang0 = +(hd(0) / DEG).toFixed(2);
  const old = r.walls || [];
  r.walls = pts.map((a, i) => {
    const b = pts[(i + 1) % n]; let t = (hd((i + 1) % n) - hd(i)) / DEG; t = ((t + 540) % 360) - 180;
    const w = { len: +Math.hypot(b.x - a.x, b.z - a.z).toFixed(1), dir: t >= 0 ? 'R' : 'L', ang: +Math.abs(t).toFixed(1) }; if (old[i] && old[i].fin) w.fin = old[i].fin; return w;
  });
  r.openings = (r.openings || []).filter(o => o.wall < n);
  r.openings.forEach(o => { const L = r.walls[o.wall].len; if (o.w > L) o.w = Math.max(30, Math.round(L - 4)); o.off = clamp(o.off, 0, Math.max(0, L - o.w)); });   /* проём не длиннее стены и не вылезает за её конец */
  GM.delete(r.id);
}
function offsetPoly(G, t) {
  const n = G.walls.length, out = [];
  for (let i = 0; i < n; i++) { const a = G.walls[(i - 1 + n) % n], b = G.walls[i]; const p1 = { x: b.A.x + a.nout.x * t, z: b.A.z + a.nout.z * t }, p3 = { x: b.A.x + b.nout.x * t, z: b.A.z + b.nout.z * t }; out.push(miter(p1, a.d, p3, b.d) || p3); }
  return out;
}
function miter(p, d1, q, d2) { const den = d1.x * d2.z - d1.z * d2.x; if (Math.abs(den) < 1e-6) return null; const s = ((q.x - p.x) * d2.z - (q.z - p.z) * d2.x) / den; return { x: p.x + d1.x * s, z: p.z + d1.z * s }; }
function subtractRanges(base, cuts) { let out = base.slice(); cuts.forEach(([c0, c1]) => { const nx = []; out.forEach(([a, b]) => { if (c1 <= a || c0 >= b) nx.push([a, b]); else { if (c0 > a) nx.push([a, c0]); if (c1 < b) nx.push([c1, b]); } }); out = nx; }); return out; }
function wallPieces(L, H, ops, extra = []) {
  const cuts = [0, L, ...extra.map(u => clamp(u, 0, L))]; ops.forEach(o => cuts.push(clamp(o.u0, 0, L), clamp(o.u1, 0, L)));
  const us = [...new Set(cuts.map(v => +v.toFixed(5)))].sort((a, b) => a - b), out = [];
  for (let i = 0; i < us.length - 1; i++) {
    const a = us[i], b = us[i + 1]; if (b - a < 1e-4) continue; const m = (a + b) / 2;
    subtractRanges([[0, H]], ops.filter(o => o.u0 < m && m < o.u1).map(o => [o.v0, o.v1])).forEach(([v0, v1]) => {
      if (v1 - v0 < 1e-4) return;
      if (v0 < CUT && v1 > CUT) { out.push({ u0: a, u1: b, v0, v1: CUT, up: 0 }); out.push({ u0: a, u1: b, v0: CUT, v1, up: 1 }); }   // режем на высоте среза
      else out.push({ u0: a, u1: b, v0, v1, up: v0 >= CUT - 1e-4 ? 1 : 0 });
    });
  }
  return out;
}

/* ============================== СЦЕНА, СКОРОСТЬ ============================== */
const cv = $('#cv');
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
const BASE_DPR = Math.min(devicePixelRatio || 1, 1.75);
let curDPR = BASE_DPR; renderer.setPixelRatio(curDPR);
/* Адаптивное разрешение: пока камера движется, чёткость подбирается так, чтобы держать частоту монитора (до 120 кадр/с);
   в покое — полная. DYN.period — период обновления экрана (меряется по «пустым» кадрам), DYN.scale — доля от BASE_DPR */
const DYN = { scale: Math.min(1, 1 / BASE_DPR), period: 1 / 60, idle: [], acc: 0, n: 0, t: 0, moving: false };
function setDPR(d) { d = Math.max(0.4, Math.min(BASE_DPR, d)); if (Math.abs(d - curDPR) > 0.01) { curDPR = d; renderer.setPixelRatio(d); } }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;              // тени пересчитываются только когда что-то изменилось, не при поворотах камеры
renderer.toneMapping = THREE.AgXToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.03, 300); camera.rotation.order = 'YXZ';
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const hemi = new THREE.HemisphereLight('#dbe9ff', '#8c7a66', 0.5); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff3df', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
let world = new THREE.Group(); scene.add(world);
const ghostMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); ghostMat.userData.keep = true;
let needR = true, interactT = 0;
function req() { needR = true; }
function reqShadow() { renderer.shadowMap.needsUpdate = true; needR = true; }
function poke() { interactT = performance.now(); needR = true; if (P.view.quality === 'auto' && !DYN.moving) { DYN.moving = true; setDPR(BASE_DPR * DYN.scale); } }

/* ============================== МАТЕРИАЛЫ ============================== */
const texLoader = new THREE.TextureLoader(), texCache = new Map(), matCache = new Map();
function texOf(id, map) {
  const k = id + '|' + map; let t = texCache.get(k); if (t) return t;
  t = texLoader.load(`materials/${id}/${map}.jpg`, () => { req(); });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (map === 'color') t.colorSpace = THREE.SRGBColorSpace; t.userData.keep = true; t.userData.mimeType = 'image/jpeg'; texCache.set(k, t); return t;   /* JPEG — в экспорте .glb в разы меньше, чем PNG */
}
const normSpec = s => typeof s === 'string' ? { c: s } : (s || { c: '#999999' });
function specKey(s) { s = normSpec(s); return (s.t || '') + '|' + (s.c || '') + '|' + (s.s || 1); }
function getMat(spec, o = {}) {
  const s = normSpec(spec), key = (o.ns || '') + '|' + specKey(s) + '|' + (o.rough ?? '') + '|' + (o.metal ?? '') + '|' + (o.side || 0) + '|' + (o.opacity ?? '');
  let m = matCache.get(key); if (m) return m;
  const cat = s.t && MATBY[s.t];
  m = new THREE.MeshStandardMaterial({ color: s.c || '#ffffff', roughness: o.rough ?? 0.7, metalness: o.metal ?? 0, side: o.side || THREE.FrontSide });
  if (cat) {
    m.map = texOf(cat.id, 'color');
    if (cat.maps.includes('normal')) m.normalMap = texOf(cat.id, 'normal');
    if (cat.maps.includes('rough')) { m.roughnessMap = texOf(cat.id, 'rough'); m.roughness = 1; }
    if (cat.cat === 'metal') { m.metalness = 1; if (cat.maps.includes('metal')) m.metalnessMap = texOf(cat.id, 'metal'); }
    m.userData.uvk = 100 / (cat.size * (s.s || 1));
    if (!s.c) m.color.set('#ffffff');
  }
  if (o.opacity != null) { m.transparent = true; m.opacity = o.opacity; m.depthWrite = false; }
  m.userData.keep = true; matCache.set(key, m); return m;
}
const FIX = {};   // постоянные материалы: хром, стекло, керамика, экран…
function fix(name) {
  if (FIX[name]) return FIX[name];
  const mk = { chrome: () => getMat('#e8ebee', { rough: 0.12, metal: 1 }), steel: () => getMat('#b9bec4', { rough: 0.35, metal: 0.9 }), black: () => getMat('#1c1d20', { rough: 0.5 }),
    glass: () => getMat('#d6e6ee', { rough: 0.03, opacity: 0.2 }), dglass: () => getMat('#0d0f12', { rough: 0.08, metal: 0.2 }), ceramic: () => getMat('#f8f8f6', { rough: 0.12 }),
    mirror: () => getMat('#dfe4ea', { rough: 0.02, metal: 1 }), plinth: () => getMat('#2a2a2c', { rough: 0.7 }), inner: () => getMat('#e9e5dd', { rough: 0.8 }),
    frame: () => getMat('#f4f4f2', { rough: 0.35, ns: 'wall' }), wglass: () => getMat('#cfe3ee', { rough: 0.02, opacity: 0.18, ns: 'wall' }), handle: () => getMat('#a9a9a9', { rough: 0.25, metal: 0.85 }) };
  return FIX[name] = mk[name]();
}
function boxUV(g, k = 1) {   // UV по «коробочной» проекции в метрах × масштаб текстуры — рисунок одного размера на всех деталях
  const p = g.attributes.position, n = g.attributes.normal; if (!p || !n) return;
  let uv = g.attributes.uv; if (!uv) { uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2); g.setAttribute('uv', uv); }
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ax >= ay && ax >= az) uv.setXY(i, z * k, y * k); else if (ay >= az) uv.setXY(i, x * k, z * k); else uv.setXY(i, x * k, y * k);
  }
  uv.needsUpdate = true;
}
// слить неподвижные детали группы по материалам: в разы меньше вызовов отрисовки. Подгруппы (дверцы, ящики) — отдельно
function finalize(group, upAll = false) {
  const buckets = new Map();
  for (const c of [...group.children]) {
    if (c.isMesh && !c.userData.nomerge && !c.userData.sel) {
      c.updateMatrix(); const g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); g.applyMatrix4(c.matrix);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      g.clearGroups(); g.morphAttributes = {};
      boxUV(g, c.material.userData.uvk || 1);
      const up = upAll || !!c.userData.up, key = c.material.uuid + '|' + c.castShadow + '|' + up;
      if (!buckets.has(key)) buckets.set(key, { mat: c.material, cs: c.castShadow, up, list: [] });
      buckets.get(key).list.push(g); group.remove(c); c.geometry.dispose();
    } else if (c.isGroup) finalize(c, upAll || !!c.userData.up);
  }
  buckets.forEach(b => {
    const geo = b.list.length === 1 ? b.list[0] : mergeGeometries(b.list, false); if (b.list.length > 1) b.list.forEach(x => x.dispose());
    const m = new THREE.Mesh(geo, b.mat); m.castShadow = b.cs; m.receiveShadow = true; m.userData.up = b.up; m.matrixAutoUpdate = false; m.updateMatrix(); group.add(m);
  });
}
function disposeTree(o) { o.traverse(c => { if (c.geometry && !c.geometry.userData.keep) c.geometry.dispose(); if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => { if (!m.userData.keep) m.dispose(); }); }); }
function bx(par, mat, w, h, d, x = 0, y = 0, z = 0, ud) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 1e-4), Math.max(h, 1e-4), Math.max(d, 1e-4)), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; if (ud) Object.assign(m.userData, ud); if (par) par.add(m); return m;
}
function rb(par, mat, w, h, d, r, x, y, z) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.max(0.001, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3))), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; if (par) par.add(m); return m;
}
function cyl(par, mat, r1, r2, h, x, y, z, axis = 'y', seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat); m.position.set(x, y, z);
  if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2; m.castShadow = m.receiveShadow = true; if (par) par.add(m); return m;
}

/* ============================== СТЕНЫ, КОМНАТЫ ============================== */
const RV = new Map();          // id комнаты → {r, G, g, walls:[{g,w,stub,corner,state}], ceil}
const itemObjs = new Map();    // id мебели → {g, parts, it, rv}
const lampObjs = new Map();    // id светильника → {g, lights, l, rv}
const doorObjs = new Map();    // id двери → {pivot, ang, st}
const doorState = new Map(), runtime = new Map();
function passHoles() {   // дверь/проём в одной комнате → такой же проём в стене соседней комнаты напротив
  const out = new Map();
  P.rooms.forEach(ra => {
    const Ga = geom(ra);
    ra.openings.filter(o => o.type === 'door' || o.type === 'arch').forEach(o => {
      const wa = Ga.walls[o.wall]; if (!wa) return;
      const p0 = { x: ra.pos.x + wa.A.x + wa.d.x * o.off, z: ra.pos.z + wa.A.z + wa.d.z * o.off }, p1 = { x: p0.x + wa.d.x * o.w, z: p0.z + wa.d.z * o.w };
      P.rooms.forEach(rb_ => {
        if (rb_ === ra) return; const Gb = geom(rb_);
        Gb.walls.forEach(wb => {
          if (wa.nout.x * wb.nout.x + wa.nout.z * wb.nout.z > -0.985) return;
          const bA = { x: rb_.pos.x + wb.A.x, z: rb_.pos.z + wb.A.z }, dist = (bA.x - p0.x) * wa.nout.x + (bA.z - p0.z) * wa.nout.z;
          if (dist < -2 || dist > ra.thick + rb_.thick + 20) return;
          const u0 = (p0.x - bA.x) * wb.d.x + (p0.z - bA.z) * wb.d.z, u1 = (p1.x - bA.x) * wb.d.x + (p1.z - bA.z) * wb.d.z;
          const a = Math.max(0, Math.min(u0, u1)), b = Math.min(wb.L, Math.max(u0, u1)); if (b - a < 5) return;
          const k = rb_.id + '|' + wb.i; if (!out.has(k)) out.set(k, []); out.get(k).push({ u0: M(a), u1: M(b), v0: 0, v1: M(o.h), pass: 1 });
        });
      });
    });
  });
  return out;
}
/* Общие стены (галочка «⧉ Общие стены»): стена комнаты A и стена соседней B — друг напротив друга (наружу навстречу), промежуток между
   их внутренними гранями g ≤ 60 см. На общем участке каждая комната строит свою половину толщиной g/2 — получается одна перегородка
   во всю ширину промежутка, без двух слоёв, щели или «драки» граней. Ключ — id комнаты|№ стены, значения — {u0,u1,g} в см */
const MERGE_MAX = 60;
function sharedSpans() {
  const out = new Map(); if (!P.view.mergeWalls) return out;
  P.rooms.forEach(ra => { const Ga = geom(ra); Ga.walls.forEach(wa => {
    const aA = { x: ra.pos.x + wa.A.x, z: ra.pos.z + wa.A.z };
    P.rooms.forEach(rb_ => { if (rb_ === ra) return; geom(rb_).walls.forEach(wb => {
      if (wa.nout.x * wb.nout.x + wa.nout.z * wb.nout.z > -0.995) return;
      const bA = { x: rb_.pos.x + wb.A.x, z: rb_.pos.z + wb.A.z }, bB = { x: rb_.pos.x + wb.B.x, z: rb_.pos.z + wb.B.z };
      const g = (bA.x - aA.x) * wa.nout.x + (bA.z - aA.z) * wa.nout.z; if (g < 0.5 || g > MERGE_MAX) return;
      const u0 = (bA.x - aA.x) * wa.d.x + (bA.z - aA.z) * wa.d.z, u1 = (bB.x - aA.x) * wa.d.x + (bB.z - aA.z) * wa.d.z;
      const a = Math.max(0, Math.min(u0, u1)), b = Math.min(wa.L, Math.max(u0, u1)); if (b - a < 3) return;
      const k = ra.id + '|' + wa.i; if (!out.has(k)) out.set(k, []); out.get(k).push({ u0: a, u1: b, g });
    }); });
  }); });
  return out;
}
function buildAll() {
  scene.remove(world); disposeTree(world); world = new THREE.Group(); scene.add(world);
  RV.clear(); itemObjs.clear(); lampObjs.clear(); doorObjs.clear(); GM.clear(); selBox = null;
  const holes = passHoles(), spans = sharedSpans();
  P.rooms.forEach(r => buildRoomView(r, holes, spans));
  applyRoomVisibility(); updateSun(); wallStateDirty = true; reqShadow();
}
function buildRoomView(r, holes, spans = new Map()) {
  const G = geom(r), H = M(r.height), T = M(r.thick);
  const g = new THREE.Group(); g.position.set(M(r.pos.x), 0, M(r.pos.z)); world.add(g);
  const v = { r, G, g, walls: [] }; RV.set(r.id, v);
  const shape = new THREE.Shape(G.pts.map(p => new THREE.Vector2(M(p.x), -M(p.z))));
  const fmat = getMat(r.fin.floor, { ns: 'floor', rough: 0.6 });
  const fg = new THREE.ShapeGeometry(shape); scaleUV(fg, fmat.userData.uvk || 1);
  const floor = new THREE.Mesh(fg, fmat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.userData.floor = r.id; g.add(floor);
  const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(offsetPoly(G, r.thick).map(p => new THREE.Vector2(M(p.x), -M(p.z)))), { depth: 0.12, bevelEnabled: false }), getMat('#3a3f48', { rough: 0.9 }));
  slab.rotation.x = -Math.PI / 2; slab.position.y = -0.14;   /* верх плиты на 2 см ниже пола: при 1 мм издалека пол и плита «дрались» полосами (z-fighting) */ slab.receiveShadow = true; g.add(slab);
  const cmat = getMat(r.fin.ceil, { ns: 'ceil', rough: 0.9, side: THREE.BackSide }), cg = new THREE.ShapeGeometry(shape); scaleUV(cg, cmat.userData.uvk || 1);
  v.ceil = new THREE.Mesh(cg, cmat); v.ceil.rotation.x = -Math.PI / 2; v.ceil.position.y = H; v.ceil.castShadow = true; v.ceil.receiveShadow = true; v.ceil.userData.mat = cmat; g.add(v.ceil);
  const bmat = getMat(r.fin.base, { ns: 'wall', rough: 0.5 });
  G.walls.forEach(w => {
    const wg = new THREE.Group(); wg.position.set(M(w.A.x), 0, M(w.A.z)); wg.rotation.y = Math.atan2(-w.d.z, w.d.x);
    const lz = { x: -w.d.z, z: w.d.x }, s = (lz.x * w.nout.x + lz.z * w.nout.z) > 0 ? 1 : -1, L = M(w.L);
    const wmat = getMat((r.walls[w.i] && r.walls[w.i].fin) || r.fin.wall, { ns: 'wall', rough: 0.92 });
    const ops = r.openings.filter(o => o.wall === w.i).map(o => ({ o, u0: M(o.off), u1: M(o.off + o.w), v0: o.type === 'window' ? M(o.sill) : 0, v1: M((o.type === 'window' ? o.sill : 0) + o.h) }))
      .concat(holes.get(r.id + '|' + w.i) || []);
    const Td = T - 0.004;   // наружная грань чуть внутри — не мерцает с соседней комнатой
    const sp = (spans.get(r.id + '|' + w.i) || []).map(q => ({ u0: M(q.u0), u1: M(q.u1), t: M(q.g) / 2 }));   // общие участки: своя половина перегородки
    const tAt = u => { const q = sp.find(q => u > q.u0 - 1e-4 && u < q.u1 + 1e-4); return q ? q.t : Td; };
    wallPieces(L, H, ops, sp.flatMap(q => [q.u0, q.u1])).forEach(p => { const th = tAt((p.u0 + p.u1) / 2); bx(wg, wmat, p.u1 - p.u0, p.v1 - p.v0, th, (p.u0 + p.u1) / 2, (p.v0 + p.v1) / 2, s * th / 2, { up: p.up }); });
    subtractRanges([[0, L]], ops.filter(q => q.v0 < 0.01).map(q => [q.u0, q.u1])).forEach(([a, b]) => { if (b - a > 0.02) bx(wg, bmat, b - a, M(BASE_H), M(BASE_T), (a + b) / 2, M(BASE_H) / 2, -s * M(BASE_T) / 2); });
    ops.forEach(q => { if (!q.o) return; const og = new THREE.Group(); og.userData.opening = q.o.id; wg.add(og);
      const um = (q.u0 + q.u1) / 2, ms = sp.find(z => um > z.u0 && um < z.u1), Te = ms ? ms.t * 2 : T;   // в общей стене — коробка на всю перегородку
      if (q.o.type === 'window') buildWindow(og, q, s, Te); else if (q.o.type === 'door') buildDoor(og, q, s, Te, w); else buildArch(og, q, s, Te); });
    finalize(wg);
    g.add(wg);
    const stub = bx(null, wmat, L, 0.1, Td, L / 2, 0.05, s * Td / 2); stub.visible = false; stub.castShadow = false;
    const stubG = new THREE.Group(); stubG.position.copy(wg.position); stubG.rotation.copy(wg.rotation); stubG.add(stub); g.add(stubG);
    v.walls.push({ g: wg, w, stub, state: '', sp });
  });
  const n = G.walls.length;
  for (let i = 0; i < n; i++) {   // наружные углы — заполнитель (низ до среза и верх отдельно)
    const a = G.walls[(i - 1 + n) % n], b = G.walls[i], P0 = b.A;
    const cross = a.d.x * b.d.z - a.d.z * b.d.x, inn = a.d.x * a.nin.z - a.d.z * a.nin.x; if (cross * inn <= 0) continue;
    if (v.walls[(i - 1 + n) % n].sp.some(q => q.u1 > M(a.L) - 0.02) || v.walls[i].sp.some(q => q.u0 < 0.02)) continue;   // угол у общей стены — заполнитель залез бы к соседу
    const t = r.thick - 0.4, p1 = { x: P0.x + a.nout.x * t, z: P0.z + a.nout.z * t }, p3 = { x: P0.x + b.nout.x * t, z: P0.z + b.nout.z * t };
    const mm = miter(p1, a.d, p3, b.d) || { x: P0.x + (a.nout.x + b.nout.x) * t, z: P0.z + (a.nout.z + b.nout.z) * t };
    const sh = new THREE.Shape([P0, p1, mm, p3].map(p => new THREE.Vector2(M(p.x), -M(p.z))));
    const wmat = getMat((r.walls[i] && r.walls[i].fin) || r.fin.wall, { ns: 'wall', rough: 0.92 }), holder = new THREE.Group();
    [[0, Math.min(CUT, H), 0], [Math.min(CUT, H), H, 1]].forEach(([y0, y1, up]) => { if (y1 - y0 < 1e-3) return; const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false }), wmat); m.rotation.x = -Math.PI / 2; m.position.y = y0; m.castShadow = m.receiveShadow = true; m.userData.up = up; holder.add(m); });
    g.add(holder); v.walls[i].corner = holder;
  }
  r.items.forEach(it => buildItem(it, v)); r.lights.forEach(l => buildLamp(l, v));
  return v;
}
function scaleUV(g, k) { const uv = g.attributes.uv; if (!uv || k === 1) return; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k); uv.needsUpdate = true; }
function buildWindow(g, q, s, T) {
  const { u0, u1, v0, v1 } = q, w = u1 - u0, h = v1 - v0, ft = 0.065, fd = 0.07, zc = s * T * 0.55, F = fix('frame'), U = { up: 1 };
  bx(g, F, ft, h, fd, u0 + ft / 2, v0 + h / 2, zc, U); bx(g, F, ft, h, fd, u1 - ft / 2, v0 + h / 2, zc, U);
  bx(g, F, w, ft, fd, (u0 + u1) / 2, v1 - ft / 2, zc, U); bx(g, F, w, ft, fd, (u0 + u1) / 2, v0 + ft / 2, zc, U);
  if (w > 1.0) bx(g, F, ft * 0.9, h, fd, (u0 + u1) / 2, v0 + h / 2, zc, U);
  const gl = bx(g, fix('wglass'), w - 2 * ft, h - 2 * ft, 0.006, (u0 + u1) / 2, v0 + h / 2, zc, { up: 1 }); gl.castShadow = false; gl.receiveShadow = false;
  const sd = T * 0.55 + 0.06; bx(g, F, w + 0.1, 0.025, sd, (u0 + u1) / 2, v0 - 0.0125, s * (T * 0.55 - sd / 2));
}
function buildArch(g, q, s, T) { const { u0, u1, v1 } = q; bx(g, fix('frame'), u1 - u0 + 0.14, 0.07, 0.012, (u0 + u1) / 2, v1 + 0.035, -s * 0.006, { up: 1 }); }
function buildDoor(g, q, s, T, w) {
  const { u0, u1, v1 } = q, o = q.o, W = u1 - u0, jt = 0.03, F = fix('frame'), U = { up: 1 };
  bx(g, F, jt, v1, T, u0 + jt / 2, v1 / 2, s * T / 2, U); bx(g, F, jt, v1, T, u1 - jt / 2, v1 / 2, s * T / 2, U); bx(g, F, W, jt, T, (u0 + u1) / 2, v1 - jt / 2, s * T / 2, U);
  [-1, 1].forEach(side => {
    const z = side < 0 ? -s * 0.006 : s * (T + 0.006);
    bx(g, F, 0.07, v1 + 0.07, 0.012, u0 - 0.035, (v1 + 0.07) / 2, z, U); bx(g, F, 0.07, v1 + 0.07, 0.012, u1 + 0.035, (v1 + 0.07) / 2, z, U);
    bx(g, F, W + 0.14, 0.07, 0.012, (u0 + u1) / 2, v1 + 0.035, z, U);
  });
  const right = { x: -w.nout.z, z: w.nout.x }, uRight = (right.x * w.d.x + right.z * w.d.z) > 0;
  const atU0 = (o.hinge === 'L') === uRight, e = atU0 ? 1 : -1;
  const lw = W - 2 * jt - 0.006, lh = v1 - jt - 0.012, lt = 0.04;
  const pz = o.swing === 'out' ? s * (T - 0.022) : s * 0.022;
  const pivot = new THREE.Group(); pivot.position.set(atU0 ? u0 + jt + 0.003 : u1 - jt - 0.003, 0.008, pz); pivot.userData.up = 1; g.add(pivot);
  bx(pivot, getMat(o.color || '#efeae2', { ns: 'wall', rough: 0.45 }), lw, lh, lt, e * lw / 2, lh / 2, 0);
  const hm = fix('handle');
  [-1, 1].forEach(k => { bx(pivot, hm, 0.12, 0.02, 0.02, e * (lw - 0.08) - e * 0.04, 1.0, k * (lt / 2 + 0.025)); bx(pivot, hm, 0.02, 0.02, 0.025, e * (lw - 0.08), 1.0, k * (lt / 2 + 0.0125)); });
  const gsw = o.swing === 'out' ? s : -s, ang = -gsw * e * 1.65;
  const st = doorState.get(o.id) || { t: 0, target: 0 }; doorState.set(o.id, st);
  pivot.rotation.y = ang * ease(st.t); pivot.userData.door = o.id;
  doorObjs.set(o.id, { pivot, ang, st });
}

/* ============================== МЕБЕЛЬ ============================== */
function itemSpec(it, part) { return (it.mat && it.mat[part]) || (FURN[it.type] && FURN[it.type].parts[part]) || '#9aa4b1'; }
function buildItem(it, v) {
  v = v || RV.get(roomOfItem(it.id)?.id); if (!v) return;
  const old = itemObjs.get(it.id); if (old) { old.g.parent && old.g.parent.remove(old.g); disposeTree(old.g); }
  const g = new THREE.Group(), parts = { doors: [], drawers: [], slides: [], flaps: [] };
  const W = M(it.w), D = M(it.d), H = M(it.h);
  const MT = p => getMat(itemSpec(it, p), { ns: 'f', rough: p === 'fabric' ? 0.95 : p === 'top' ? 0.35 : 0.55 });
  const o = { g, parts, it, rv: v }; itemObjs.set(it.id, o);
  try {
    if (it.type === 'model') buildModel(o, W, D, H);
    else { (BUILD[it.type] || BUILD.box)(g, parts, W, D, H, MT, it); finalize(g); }
  } catch (e) { console.error(e); g.clear(); bx(g, MT('body'), W, H, D, 0, H / 2, 0); }
  g.traverse(c => c.userData.item = it.id);
  placeItem(g, it); v.g.add(g);
  const rt = runtime.get(it.id); if (rt) applyOpen(o, ease(rt.t));
  if (sel && sel.kind === 'item' && sel.id === it.id) addSelBox(o);
  reqShadow(); return o;
}
function placeItem(g, it) { g.position.set(M(it.x), M(it.elev || 0), M(it.z)); g.rotation.y = it.rot * DEG; }
const shift = (g, dx, dy, dz) => ({ add: c => { c.position.x += dx; c.position.y += dy; c.position.z += dz; g.add(c); } });   // «группа» со сдвигом для carcass
function carcass(g, B, W, D, H, t, plinth, I, opt = {}) {
  const cd = D - t, zc = -D / 2 + cd / 2;
  bx(g, B, t, H, cd, -W / 2 + t / 2, H / 2, zc); bx(g, B, t, H, cd, W / 2 - t / 2, H / 2, zc);
  bx(g, B, W, t, cd, 0, H - t / 2, zc);
  bx(g, I || B, W - 2 * t, t, cd, 0, plinth + t / 2, zc);
  if (plinth > 0) bx(g, opt.plinthMat || B, W - 2 * t, plinth, t, 0, plinth / 2, zc + cd / 2 - t * 1.5);
  bx(g, I || B, W, H, 0.004, 0, H / 2, -D / 2 + 0.002);
  return { cd, zc };
}
function hinged(g, parts, F, n, x0, W, y0, h, zf, t, opt = {}) {   // n дверок в ряд; ручки у свободного края
  const dw = W / n - 0.003;
  for (let k = 0; k < n; k++) {
    const left = opt.right ? false : (n === 1 ? true : k < n / 2);
    const hx = x0 + k * (W / n) + (left ? 0.0015 : W / n - 0.0015), e = left ? 1 : -1;
    const pv = new THREE.Group(); pv.position.set(hx, 0, zf); g.add(pv);
    bx(pv, F, dw, h - 0.004, t, e * dw / 2, y0 + h / 2, -t / 2);
    if (!opt.noHandle) bx(pv, fix('handle'), 0.012, Math.min(0.25, h * 0.4), 0.022, e * (dw - 0.035), opt.handleY ?? (y0 + h * 0.55), 0.011);
    parts.doors.push({ pivot: pv, ang: -e * (opt.ang || 1.75) });
  }
}
function drawers(g, parts, F, I, x0, W, y0, H, n, zf, depth, t) {
  const dh = H / n, cols = ['#d8cbb4', '#b2becc', '#8f5d5d', '#e9e6df', '#556070'];
  for (let k = 0; k < n; k++) {
    const dr = new THREE.Group(); g.add(dr); const yb = y0 + k * dh, iw = W - 0.03, ih = dh * 0.7;
    bx(dr, F, W - 0.004, dh - 0.004, t, x0 + W / 2, yb + dh / 2, zf - t / 2);
    bx(dr, I, 0.012, ih, depth, x0 + 0.015, yb + 0.01 + ih / 2, zf - t - depth / 2); bx(dr, I, 0.012, ih, depth, x0 + W - 0.015, yb + 0.01 + ih / 2, zf - t - depth / 2);
    bx(dr, I, iw, ih, 0.012, x0 + W / 2, yb + 0.01 + ih / 2, zf - t - depth + 0.006); bx(dr, I, iw, 0.008, depth, x0 + W / 2, yb + 0.014, zf - t - depth / 2);
    for (let i = 0; i < Math.max(1, Math.floor(iw / 0.16)); i++) rb(dr, getMat(cols[(i + k) % cols.length], { rough: 0.95 }), 0.13, ih * 0.55, depth * 0.7, 0.02, x0 + 0.09 + i * 0.16, yb + 0.018 + ih * 0.275, zf - t - depth / 2);
    bx(dr, fix('handle'), Math.min(0.16, W * 0.3), 0.014, 0.02, x0 + W / 2, yb + dh / 2, zf + 0.01);
    parts.drawers.push({ obj: dr, dist: depth * 0.8, k });
  }
}
function books(g, x0, x1, y, depth, zc, maxH) {
  const cols = ['#7d2e2e', '#2e4a7d', '#d9c9a3', '#3b6b4a', '#c66b2d', '#222222', '#e8e2d4', '#6b4a7d', '#a33b3b', '#476f8c']; let x = x0 + 0.01, i = 0, seed = Math.abs(Math.floor(x0 * 1000 + y * 777)) + 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  while (x < x1 - 0.04) { const w = 0.02 + rnd() * 0.03, h = Math.min(maxH, 0.18 + rnd() * 0.12); if (rnd() < 0.08) { x += 0.06; continue; } bx(g, getMat(cols[(i++ + Math.floor(rnd() * 10)) % cols.length], { rough: 0.8 }), w, h, depth * (0.7 + rnd() * 0.2), x + w / 2, y + h / 2, zc); x += w + 0.002; }
}
function clothes(g, x0, sw, H, cd, zz) { const cl = ['#5b6c84', '#c9b79c', '#7d4b4b', '#e3e0d8', '#394150', '#9b8f7a']; for (let i = 0; i < Math.floor((sw - 0.1) / 0.07); i++) { const hh = 0.85 + (i % 3) * 0.12; bx(g, getMat(cl[i % cl.length], { rough: 0.95 }), 0.02, hh, cd * 0.75, x0 + 0.06 + i * 0.07, H - 0.34 - hh / 2, zz).castShadow = false; } }
const LEGS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
const BUILD = {
  box(g, p, W, D, H, MT) { bx(g, MT('body'), W, H, D, 0, H / 2, 0); },
  bed1(...a) { BUILD.bed(...a); },
  bunk(g, p, W, D, H, MT) { const B = MT('body'), Ln = MT('linen'), t = 0.06;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => bx(g, B, t, H, t, a * (W / 2 - t / 2), H / 2, b * (D / 2 - t / 2)));
    [0.25, H * 0.6].forEach(y => { bx(g, B, W, 0.12, 0.03, 0, y, D / 2 - 0.015); bx(g, B, W, 0.12, 0.03, 0, y, -D / 2 + 0.015); bx(g, B, 0.03, 0.12, D, -W / 2 + 0.015, y, 0); bx(g, B, 0.03, 0.12, D, W / 2 - 0.015, y, 0);
      rb(g, Ln, W - 0.1, 0.16, D - 0.1, 0.04, 0, y + 0.1, 0); rb(g, Ln, W - 0.3, 0.1, 0.35, 0.04, 0, y + 0.22, -D / 2 + 0.3); });
    bx(g, B, W, 0.15, 0.03, 0, H - 0.1, D / 2 - 0.015); for (let y = 0.45; y < H * 0.6; y += 0.28) bx(g, B, 0.04, 0.03, 0.03, W / 2 - 0.02, y, D / 2 - 0.2); },
  vanity(g, parts, W, D, H, MT) { const B = MT('body'); bx(g, MT('top'), W, 0.03, D, 0, H - 0.015, 0); LEGS.forEach(([a, b]) => bx(g, B, 0.035, H - 0.18, 0.035, a * (W / 2 - 0.03), (H - 0.18) / 2, b * (D / 2 - 0.03)));
    const t = 0.018; bx(g, B, W - 0.04, 0.15, D - 0.04, 0, H - 0.105, 0); drawers(g, parts, MT('front'), fix('inner'), -W / 2 + 0.03, W - 0.06, H - 0.18, 0.15, 1, D / 2, D - 0.08, t);
    bx(g, B, W * 0.7, 0.8, 0.025, 0, H + 0.45, -D / 2 + 0.03); bx(g, fix('mirror'), W * 0.7 - 0.04, 0.76, 0.004, 0, H + 0.45, -D / 2 + 0.045); },
  cornersofa(g, p, W, D, H, MT) { const B = MT('body'), Fb = MT('fabric'), seatD = 0.95, leg = 0.08, base = 0.2, back = 0.22, seatH = 0.44;
    rb(g, B, W, base, seatD, 0.03, 0, leg + base / 2, -D / 2 + seatD / 2); rb(g, B, seatD, base, D - seatD, 0.03, W / 2 - seatD / 2, leg + base / 2, seatD / 2);
    rb(g, Fb, W, H - leg, back, 0.05, 0, leg + (H - leg) / 2, -D / 2 + back / 2); rb(g, Fb, 0.2, H * 0.75 - leg, seatD, 0.05, -W / 2 + 0.1, leg + (H * 0.75 - leg) / 2, -D / 2 + seatD / 2);
    const n = Math.max(1, Math.round((W - seatD - 0.2) / 0.7)), cw = (W - seatD - 0.2) / n;
    for (let i = 0; i < n; i++) rb(g, Fb, cw - 0.01, seatH - leg - base + 0.04, seatD - back - 0.02, 0.06, -W / 2 + 0.2 + cw * (i + 0.5), leg + base + (seatH - leg - base) / 2, -D / 2 + back + (seatD - back) / 2);
    rb(g, Fb, seatD - 0.02, seatH - leg - base + 0.04, D - back - 0.02, 0.06, W / 2 - seatD / 2, leg + base + (seatH - leg - base) / 2, back / 2 + 0.0);
    LEGS.forEach(([a, b]) => bx(g, fix('steel'), 0.04, leg, 0.04, a * (W / 2 - 0.08), leg / 2, b * (D / 2 - 0.08))); },
  coffeetable(g, p, W, D, H, MT) { bx(g, MT('top'), W, 0.03, D, 0, H - 0.015, 0); bx(g, MT('top'), W - 0.06, 0.02, D - 0.06, 0, 0.12, 0); LEGS.forEach(([a, b]) => bx(g, MT('body'), 0.025, H - 0.03, 0.025, a * (W / 2 - 0.03), (H - 0.03) / 2, b * (D / 2 - 0.03))); },
  roundtable(g, p, W, D, H, MT) { const r = Math.min(W, D) / 2; cyl(g, MT('top'), r, r, 0.03, 0, H - 0.015, 0, 'y', 40); cyl(g, MT('body'), 0.04, 0.05, H - 0.03, 0, (H - 0.03) / 2, 0); cyl(g, MT('body'), r * 0.45, r * 0.5, 0.03, 0, 0.015, 0, 'y', 32); },
  pouf(g, p, W, D, H, MT) { const r = Math.min(W, D) / 2; cyl(g, MT('fabric'), r * 0.97, r, H - 0.02, 0, (H - 0.02) / 2, 0, 'y', 32); cyl(g, MT('fabric'), r * 0.9, r * 0.97, 0.03, 0, H - 0.015, 0, 'y', 32); },
  openshelf(g, p, W, D, H, MT) { const B = MT('body'), T = MT('top'); LEGS.forEach(([a, b]) => bx(g, B, 0.02, H, 0.02, a * (W / 2 - 0.01), H / 2, b * (D / 2 - 0.01)));
    const n = Math.max(3, Math.round(H / 0.4)); for (let i = 0; i < n; i++) { const y = 0.05 + i * (H - 0.08) / (n - 1); bx(g, T, W - 0.01, 0.022, D - 0.01, 0, y, 0); if (i > 0 && i < n - 1 && i % 2) books(g, -W / 2 + 0.03, W / 2 - 0.1, y + 0.011, D * 0.8, 0, 0.3); } },
  curtain(g, p, W, D, H, MT) { const F = MT('fabric'); cyl(g, MT('body'), 0.012, 0.012, W + 0.2, 0, H - 0.04, 0, 'x');
    [-1, 1].forEach(side => { const pw = W * 0.3, n = 7; for (let i = 0; i < n; i++) { const x = side * (W / 2 - pw / 2) + (i - (n - 1) / 2) * pw / n; bx(g, F, pw / n + 0.01, H - 0.08, 0.012, x, (H - 0.08) / 2, (i % 2 ? 1 : -1) * 0.018); } }); },
  painting(g, p, W, D, H, MT) { bx(g, MT('body'), W, H, D, 0, H / 2, 0); bx(g, getMat('#f3f0ea', { rough: 0.8 }), W - 0.05, H - 0.05, 0.004, 0, H / 2, D / 2 + 0.001);
    bx(g, MT('front'), W * 0.6, H * 0.55, 0.004, 0, H * 0.52, D / 2 + 0.003); bx(g, getMat('#2e4a7d', { rough: 0.8 }), W * 0.3, H * 0.25, 0.004, W * 0.1, H * 0.4, D / 2 + 0.005); },
  plant(g, p, W, D, H, MT) { const r = Math.min(W, D) / 2, ph = Math.min(0.45, H * 0.38), L = MT('fabric');
    cyl(g, MT('body'), r * 0.75, r * 0.6, ph, 0, ph / 2, 0, 'y', 28); cyl(g, getMat('#3a2c24', { rough: 1 }), r * 0.7, r * 0.7, 0.02, 0, ph - 0.01, 0, 'y', 24); cyl(g, getMat('#5b4636', { rough: 0.9 }), 0.015, 0.02, H - ph - 0.15, 0, ph + (H - ph - 0.15) / 2, 0, 'y', 8);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, rr = r * (0.2 + rnd() * 0.8), y = ph + 0.15 + rnd() * (H - ph - 0.3), sz = r * (0.45 + rnd() * 0.4); const m = new THREE.Mesh(new THREE.IcosahedronGeometry(sz, 1), L); m.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr); m.scale.set(1, 0.75, 1); m.castShadow = m.receiveShadow = true; g.add(m); } },
  roundrug(g, p, W, D, H, MT) { const h = Math.max(0.008, H); cyl(g, MT('fabric'), W / 2, W / 2, h, 0, h / 2, 0, 'y', 48).castShadow = false; },
  monitor(g, p, W, D, H, MT) { const B = MT('body'); bx(g, B, W, H * 0.62, 0.02, 0, H * 0.62, -D / 2 + 0.06); bx(g, fix('dglass'), W - 0.012, H * 0.62 - 0.012, 0.003, 0, H * 0.62, -D / 2 + 0.071);
    bx(g, B, 0.04, H * 0.35, 0.02, 0, H * 0.18, -D / 2 + 0.04); bx(g, B, 0.22, 0.012, D * 0.8, 0, 0.006, 0); bx(g, getMat('#2a2b2f', { rough: 0.6 }), W * 0.7, 0.015, 0.14, 0, 0.0075, D / 2 + 0.06); },
  tallcab(g, parts, W, D, H, MT) { const t = 0.018, B = MT('body'), I = fix('inner'), { cd, zc } = carcass(g, B, W, D, H, t, 0.06, I);
    for (let y = 0.4; y < H - 0.2; y += 0.38) { bx(g, I, W - 2 * t, t, cd - 0.02, 0, y, zc); books(g, -W / 2 + t + 0.01, W / 2 - t - 0.04, y + t / 2, cd * 0.7, zc, 0.3); }
    hinged(g, parts, MT('front'), 1, -W / 2, W, 0.003, H - 0.006, D / 2, t); },
  island(g, parts, W, D, H, MT) { const half = D / 2 - 0.02; [-1, 1].forEach(sd => { const sub = new THREE.Group(); sub.rotation.y = sd > 0 ? 0 : Math.PI; sub.position.z = sd * D / 4; g.add(sub);
      kitchenBase(sub, parts, W, half, H - 0.04, MT, sd > 0 ? 'drawers' : 'doors'); sub.children.slice().forEach(c => { if (c.isMesh && c.position.y > H - 0.1) { sub.remove(c); } }); });
    bx(g, MT('top'), W + 0.06, 0.04, D + 0.06, 0, H - 0.02, 0); },
  barcounter(g, p, W, D, H, MT) { bx(g, MT('top'), W, 0.04, D, 0, H - 0.02, 0); bx(g, MT('body'), 0.06, H - 0.04, 0.06, -W / 2 + 0.1, (H - 0.04) / 2, 0); bx(g, MT('body'), 0.06, H - 0.04, 0.06, W / 2 - 0.1, (H - 0.04) / 2, 0); bx(g, MT('body'), W - 0.2, 0.03, 0.03, 0, 0.25, 0); },
  barstool(g, p, W, D, H, MT) { const r = Math.min(W, D) / 2, sh = H * 0.76; cyl(g, MT('fabric'), r * 0.9, r * 0.85, 0.07, 0, sh, 0, 'y', 28); cyl(g, MT('body'), 0.025, 0.025, sh - 0.03, 0, (sh - 0.03) / 2, 0);
    cyl(g, MT('body'), r * 0.8, r * 0.8, 0.02, 0, 0.01, 0, 'y', 28); const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.6, 0.01, 6, 24), MT('body')); ring.rotation.x = Math.PI / 2; ring.position.y = sh * 0.4; g.add(ring);
    rb(g, MT('fabric'), W * 0.85, H - sh - 0.04, 0.05, 0.02, 0, sh + (H - sh) / 2, -D / 2 + 0.05); },
  stool(g, p, W, D, H, MT) { cyl(g, MT('top'), W / 2, W / 2, 0.03, 0, H - 0.015, 0, 'y', 28); [0, 1, 2, 3].forEach(i => { const a = i * Math.PI / 2 + Math.PI / 4; bx(g, MT('body'), 0.03, H - 0.03, 0.03, Math.cos(a) * W * 0.32, (H - 0.03) / 2, Math.sin(a) * W * 0.32); }); },
  dishwasher(g, parts, W, D, H, MT) { const B = MT('body'), I = getMat('#c9ced3', { rough: 0.35, metal: 0.6 }); bx(g, fix('plinth'), W - 0.004, 0.1, 0.02, 0, 0.05, D / 2 - 0.05);
    bx(g, I, W - 0.02, H - 0.12, D - 0.06, 0, 0.1 + (H - 0.12) / 2, -0.03); [0.3, 0.6].forEach(y => { for (let x = -W / 2 + 0.06; x < W / 2 - 0.04; x += 0.04) bx(g, fix('chrome'), 0.004, 0.08, D - 0.12, x, y, -0.03); });
    const pv = new THREE.Group(); pv.position.set(0, 0.1, D / 2 - 0.02); g.add(pv); bx(pv, MT('front'), W - 0.004, H - 0.1, 0.02, 0, (H - 0.1) / 2, -0.01); bx(pv, fix('handle'), W * 0.5, 0.015, 0.02, 0, H - 0.16, 0.012); parts.flaps.push({ pivot: pv, ang: 1.4 }); },
  ovencol(g, parts, W, D, H, MT) { const t = 0.018, B = MT('body'), F = MT('front'), { cd, zc } = carcass(g, B, W, D, H, t, 0.1, fix('inner'), { plinthMat: fix('plinth') });
    const oy = 0.75, oh = 0.6, my = oy + oh + 0.02, mh = 0.38;
    hinged(g, parts, F, 1, -W / 2, W, 0.1, oy - 0.1 - 0.004, D / 2, t, { handleY: oy - 0.08 });
    bx(g, fix('black'), W - 0.05, oh - 0.02, cd - 0.05, 0, oy + oh / 2, zc); const pv = new THREE.Group(); pv.position.set(0, oy, D / 2); g.add(pv);
    bx(pv, fix('black'), W - 0.004, oh, 0.025, 0, oh / 2, -0.0125); bx(pv, fix('dglass'), W - 0.12, oh * 0.55, 0.004, 0, oh * 0.48, 0.002); bx(pv, fix('steel'), W * 0.7, 0.018, 0.025, 0, oh - 0.05, 0.03); parts.flaps.push({ pivot: pv, ang: 1.45 });
    bx(g, fix('black'), W - 0.05, mh - 0.02, cd - 0.1, 0, my + mh / 2, zc); const mv = new THREE.Group(); mv.position.set(-W / 2 + 0.002, 0, D / 2); g.add(mv);
    bx(mv, fix('black'), W - 0.004, mh, 0.025, W / 2, my + mh / 2, -0.0125); bx(mv, fix('dglass'), W * 0.6, mh * 0.6, 0.004, W * 0.4, my + mh / 2, 0.002); parts.doors.push({ pivot: mv, ang: -1.6 });
    hinged(g, parts, F, 1, -W / 2, W, my + mh + 0.02, H - my - mh - 0.022, D / 2, t, { handleY: my + mh + 0.08 }); },
  microwave(g, parts, W, D, H, MT) { const B = MT('body'); bx(g, B, W, H, D - 0.02, 0, H / 2, -0.01); bx(g, fix('black'), W * 0.72, H - 0.04, D - 0.06, -W * 0.12, H / 2, -0.015);
    const pv = new THREE.Group(); pv.position.set(-W / 2, 0, D / 2); g.add(pv); bx(pv, fix('dglass'), W * 0.74, H - 0.02, 0.02, W * 0.37, H / 2, -0.01); parts.doors.push({ pivot: pv, ang: -1.5 });
    bx(g, getMat('#2a2b2f', { rough: 0.5 }), W * 0.22, H - 0.04, 0.005, W / 2 - W * 0.13, H / 2, D / 2 - 0.01); },
  coffee(g, p, W, D, H, MT) { const B = MT('body'); rb(g, B, W, H, D, 0.02, 0, H / 2, 0); bx(g, fix('steel'), W * 0.6, 0.012, D * 0.35, 0, 0.03, D * 0.25); cyl(g, fix('ceramic'), 0.035, 0.03, 0.07, 0, 0.07, D * 0.25); cyl(g, fix('chrome'), 0.012, 0.012, 0.04, 0, H * 0.55, D / 2 - 0.02); },
  fridge2(g, parts, W, D, H, MT) { const B = MT('body'), I = getMat('#f6f7f8', { rough: 0.4 }), t = 0.03, dz = D - 0.06;
    bx(g, B, t, H, dz, -W / 2 + t / 2, H / 2, -0.03); bx(g, B, t, H, dz, W / 2 - t / 2, H / 2, -0.03); bx(g, B, W, t, dz, 0, H - t / 2, -0.03); bx(g, B, W, 0.05, dz, 0, 0.025, -0.03); bx(g, B, W, H, t, 0, H / 2, -D / 2 + t / 2); bx(g, I, 0.02, H - 0.1, dz, -W * 0.08, H / 2, -0.03);
    for (let y = 0.4; y < H - 0.15; y += 0.32) bx(g, fix('glass'), W - 2 * t - 0.01, 0.008, dz - 0.06, 0, y, -0.06).castShadow = false;
    [[-W / 2, W * 0.42, -1.7], [W / 2, W * 0.58, 1.7]].forEach(([hx, dw, ang]) => { const pv = new THREE.Group(); pv.position.set(hx, 0, D / 2 - 0.03); g.add(pv); const e = hx < 0 ? 1 : -1;
      bx(pv, B, dw - 0.004, H - 0.06, 0.05, e * dw / 2, 0.03 + (H - 0.06) / 2, -0.025); bx(pv, fix('steel'), 0.02, 0.6, 0.03, e * (dw - 0.04), H * 0.55, 0.015); parts.doors.push({ pivot: pv, ang: -e * 1.7 }); }); },
  dryer(...a) { BUILD.washer(...a); },
  ac(g, p, W, D, H, MT) { const B = MT('body'); rb(g, B, W, H, D, 0.03, 0, H / 2, 0); bx(g, getMat('#d7d9dc', { rough: 0.4 }), W - 0.06, 0.012, 0.004, 0, 0.04, D / 2 - 0.002); for (let i = 0; i < 6; i++) bx(g, getMat('#cfd2d5', { rough: 0.5 }), W - 0.08, 0.004, 0.06, 0, 0.012, D / 2 - 0.05 - i * 0.008); },
  radiator(g, p, W, D, H, MT) { const B = MT('body'), n = Math.max(3, Math.round(W / 0.08)); for (let i = 0; i < n; i++) rb(g, B, W / n - 0.008, H, D, 0.01, -W / 2 + W / n * (i + 0.5), H / 2, 0);
    cyl(g, fix('chrome'), 0.008, 0.008, 0.08, W / 2 + 0.02, H - 0.05, 0); },
  boiler(g, p, W, D, H, MT) { const r = Math.min(W, D) / 2; cyl(g, MT('body'), r, r, H, 0, H / 2, 0, 'y', 32); cyl(g, fix('chrome'), 0.012, 0.012, 0.12, -0.08, -0.06, 0); cyl(g, fix('chrome'), 0.012, 0.012, 0.12, 0.08, -0.06, 0); cyl(g, fix('dglass'), 0.04, 0.04, 0.01, 0, H * 0.3, r, 'z'); },
  wallsink(g, p, W, D, H, MT) { const B = MT('body'); rb(g, B, W, H, D, 0.03, 0, H / 2, 0); bx(g, getMat('#dde3e7', { rough: 0.1 }), W - 0.1, 0.004, D - 0.15, 0, H + 0.001, 0.02); cyl(g, fix('chrome'), 0.013, 0.013, 0.16, 0, H + 0.08, -D / 2 + 0.05); cyl(g, fix('chrome'), 0.01, 0.01, 0.1, 0, H + 0.15, -D / 2 + 0.1, 'z'); },
  walltoilet(g, p, W, D, H, MT) { const B = MT('body'); bx(g, MT('front'), W + 0.1, H, 0.2, 0, H / 2, -D / 2 + 0.1); bx(g, fix('chrome'), 0.22, 0.15, 0.01, 0, H * 0.82, -D / 2 + 0.205);
    rb(g, B, W * 0.75, 0.3, D - 0.2, 0.07, 0, 0.27, 0.1); rb(g, B, W * 0.8, 0.025, D - 0.22, 0.012, 0, 0.43, 0.1); },
  towelrail(g, p, W, D, H, MT) { const B = MT('body'); cyl(g, B, 0.014, 0.014, H, -W / 2 + 0.02, H / 2, 0); cyl(g, B, 0.014, 0.014, H, W / 2 - 0.02, H / 2, 0); for (let y = 0.05; y < H; y += H / 7) cyl(g, B, 0.01, 0.01, W - 0.04, 0, y, 0, 'x'); },
  bathcab(g, parts, W, D, H, MT) { const t = 0.016, B = MT('body'), { cd, zc } = carcass(g, B, W, D, H, t, 0.04, fix('inner')); for (let y = 0.4; y < H - 0.1; y += 0.32) bx(g, fix('inner'), W - 2 * t, t, cd - 0.02, 0, y, zc); hinged(g, parts, MT('front'), 1, -W / 2, W, 0.003, H - 0.006, D / 2, t); },
  basket(g, p, W, D, H, MT) { rb(g, MT('body'), W, H, D, 0.03, 0, H / 2, 0); rb(g, getMat('#e8e4dc', { rough: 0.95 }), W * 0.9, 0.06, D * 0.9, 0.02, 0, H - 0.01, 0); },
  shoecab(g, parts, W, D, H, MT) { const t = 0.018, B = MT('body'), { cd, zc } = carcass(g, B, W, D, H, t, 0.05, fix('inner'));
    for (let y = 0.3; y < H - 0.1; y += 0.3) bx(g, fix('inner'), W - 2 * t, t, cd - 0.02, 0, y, zc); hinged(g, parts, MT('front'), W > 0.6 ? 2 : 1, -W / 2, W, 0.05, H - 0.054, D / 2, t, { handleY: H - 0.1 }); },
  coatstand(g, p, W, D, H, MT) { const B = MT('body'); cyl(g, B, 0.02, 0.025, H, 0, H / 2, 0, 'y', 12); [0, 1, 2].forEach(i => { const a = i * 2.094; bx(g, B, 0.03, 0.03, W * 0.5, Math.cos(a) * W * 0.22, 0.02, Math.sin(a) * W * 0.22).rotation.y = -a + Math.PI / 2; });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; cyl(g, B, 0.008, 0.008, 0.14, Math.cos(a) * 0.06, H - 0.12, Math.sin(a) * 0.06, 'x').rotation.y = -a; } },
  floormirror(g, p, W, D, H, MT) { const pv = new THREE.Group(); pv.rotation.x = -0.12; pv.position.z = 0.05; g.add(pv); bx(pv, MT('body'), W, H, D, 0, H / 2, 0); bx(pv, fix('mirror'), W - 0.05, H - 0.05, 0.004, 0, H / 2, D / 2 + 0.001); },
  wardrobe(g, parts, W, D, H, MT) {
    const t = 0.018, B = MT('body'), F = MT('front'), I = fix('inner'), plinth = 0.08, { cd, zc } = carcass(g, B, W, D, H, t, plinth, I);
    const n = W > 1.25 ? (W > 1.9 ? 3 : 2) : 1, sw = (W - 2 * t) / n;
    for (let k = 1; k < n; k++) bx(g, I, t, H - plinth - 2 * t, cd - 0.01, -W / 2 + t + sw * k, plinth + t + (H - plinth - 2 * t) / 2, zc - 0.005);
    for (let k = 0; k < n; k++) {
      const x0 = -W / 2 + t + sw * k, xc = x0 + sw / 2;
      if (k === n - 1) { cyl(g, fix('chrome'), 0.012, 0.012, sw - 0.02, xc, H - 0.32, zc, 'x'); bx(g, I, sw - 0.01, t, cd - 0.02, xc, H - 0.25, zc); clothes(g, x0, sw, H, cd, zc); }
      else { let j = 0; for (let y = plinth + 0.35; y < H - 0.2; y += 0.36, j++) { bx(g, I, sw - 0.004, t, cd - 0.02, xc, y, zc); if ((j + k) % 3 !== 2) books(g, x0 + 0.02, x0 + sw - 0.05, y + t / 2, cd * 0.8, zc, 0.3); } }
    }
    hinged(g, parts, F, n, -W / 2, W, 0.003, H - 0.006, D / 2, t);
  },
  slider(g, parts, W, D, H, MT) {
    const t = 0.018, B = MT('body'), F = MT('front'), I = fix('inner'), plinth = 0.06, CD = D - 0.06, { cd, zc } = carcass(shift(g, 0, 0, -0.03), B, W, CD, H, t, plinth, I);
    const n = W > 2.2 ? 3 : 2, sw = (W - 2 * t) / n, zz = zc - 0.03;
    for (let k = 1; k < n; k++) bx(g, I, t, H - plinth - 2 * t, cd - 0.01, -W / 2 + t + sw * k, plinth + t + (H - plinth - 2 * t) / 2, zz);
    for (let k = 0; k < n; k++) { const x0 = -W / 2 + t + sw * k, xc = x0 + sw / 2;
      if (k % 2 === 0) { cyl(g, fix('chrome'), 0.012, 0.012, sw - 0.02, xc, H - 0.32, zz, 'x'); clothes(g, x0, sw, H, cd, zz); }
      else for (let y = plinth + 0.35; y < H - 0.2; y += 0.38) bx(g, I, sw - 0.004, t, cd - 0.02, xc, y, zz); }
    bx(g, fix('steel'), W, 0.02, 0.06, 0, H - 0.01, D / 2 - 0.03); bx(g, fix('steel'), W, 0.012, 0.06, 0, 0.006, D / 2 - 0.03);
    const dw = W / n + 0.02, stepX = (W - dw) / (n - 1);
    for (let k = 0; k < n; k++) { const sl = new THREE.Group(); g.add(sl); const zr = D / 2 - 0.015 - (k % 2) * 0.03, cx = -W / 2 + dw / 2 + k * stepX;
      bx(sl, F, dw, H - 0.04, 0.02, cx, H / 2, zr); bx(sl, fix('steel'), 0.02, H - 0.04, 0.025, cx + (k === 0 ? dw / 2 - 0.01 : -dw / 2 + 0.01), H / 2, zr);
      parts.slides.push({ obj: sl, dx: k === 0 ? stepX * 0.95 : 0 }); }
  },
  dresser(g, parts, W, D, H, MT, it) { const t = 0.018, B = MT('body'), F = MT('front'), I = fix('inner'), plinth = 0.06, { cd } = carcass(g, B, W, D, H, t, plinth, B);
    const n = it.type === 'nightstand' ? 2 : clamp(Math.round((H - plinth - t) / 0.2), 2, 6); drawers(g, parts, F, I, -W / 2 + t, W - 2 * t, plinth + t, H - plinth - 2 * t, n, D / 2, cd - 0.04, t); },
  nightstand(...a) { BUILD.dresser(...a); },
  bed(g, p, W, D, H, MT) {
    const B = MT('body'), Fb = MT('fabric'), Ln = MT('linen'), hb = 0.08, fh = 0.32, mh = 0.22, L = D - hb;
    bx(g, B, W, fh - 0.06, L, 0, 0.06 + (fh - 0.06) / 2, hb / 2);
    LEGS.forEach(([a, b]) => bx(g, B, 0.06, 0.06, 0.06, a * (W / 2 - 0.05), 0.03, hb / 2 + b * (L / 2 - 0.05)));
    rb(g, Ln, W - 0.04, mh, L - 0.04, 0.05, 0, fh + mh / 2, hb / 2); rb(g, Fb, W - 0.02, 0.05, L * 0.62, 0.025, 0, fh + mh + 0.02, hb / 2 + L * 0.19);
    const hh = Math.max(H, fh + mh + 0.3); rb(g, Fb, W + 0.04, hh, hb, 0.03, 0, hh / 2, -D / 2 + hb / 2);
    const np = W > 1.3 ? 2 : 1, pw = np === 2 ? (W - 0.2) / 2 : W - 0.2;
    for (let i = 0; i < np; i++) rb(g, Ln, pw, 0.13, 0.42, 0.06, np === 1 ? 0 : (i ? 1 : -1) * (pw / 2 + 0.04), fh + mh + 0.07, -D / 2 + hb + 0.28);
  },
  sofa(g, p, W, D, H, MT) {
    const B = MT('body'), Fb = MT('fabric'), leg = 0.08, base = 0.2, arm = Math.min(0.2, W * 0.18), seatH = 0.44, backD = 0.22;
    LEGS.forEach(([a, b]) => bx(g, fix('steel'), 0.04, leg, 0.04, a * (W / 2 - 0.08), leg / 2, b * (D / 2 - 0.08)));
    rb(g, B, W, base, D, 0.03, 0, leg + base / 2, 0);
    rb(g, Fb, arm, H * 0.75 - leg, D, 0.05, -W / 2 + arm / 2, leg + (H * 0.75 - leg) / 2, 0); rb(g, Fb, arm, H * 0.75 - leg, D, 0.05, W / 2 - arm / 2, leg + (H * 0.75 - leg) / 2, 0);
    rb(g, Fb, W - 2 * arm, H - leg, backD, 0.05, 0, leg + (H - leg) / 2, -D / 2 + backD / 2);
    const n = Math.max(1, Math.round((W - 2 * arm) / 0.7)), cw = (W - 2 * arm) / n;
    for (let i = 0; i < n; i++) { rb(g, Fb, cw - 0.01, seatH - leg - base + 0.04, D - backD - 0.02, 0.06, -W / 2 + arm + cw * (i + 0.5), leg + base + (seatH - leg - base) / 2, backD / 2);
      rb(g, Fb, cw - 0.03, H - seatH - 0.05, 0.16, 0.07, -W / 2 + arm + cw * (i + 0.5), seatH + (H - seatH - 0.05) / 2, -D / 2 + backD + 0.06).rotation.x = -0.12; }
  },
  armchair(...a) { BUILD.sofa(...a); },
  tvstand(g, parts, W, D, H, MT) { const t = 0.018, B = MT('body'), F = MT('front'), leg = 0.1, { cd, zc } = carcass(shift(g, 0, leg, 0), B, W, D, H - leg, t, 0, B);
    LEGS.forEach(([a, b]) => bx(g, fix('black'), 0.03, leg, 0.03, a * (W / 2 - 0.05), leg / 2, b * (D / 2 - 0.05)));
    const sec = W / 3; bx(g, B, t, H - leg - 2 * t, cd, -W / 2 + sec, leg + (H - leg) / 2, zc); bx(g, B, t, H - leg - 2 * t, cd, W / 2 - sec, leg + (H - leg) / 2, zc);
    hinged(g, parts, F, 1, -W / 2, sec, leg, H - leg - 0.004, D / 2, t); hinged(g, parts, F, 1, W / 2 - sec, sec, leg, H - leg - 0.004, D / 2, t, { right: true });
    books(g, -sec / 2 + 0.03, sec / 2 - 0.03, leg + t, cd * 0.7, zc, H - leg - 0.06); },
  tv(g, p, W, D, H, MT, it) { const B = MT('body'), d = Math.min(D, 0.05); bx(g, B, W, H, d, 0, H / 2, -D / 2 + d / 2); bx(g, fix('dglass'), W - 0.012, H - 0.012, 0.004, 0, H / 2, -D / 2 + d + 0.002);
    if ((it.elev || 0) < 40) { bx(g, B, 0.3, 0.012, 0.22, 0, 0.006, 0); bx(g, B, 0.05, 0.1, 0.03, 0, 0.05, -D / 2 + 0.02); } },
  bookcase(g, p, W, D, H, MT) { const t = 0.02, B = MT('body');
    bx(g, B, t, H, D, -W / 2 + t / 2, H / 2, 0); bx(g, B, t, H, D, W / 2 - t / 2, H / 2, 0); bx(g, B, W, H, 0.006, 0, H / 2, -D / 2 + 0.003);
    const n = Math.max(2, Math.round(H / 0.36)), sh = (H - t) / n; for (let i = 0; i <= n; i++) { const y = i * sh + t / 2; bx(g, B, W - 2 * t, t, D, 0, y, 0); if (i < n && (i % 2 === 0 || i === 1)) books(g, -W / 2 + t, W / 2 - t, y + t / 2, D * 0.85, 0.01, sh - 0.04); } },
  table(g, p, W, D, H, MT) { bx(g, MT('top'), W, 0.03, D, 0, H - 0.015, 0); LEGS.forEach(([a, b]) => bx(g, MT('body'), 0.05, H - 0.03, 0.05, a * (W / 2 - 0.06), (H - 0.03) / 2, b * (D / 2 - 0.06))); },
  chair(g, p, W, D, H, MT) { const B = MT('body'), Fb = MT('fabric'), sh = Math.min(0.46, H * 0.5);
    rb(g, Fb, W, 0.05, D * 0.9, 0.02, 0, sh, D * 0.05); LEGS.forEach(([a, b]) => bx(g, B, 0.035, sh - 0.025, 0.035, a * (W / 2 - 0.03), (sh - 0.025) / 2, b * (D / 2 - 0.04)));
    bx(g, B, 0.035, H - sh, 0.035, -(W / 2 - 0.03), sh + (H - sh) / 2, -(D / 2 - 0.04)); bx(g, B, 0.035, H - sh, 0.035, W / 2 - 0.03, sh + (H - sh) / 2, -(D / 2 - 0.04)); rb(g, Fb, W, 0.2, 0.03, 0.01, 0, H - 0.12, -(D / 2 - 0.04)); },
  rug(g, p, W, D, H, MT) { const h = Math.max(0.008, H); rb(g, MT('fabric'), W, h, D, 0.003, 0, h / 2, 0).castShadow = false; },
  desk(g, parts, W, D, H, MT) { const t = 0.02, B = MT('body'), F = MT('front'); bx(g, MT('top'), W, 0.03, D, 0, H - 0.015, 0);
    bx(g, B, t, H - 0.03, D - 0.04, -W / 2 + t / 2 + 0.01, (H - 0.03) / 2, 0); const pw = Math.min(0.42, W * 0.36), px = W / 2 - pw / 2 - 0.01;
    carcass(shift(g, px, 0, 0), B, pw, D - 0.04, H - 0.03, t, 0.04, B);
    drawers(g, parts, F, fix('inner'), px - pw / 2 + t, pw - 2 * t, 0.04 + t, H - 0.03 - 0.04 - 2 * t, 3, (D - 0.04) / 2, D - 0.14, t); bx(g, B, W - pw, 0.2, t, -pw / 2, H - 0.13, -D / 2 + 0.05); },
  shelf(g, p, W, D, H, MT) { const t = 0.018, B = MT('body'); bx(g, B, W, t, D, 0, t / 2, 0); bx(g, B, W, t, D, 0, H - t / 2, 0); bx(g, B, t, H, D, -W / 2 + t / 2, H / 2, 0); bx(g, B, t, H, D, W / 2 - t / 2, H / 2, 0); bx(g, B, W, H, 0.004, 0, H / 2, -D / 2 + 0.002); books(g, -W / 2 + t, W / 2 - t - 0.2, t, D * 0.8, 0, H - 2 * t - 0.01); },
  kbase(g, parts, W, D, H, MT) { kitchenBase(g, parts, W, D, H, MT, 'doors'); },
  kdrawers(g, parts, W, D, H, MT) { kitchenBase(g, parts, W, D, H, MT, 'drawers'); },
  ksink(g, parts, W, D, H, MT) { kitchenBase(g, parts, W, D, H, MT, 'sink'); },
  kstove(g, parts, W, D, H, MT) { kitchenBase(g, parts, W, D, H, MT, 'stove'); },
  kwall(g, parts, W, D, H, MT) { const t = 0.016, B = MT('body'), F = MT('front'), I = fix('inner'), { cd, zc } = carcass(g, B, W, D, H, t, 0, I);
    bx(g, I, W - 2 * t, t, cd - 0.02, 0, H / 2, zc); hinged(g, parts, F, W > 0.55 ? 2 : 1, -W / 2, W, 0.002, H - 0.004, D / 2, t, { handleY: 0.06 });
    for (let i = 0; i < 3; i++) cyl(g, getMat(['#f2f2f0', '#d9e2ea', '#efe7da'][i], { rough: 0.3 }), 0.045, 0.04, 0.1, -W / 2 + 0.1 + i * 0.12, t + 0.05, zc); },
  fridge(g, parts, W, D, H, MT) { const B = MT('body'), I = getMat('#f6f7f8', { rough: 0.4 }), t = 0.03, dz = D - 0.06;
    bx(g, B, t, H, dz, -W / 2 + t / 2, H / 2, -0.03); bx(g, B, t, H, dz, W / 2 - t / 2, H / 2, -0.03); bx(g, B, W, t, dz, 0, H - t / 2, -0.03); bx(g, B, W, 0.05, dz, 0, 0.025, -0.03); bx(g, B, W, H, t, 0, H / 2, -D / 2 + t / 2);
    const fz = H * 0.35; bx(g, I, W - 2 * t, 0.04, dz, 0, fz, -0.03); bx(g, I, W - 2 * t, H - 0.1, 0.005, 0, H / 2, -D / 2 + t + 0.003);
    for (let y = fz + 0.3; y < H - 0.15; y += 0.3) bx(g, fix('glass'), W - 2 * t - 0.01, 0.008, dz - 0.06, 0, y, -0.06).castShadow = false;
    cyl(g, getMat('#c33333', { rough: 0.5 }), 0.035, 0.035, 0.12, -0.12, fz + 0.36, -0.1); cyl(g, getMat('#f4f1e8', { rough: 0.4 }), 0.04, 0.04, 0.2, 0.08, fz + 0.4, -0.12);
    [[fz + 0.005, H - fz - 0.01], [0.055, fz - 0.06]].forEach(([y0, hh]) => { const pv = new THREE.Group(); pv.position.set(W / 2, 0, D / 2 - 0.03); g.add(pv);
      bx(pv, B, W - 0.004, hh, 0.05, -W / 2, y0 + hh / 2, -0.025); bx(pv, I, W - 0.06, hh - 0.06, 0.02, -W / 2, y0 + hh / 2, -0.06); bx(pv, fix('steel'), 0.02, Math.min(0.4, hh * 0.5), 0.03, -W + 0.04, y0 + hh * (y0 > 0.1 ? 0.25 : 0.75), 0.015);
      parts.doors.push({ pivot: pv, ang: 1.7 }); }); },
  hood(g, p, W, D, H, MT) { const B = MT('body'); bx(g, B, W, 0.07, D, 0, 0.035, 0); bx(g, B, W * 0.4, H - 0.07, D * 0.5, 0, 0.07 + (H - 0.07) / 2, -D / 4); bx(g, fix('dglass'), W - 0.04, 0.004, D - 0.04, 0, -0.001, 0); },
  bathtub(g, p, W, D, H, MT) { const B = MT('body'), r = 0.07;
    bx(g, B, W, H - 0.04, D, 0, (H - 0.04) / 2, 0);
    rb(g, B, W, 0.04, r, 0.015, 0, H - 0.02, D / 2 - r / 2); rb(g, B, W, 0.04, r, 0.015, 0, H - 0.02, -D / 2 + r / 2); rb(g, B, r, 0.04, D, 0.015, -W / 2 + r / 2, H - 0.02, 0); rb(g, B, r, 0.04, D, 0.015, W / 2 - r / 2, H - 0.02, 0);
    bx(g, getMat('#e3ebf0', { rough: 0.1 }), W - 2 * r, 0.004, D - 2 * r, 0, H - 0.035, 0);
    cyl(g, fix('chrome'), 0.015, 0.015, 0.16, -W / 2 + 0.04, H + 0.06, 0); cyl(g, fix('chrome'), 0.012, 0.012, 0.12, -W / 2 + 0.1, H + 0.13, 0, 'x'); },
  shower(g, p, W, D, H, MT) { const B = MT('body'); rb(g, B, W, 0.06, D, 0.02, 0, 0.03, 0); bx(g, getMat('#dde3e8', { rough: 0.3 }), W - 0.08, 0.004, D - 0.08, 0, 0.062, 0);
    const gl = fix('glass'); bx(g, gl, W, H - 0.06, 0.008, 0, 0.06 + (H - 0.06) / 2, D / 2 - 0.004).castShadow = false; bx(g, gl, 0.008, H - 0.06, D, W / 2 - 0.004, 0.06 + (H - 0.06) / 2, 0).castShadow = false;
    bx(g, fix('chrome'), W, 0.02, 0.02, 0, H, D / 2 - 0.004); bx(g, fix('chrome'), 0.02, 0.02, D, W / 2 - 0.004, H, 0);
    cyl(g, fix('chrome'), 0.012, 0.012, H - 0.4, -W / 2 + 0.05, 0.06 + (H - 0.4) / 2 + 0.2, -D / 2 + 0.05); cyl(g, fix('chrome'), 0.1, 0.1, 0.015, -W / 2 + 0.15, H - 0.1, -D / 2 + 0.15); },
  toilet(g, p, W, D, H, MT) { const B = MT('body'); rb(g, B, W * 0.65, 0.36, D * 0.55, 0.06, 0, 0.18, D * 0.08); rb(g, B, W, 0.06, D * 0.72, 0.03, 0, 0.39, D * 0.1); rb(g, B, W * 0.95, 0.025, D * 0.7, 0.012, 0, 0.435, D * 0.1);
    rb(g, B, W, H - 0.42, 0.17, 0.03, 0, 0.42 + (H - 0.42) / 2, -D / 2 + 0.085); cyl(g, fix('chrome'), 0.02, 0.02, 0.01, 0, H + 0.005, -D / 2 + 0.085); },
  sinkcab(g, parts, W, D, H, MT) { const t = 0.018, B = MT('body'), F = MT('front'), ch = H - 0.12; carcass(g, B, W, D, ch, t, 0, fix('inner'));
    hinged(g, parts, F, W > 0.55 ? 2 : 1, -W / 2, W, 0.002, ch - 0.004, D / 2, t, { handleY: ch - 0.06 });
    rb(g, fix('ceramic'), W + 0.01, 0.12, D + 0.01, 0.03, 0, ch + 0.06, 0); bx(g, getMat('#dde3e7', { rough: 0.1 }), W - 0.12, 0.004, D - 0.14, 0, ch + 0.121, 0.01);
    cyl(g, fix('chrome'), 0.013, 0.013, 0.16, 0, ch + 0.2, -D / 2 + 0.06); cyl(g, fix('chrome'), 0.01, 0.01, 0.12, 0, ch + 0.27, -D / 2 + 0.11, 'z'); },
  washer(g, parts, W, D, H, MT) { const B = MT('body'); rb(g, B, W, H, D, 0.02, 0, H / 2, 0); bx(g, getMat('#dfe2e5', { rough: 0.3 }), W - 0.04, 0.09, 0.004, 0, H - 0.07, D / 2 + 0.002);
    cyl(g, fix('dglass'), 0.04, 0.04, 0.01, W / 2 - 0.1, H - 0.07, D / 2 + 0.005, 'z');
    const r = Math.min(0.17, W * 0.3), cy = H * 0.45, hx = -r - 0.02, pv = new THREE.Group(); pv.position.set(hx, 0, D / 2); g.add(pv);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 10, 32), fix('chrome')); ring.position.set(-hx, cy, 0.03); pv.add(ring);
    cyl(pv, fix('dglass'), r - 0.01, r - 0.01, 0.02, -hx, cy, 0.03, 'z'); parts.doors.push({ pivot: pv, ang: -1.6 }); },
  mirror(g, p, W, D, H, MT) { bx(g, MT('body'), W, H, D, 0, H / 2, 0); bx(g, fix('mirror'), W - 0.03, H - 0.03, 0.004, 0, H / 2, D / 2 + 0.001); },
  hallway(g, p, W, D, H, MT) { const B = MT('body'), t = 0.02;
    bx(g, B, W, H - 0.45, t, 0, 0.45 + (H - 0.45) / 2, -D / 2 + t / 2); bx(g, B, W, t, D, 0, H - t / 2, 0);
    for (let i = 0; i < 4; i++) cyl(g, fix('chrome'), 0.008, 0.008, 0.07, -W / 2 + W * (i + 0.5) / 4, 1.65, -D / 2 + 0.05, 'z');
    bx(g, B, W, t, D, 0, 0.45, 0); bx(g, B, t, 0.45, D, -W / 2 + t / 2, 0.225, 0); bx(g, B, t, 0.45, D, W / 2 - t / 2, 0.225, 0); bx(g, B, W - 2 * t, t, D, 0, 0.18, 0);
    rb(g, getMat('#8a8f99', { rough: 0.95 }), W - 0.04, 0.05, D - 0.02, 0.02, 0, 0.485, 0);
    [[-0.25, '#3a2c24'], [0.05, '#e8e4dc'], [0.3, '#202326']].forEach(([x, c]) => { if (Math.abs(x) < W / 2 - 0.1) rb(g, getMat(c, { rough: 0.8 }), 0.11, 0.08, 0.27, 0.03, x, 0.23, 0); }); },
};
function kitchenBase(g, parts, W, D, H, MT, mode) {
  const t = 0.018, B = MT('body'), F = MT('front'), TOP = MT('top'), plinth = 0.1, ch = H - 0.04, cdp = D - 0.03;
  const { cd, zc } = carcass(shift(g, 0, 0, -0.015), B, W, cdp, ch, t, plinth, fix('inner'), { plinthMat: fix('plinth') });
  const zf = cdp / 2;   // плоскость фасадов (столешница выступает на 1.5 см)
  if (mode === 'sink') {   // столешница вокруг чаши
    const sw = Math.min(W - 0.16, 0.5), sd = Math.min(D - 0.16, 0.4), sz = 0.01, S = fix('steel');
    bx(g, TOP, (W - sw) / 2, 0.04, D, -W / 2 + (W - sw) / 4, H - 0.02, 0); bx(g, TOP, (W - sw) / 2, 0.04, D, W / 2 - (W - sw) / 4, H - 0.02, 0);
    bx(g, TOP, sw, 0.04, (D - sd) / 2 + sz, 0, H - 0.02, D / 2 - ((D - sd) / 2 + sz) / 2); bx(g, TOP, sw, 0.04, (D - sd) / 2 - sz, 0, H - 0.02, -D / 2 + ((D - sd) / 2 - sz) / 2);
    bx(g, S, sw, 0.005, sd, 0, H - 0.18, sz); bx(g, S, 0.005, 0.16, sd, -sw / 2, H - 0.1, sz); bx(g, S, 0.005, 0.16, sd, sw / 2, H - 0.1, sz); bx(g, S, sw, 0.16, 0.005, 0, H - 0.1, sz - sd / 2); bx(g, S, sw, 0.16, 0.005, 0, H - 0.1, sz + sd / 2);
    cyl(g, fix('chrome'), 0.018, 0.018, 0.3, 0, H + 0.15, -D / 2 + 0.07); cyl(g, fix('chrome'), 0.012, 0.012, 0.2, 0, H + 0.29, -D / 2 + 0.16, 'z');
    hinged(g, parts, F, W > 0.5 ? 2 : 1, -W / 2, W, plinth, ch - plinth, zf, t, { handleY: ch - 0.05 });
  } else {
    bx(g, TOP, W, 0.04, D, 0, H - 0.02, 0);
    if (mode === 'drawers') drawers(g, parts, F, fix('inner'), -W / 2 + 0.001, W - 0.002, plinth, ch - plinth, 3, zf, cd - 0.06, t);
    else if (mode === 'stove') {
      bx(g, fix('dglass'), W - 0.04, 0.006, D - 0.08, 0, H + 0.003, 0.01);
      [[-1, -1, 0.09], [1, -1, 0.07], [-1, 1, 0.07], [1, 1, 0.09]].forEach(([a, b, r]) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.004, 6, 32), getMat('#555b62', { rough: 0.4 })); ring.rotation.x = Math.PI / 2; ring.position.set(a * W * 0.22, H + 0.007, 0.01 + b * D * 0.2); g.add(ring); });
      const oh = Math.min(0.6, ch - plinth - 0.12), oy = ch - 0.1 - oh;
      bx(g, F, W - 0.004, oy - plinth - 0.004, t, 0, plinth + (oy - plinth) / 2, zf - t / 2);
      bx(g, fix('black'), W - 0.05, oh - 0.02, cd - 0.05, 0, oy + oh / 2, zc - 0.015); bx(g, fix('steel'), W - 0.06, 0.006, cd - 0.08, 0, oy + oh * 0.4, zc - 0.015);
      const pv = new THREE.Group(); pv.position.set(0, oy, zf); g.add(pv);
      bx(pv, fix('black'), W - 0.004, oh, 0.025, 0, oh / 2, -0.0125); bx(pv, fix('dglass'), W - 0.12, oh * 0.55, 0.004, 0, oh * 0.48, 0.002); bx(pv, fix('steel'), W * 0.7, 0.018, 0.025, 0, oh - 0.05, 0.03);
      bx(g, fix('black'), W - 0.004, 0.1, 0.02, 0, ch - 0.05, zf - 0.01);
      parts.flaps.push({ pivot: pv, ang: 1.45 });
    } else { bx(g, fix('inner'), W - 2 * t, t, cd - 0.02, 0, plinth + (ch - plinth) / 2, zc - 0.015); hinged(g, parts, F, W > 0.5 ? 2 : 1, -W / 2, W, plinth, ch - plinth, zf, t, { handleY: ch - 0.05 }); }
  }
}
// реалистичные модели (glTF) — подгоняются под заданные размеры
const gltfLoader = new GLTFLoader(), modelCache = new Map();
function loadModel(src) {
  if (!modelCache.has(src)) modelCache.set(src, new Promise((res, rej) => gltfLoader.load(src, gl => {
    const s = gl.scene; s.traverse(c => { if (c.isMesh) { c.castShadow = c.receiveShadow = true; c.geometry.userData.keep = true; (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => m.userData.keep = true); } });
    s.updateMatrixWorld(true); res({ scene: s, box: new THREE.Box3().setFromObject(s) });
  }, undefined, rej)));
  return modelCache.get(src);
}
function buildModel(o, W, D, H) {
  const it = o.it, holder = new THREE.Group(); o.g.add(holder);
  const ph = bx(holder, getMat('#8892a0', { opacity: 0.35 }), W, H, D, 0, H / 2, 0); ph.castShadow = false;
  loadModel(it.src).then(({ scene: s, box }) => {
    if (itemObjs.get(it.id) !== o) return;
    holder.remove(ph); ph.geometry.dispose();
    const c = s.clone(true), sz = new THREE.Vector3(), ce = new THREE.Vector3(); box.getSize(sz); box.getCenter(ce);
    const k = new THREE.Vector3(W / (sz.x || 1), H / (sz.y || 1), D / (sz.z || 1));
    c.position.set(-ce.x * k.x, -box.min.y * k.y, -ce.z * k.z); c.scale.copy(k); holder.add(c);
    o.g.traverse(x => x.userData.item = it.id); if (sel && sel.id === it.id) addSelBox(o); reqShadow();
  }).catch(() => toast('Не удалось открыть модель: ' + it.src));
}
function applyOpen(o, k) {
  o.parts.doors.forEach(d => d.pivot.rotation.y = d.ang * k);
  o.parts.drawers.forEach(d => { const kk = clamp(k * 1.6 - d.k * 0.12, 0, 1); d.obj.position.z = d.dist * ease(kk); });
  o.parts.slides.forEach(s => s.obj.position.x = s.dx * k);
  o.parts.flaps.forEach(f => f.pivot.rotation.x = f.ang * k);
}
const canOpen = it => !!(FURN[it.type] && FURN[it.type].open);
function toggleOpen(id) { const it = findItem(id); if (!it || !canOpen(it)) return false; const rt = runtime.get(id) || { t: 0, target: 0 }; rt.target = rt.target > 0.5 ? 0 : 1; runtime.set(id, rt); req(); return true; }
function findItem(id) { for (const r of P.rooms) { const it = r.items.find(i => i.id === id); if (it) return it; } return null; }
function findLamp(id) { for (const r of P.rooms) { const l = r.lights.find(i => i.id === id); if (l) return l; } return null; }
function roomOfItem(id) { return P.rooms.find(r => r.items.some(i => i.id === id) || r.lights.some(i => i.id === id)); }

/* ============================== СВЕТ ============================== */
function kelvin(k) {
  k = clamp(k, 1000, 12000) / 100; let r, g, b;
  if (k <= 66) { r = 255; g = 99.4708025861 * Math.log(k) - 161.1195681661; b = k <= 19 ? 0 : 138.5177312231 * Math.log(k - 10) - 305.0447927307; }
  else { r = 329.698727446 * Math.pow(k - 60, -0.1332047592); g = 288.1221695283 * Math.pow(k - 60, -0.0755148492); b = 255; }
  return new THREE.Color().setRGB(clamp(r, 0, 255) / 255, clamp(g, 0, 255) / 255, clamp(b, 0, 255) / 255, THREE.SRGBColorSpace);
}
const LK = 0.06;
function lampShadow(v) { const s = P.view.shadows; return s === 'all' || (s === 'room' && v.r === room()); }
function buildLamp(l, v) {
  v = v || RV.get(roomOfItem(l.id)?.id); if (!v) return;
  const old = lampObjs.get(l.id); if (old) { old.g.parent && old.g.parent.remove(old.g); disposeTree(old.g); }
  const g = new THREE.Group(), col = kelvin(l.k), lights = [], H = M(v.r.height), sh = lampShadow(v);
  const glow = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: col, emissiveIntensity: l.on ? 2.2 : 0, roughness: 0.4 });
  const alu = getMat('#c8ccd2', { rough: 0.35, metal: 0.6 });
  if (l.type === 'bulb') {
    const y = M(l.y), bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), glow); bulb.position.y = y; g.add(bulb);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.22, 0.16, 28, 1, true), getMat('#efe7d8', { rough: 0.8, side: THREE.DoubleSide, opacity: 0.85 })); shade.position.y = y + 0.05; g.add(shade);
    cyl(g, getMat('#2b2d31', { rough: 0.5 }), 0.004, 0.004, Math.max(0.01, H - y - 0.1), 0, (H + y + 0.1) / 2, 0, 'y', 6);
    if (l.on) { const p = new THREE.PointLight(col, l.lm * LK / Math.PI, 0, 2); p.position.y = y - 0.02; p.castShadow = sh; tuneShadow(p, 512); g.add(p); lights.push(p); }
  } else if (l.type === 'spot') {
    const y = M(l.y), ring = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20), glow); ring.position.y = y; g.add(ring);
    if (l.on) { const s = new THREE.SpotLight(col, l.lm * LK / Math.PI * 3, 0, 0.62, 0.55, 2); s.position.y = y - 0.01; s.target.position.set(0, -5, 0); g.add(s, s.target); s.castShadow = sh; tuneShadow(s, 512); lights.push(s); }
  } else {
    const len = Math.max(0.1, M(l.len)), y = M(l.y), up = l.dir === 'up';
    bx(g, alu, len, 0.03, 0.05, 0, y + (up ? -0.015 : 0.015), 0); const diff = new THREE.Mesh(new THREE.BoxGeometry(len - 0.01, 0.006, 0.04), glow); diff.position.y = y + (up ? 0.003 : -0.003); g.add(diff);
    if (H - y > 0.08 && l.mount !== 'surface') [-1, 1].forEach(k => cyl(g, alu, 0.002, 0.002, H - y, k * len * 0.4, (H + y) / 2, 0, 'y', 4));   /* накладная (под мебелью, в нише) — без подвесов */
    if (l.on) { const n = clamp(Math.round(len / 0.6), 2, 3);
      for (let i = 0; i < n; i++) { const x = -len / 2 + len * (i + 0.5) / n, s = new THREE.SpotLight(col, l.lm * LK / Math.PI / n * 3, 0, 1.25, 1, 2);
        s.position.set(x, y + (up ? 0.01 : -0.01), 0); s.target.position.set(x, up ? y + 5 : y - 5, 0); g.add(s, s.target); s.castShadow = sh; tuneShadow(s, 512); lights.push(s); } }
  }
  g.traverse(c => { c.userData.lamp = l.id; if (c.isMesh) { c.castShadow = false; c.receiveShadow = false; } });
  g.position.set(M(l.x), 0, M(l.z)); g.rotation.y = (l.rot || 0) * DEG; v.g.add(g);
  const o = { g, lights, l, rv: v }; lampObjs.set(l.id, o); { const on = lampOn(v); lights.forEach(x => x.visible = on); }
  if (sel && sel.kind === 'lamp' && sel.id === l.id) addSelBox(o);
  reqShadow(); return o;
}
function tuneShadow(L, size) { L.shadow.mapSize.set(size, size); L.shadow.bias = -0.0006; L.shadow.normalBias = 0.02; L.shadow.camera.near = 0.03; L.shadow.camera.far = 15; }
function sceneBox() {   // габарит видимой части (см)
  const rs = P.whole ? P.rooms : [room()]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  rs.forEach(r => worldPts(r).forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }));
  return { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, span: Math.max(x1 - x0, z1 - z0) / 100 };
}
function updateSun() {
  const v = P.view, b = sceneBox(), cx = M(b.cx), cz = M(b.cz), span = b.span + 2, alt = v.sunAlt * DEG, az = v.sunAz * DEG, inside = mode === 'fp';
  sun.position.set(cx + Math.cos(alt) * Math.sin(az) * 30, Math.sin(alt) * 30, cz - Math.cos(alt) * Math.cos(az) * 30); sun.target.position.set(cx, 0, cz);
  const c = sun.shadow.camera; c.left = c.bottom = -span; c.right = c.top = span; c.near = 1; c.far = 80; c.updateProjectionMatrix();
  sun.visible = v.day && inside; sun.castShadow = v.shadows !== 'off';
  hemi.intensity = v.day ? (inside ? 0.55 : 0.9) : 0.025; scene.environmentIntensity = v.day ? 0.35 : 0.03;
  scene.background = new THREE.Color(v.day ? '#bcd3e6' : '#0c1018'); renderer.toneMappingExposure = v.exposure;
  $('#dayBtn').textContent = v.day ? '☀ День' : '☾ Ночь'; if (typeof lampObjs !== 'undefined') applyLampVis(); else reqShadow();
}

/* ============================== ВЫДЕЛЕНИЕ ============================== */
let sel = null, selBox = null;
function addSelBox(o) {
  removeSelBox(); const b = new THREE.Box3(); o.g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(o.g.matrixWorld).invert();
  o.g.traverse(c => { if (c.isMesh && c.geometry && !c.userData.sel) { if (!c.geometry.boundingBox) c.geometry.computeBoundingBox(); b.union(c.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld))); } });
  if (b.isEmpty()) return; const s = new THREE.Vector3(), c = new THREE.Vector3(); b.getSize(s); b.getCenter(c); s.addScalar(0.02);
  selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(s.x, s.y, s.z)), new THREE.LineBasicMaterial({ color: '#e7a84b', depthTest: false, transparent: true }));
  selBox.position.copy(c); selBox.renderOrder = 10; selBox.userData.sel = true; o.g.add(selBox); req();
}
function removeSelBox() { if (selBox) { selBox.parent && selBox.parent.remove(selBox); selBox.geometry.dispose(); selBox.material.dispose(); selBox = null; req(); } }
function select(kind, id) {
  sel = kind ? { kind, id } : null; removeSelBox();
  if (sel) {
    const r = roomOfItem(id); if (r && r !== room()) { P.active = P.rooms.indexOf(r); renderRoomSel(); renderRoomTabs(); }
    const o = (kind === 'item' ? itemObjs : lampObjs).get(id); if (o) addSelBox(o);
  }
  renderProps(); renderFurnList(); renderLightList(); drawMap();
}

/* ============================== КАМЕРА И РЕЖИМЫ ============================== */
let mode = 'overview';   // overview | top | fp | plan
const fp = { yaw: 0, pitch: 0, keys: {} };
let tween = null, viewCycle = { door: -1, window: -1 }, lastFpView = 'inside', orbit = null, wallStateDirty = true;
function goOverview(instant) {
  leavePlan(); mode = 'overview'; orbit.enabled = true;
  const b = sceneBox(), c = new THREE.Vector3(M(b.cx), 0.7, M(b.cz)), s = b.span * Math.max(1, 0.95 / camera.aspect), H = M(room().height);   /* узкий (вертикальный) экран — отойти дальше */
  flyOrbit(new THREE.Vector3(c.x - s * 0.45, H + s * (P.whole ? 1.05 : 0.95), c.z + s * (P.whole ? 0.95 : 1.15)), c, instant); applyMode();
}
function goTop() { leavePlan(); mode = 'top'; orbit.enabled = true; const b = sceneBox(), c = new THREE.Vector3(M(b.cx), 0, M(b.cz)); flyOrbit(new THREE.Vector3(c.x, b.span * 1.3 * Math.max(1, 0.95 / camera.aspect) + 3, c.z + 0.001), c); applyMode(); }
function flyOrbit(pos, target, instant) {
  if (instant) { camera.position.copy(pos); orbit.target.copy(target); camera.lookAt(target); orbit.update(); req(); return; }
  tween = { t: 0, dur: 0.7, p0: camera.position.clone(), p1: pos, t0: orbit.target.clone(), t1: target, kind: 'orbit' };
}
function goFP(pos, look) {
  leavePlan(); const was = mode === 'fp'; mode = 'fp'; orbit.enabled = false;
  const d = look.clone().sub(pos), yaw = Math.atan2(-d.x, -d.z), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  tween = { t: 0, dur: was ? 0.5 : 0.8, p0: camera.position.clone(), p1: pos, q0: camera.quaternion.clone(), q1: new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')), yaw, pitch, kind: 'fp' };
  applyMode();
}
function goInside() { const r = room(), G = geom(r), c = { x: M(G.c.x + r.pos.x), z: M(G.c.z + r.pos.z) }, w = G.walls[0]; goFP(new THREE.Vector3(c.x, 1.6, c.z), new THREE.Vector3(c.x + w.nin.x, 1.45, c.z + w.nin.z)); }
function goFrom(type) {
  const r = room(), ops = r.openings.filter(o => o.type === type || (type === 'door' && o.type === 'arch'));
  if (!ops.length) { toast(type === 'door' ? 'В этой комнате нет дверей — добавьте во вкладке «Двери, окна» или на планировке' : 'В этой комнате нет окон'); return; }
  viewCycle[type] = (viewCycle[type] + 1) % ops.length; const o = ops[viewCycle[type]], G = geom(r), w = G.walls[o.wall]; if (!w) return;
  const u = o.off + o.w / 2, px = r.pos.x + w.A.x + w.d.x * u, pz = r.pos.z + w.A.z + w.d.z * u, back = type === 'door' ? 35 : 45;
  const pos = new THREE.Vector3(M(px + w.nin.x * back), 1.6, M(pz + w.nin.z * back));
  const c = { x: r.pos.x + G.c.x, z: r.pos.z + G.c.z }, look = new THREE.Vector3(M(c.x + w.nin.x * 60), 1.25, M(c.z + w.nin.z * 60));
  goFP(pos, look); toast((type === 'door' ? 'Вид от двери' : 'Вид от окна') + (ops.length > 1 ? ` ${viewCycle[type] + 1} из ${ops.length}` : '') + ' · тяните мышью — осмотреться, WASD — шагать');
}
function applyMode() {
  document.querySelectorAll('.views button').forEach(b => b.classList.toggle('on', b.dataset.view === (mode === 'fp' ? lastFpView : mode)));
  RV.forEach(v => { v.ceil.material = mode === 'fp' ? v.ceil.userData.mat : ghostMat; });
  wallStateDirty = true; updateSun(); req();
  const h = {
    overview: 'Левая кнопка — вращать · правая — сдвигать · колесо — ближе · клик по мебели — выбрать, тянуть — передвинуть · двойной клик — открыть дверцы/ящики · клик по двери — открыть',
    top: 'Вид сверху · тяните мебель и светильники мышью · колесо — масштаб',
    fp: 'Тяните мышью — осмотреться · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> — шагать (через двери — в соседние комнаты), <kbd>Shift</kbd> — быстрее · <kbd>Q</kbd>/<kbd>E</kbd> — ниже/выше (заглянуть под полки) · колесо — угол обзора · <kbd>Esc</kbd> — обзор',
  };
  if (!RU.on || mode === 'plan') $('#hint').innerHTML = h[mode] || ''; $('#hint').classList.toggle('hidden', mode === 'plan'); if (typeof rulerLabels === 'function') rulerLabels(); $('#snapBar').classList.toggle('hidden', mode === 'plan');
}
function applyRoomVisibility() { RV.forEach(v => { v.g.visible = P.whole || v.r === room(); }); wallStateDirty = true; applyLampVis(); }
let lastCamKey = '';
function updateWallVis() {
  const ck = camera.position.toArray().map(v => v.toFixed(2)).join(',') + mode + P.whole; if (!wallStateDirty && ck === lastCamKey) return; lastCamKey = ck; wallStateDirty = false;
  const wmode = mode === 'fp' || mode === 'top' ? 'all' : (P.whole ? P.view.wallsWhole : P.view.wallsRoom);
  RV.forEach(v => {
    const cam = { x: camera.position.x * 100 - v.r.pos.x, z: camera.position.z * 100 - v.r.pos.z };
    const inside = inPoly(v.G.pts, cam.x, cam.z) && camera.position.y < M(v.r.height);
    v.walls.forEach(wv => {
      let st = 'full';
      if (wmode === 'cut') st = 'cut';
      else if (wmode === 'auto' && !inside) { const dx = cam.x - wv.w.mid.x, dz = cam.z - wv.w.mid.z; if (dx * wv.w.nout.x + dz * wv.w.nout.z > 0) st = 'ghost'; }
      if (wv.state === st) return; wv.state = st;
      wv.stub.visible = st === 'ghost';
      [wv.g, wv.corner].forEach(g => g && g.traverse(c => { if (!c.isMesh) return; if (!c.userData.mat) c.userData.mat = c.material; c.material = (st === 'ghost' || (st === 'cut' && c.userData.up)) ? ghostMat : c.userData.mat; }));
    });
  });
  req();
}

/* ============================== ВЗАИМОДЕЙСТВИЕ В 3D ============================== */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function setRay(e) { const r = cv.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera); }
function pick(e) {
  setRay(e); const objs = [];
  itemObjs.forEach(o => { if (o.rv.g.visible) objs.push(o.g); }); lampObjs.forEach(o => { if (o.rv.g.visible) objs.push(o.g); });
  RV.forEach(v => { if (v.g.visible) v.walls.forEach(w => w.g.children.forEach(c => { if (c.userData.opening) objs.push(c); })); });
  const hits = ray.intersectObjects(objs, true).filter(h => !h.object.userData.sel && h.object.material !== ghostMat && !h.object.isLine);
  const walls = []; RV.forEach(v => { if (v.g.visible) v.walls.forEach(w => w.g.children.forEach(c => { if (c.isMesh && c.material !== ghostMat && !c.material.transparent) walls.push(c); })); });
  const wh = ray.intersectObjects(walls, false)[0], h = hits[0];
  if (!h) return null;
  let isOp = false; { let q = h.object; while (q) { if (q.userData.opening) { isOp = true; break; } q = q.parent; } }
  if (wh && wh.distance < h.distance - (isOp ? 0.2 : 0.01)) return null;   /* проём сидит в толщине стены — своей стене его не загородить */
  let o = h.object, door = null; while (o && !o.userData.opening && !o.userData.item && !o.userData.lamp) { if (o.userData.door) door = o.userData.door; o = o.parent; }
  const u = (o || h.object).userData;
  if (u.opening) return { kind: 'opening', id: u.opening, door }; if (u.item) return { kind: 'item', id: u.item }; if (u.lamp) return { kind: 'lamp', id: u.lamp }; return null;
}
function floorHit(e, y = 0) { setRay(e); const p = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) ? p : null; }
let down = null, lastClick = { t: 0, id: null };
cv.addEventListener('pointerdown', e => {
  if (e.button !== 0) { poke(); return; } cv.focus(); poke();
  if (VIEW) { down = { x: e.clientX, y: e.clientY, p: pick(e), moved: false, yaw: fp.yaw, pitch: fp.pitch, viewer: true }; cv.setPointerCapture(e.pointerId); return; }   // просмотр: тап — дверь/ящики, тянуть — смотреть
  if (RU.on) { down = { x: e.clientX, y: e.clientY, moved: false, ruler: true }; cv.setPointerCapture(e.pointerId); return; }
  if (EMB.id) { down = { x: e.clientX, y: e.clientY, moved: false, embed: true }; cv.setPointerCapture(e.pointerId); return; }   // «Встроить»: щелчок — точка, тянуть — вращать вид   // рулетка: щелчок — точка, тянуть — вращать вид
  const p = pick(e); down = { x: e.clientX, y: e.clientY, p, moved: false, yaw: fp.yaw, pitch: fp.pitch };
  if (p && (p.kind === 'item' || p.kind === 'lamp')) {
    const obj = p.kind === 'item' ? findItem(p.id) : findLamp(p.id), r = roomOfItem(p.id), fh = floorHit(e, p.kind === 'item' ? M(obj.elev || 0) : 0);
    down.obj = obj; down.r = r; down.off = fh ? { x: obj.x - (fh.x * 100 - r.pos.x), z: obj.z - (fh.z * 100 - r.pos.z) } : { x: 0, z: 0 };
    orbit.enabled = false;
  }
  if (p && p.kind === 'opening') { const f = findOpening(p.id); if (f) { const w = geom(f.r).walls[f.o.wall], hit = wallHit(e, f.r, w); down.op = { ...f, w, grab: hit != null ? hit - f.o.off : f.o.w / 2, off0: f.o.off }; orbit.enabled = false; } }
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  if (!down) { if (EMB.id) embedPreview(e); else hoverCursor(e); return; }
  const dx = e.clientX - down.x, dy = e.clientY - down.y; if (!down.moved && Math.hypot(dx, dy) > 4) down.moved = true; if (!down.moved) return; poke();
  if (down.obj) {
    const fh = floorHit(e, down.p.kind === 'item' ? M(down.obj.elev || 0) : 0); if (!fh) return;
    down.obj.x = fh.x * 100 - down.r.pos.x + down.off.x; down.obj.z = fh.z * 100 - down.r.pos.z + down.off.z;
    if (down.p.kind === 'item') { arrange(down.obj, down.r, !e.altKey, down); placeItem(itemObjs.get(down.obj.id).g, down.obj); }
    else { if (P.view.noOut && !inPoly(geom(down.r).pts, down.obj.x, down.obj.z)) { down.obj.x = down.last ? down.last.x : down.obj.x; down.obj.z = down.last ? down.last.z : down.obj.z; } else down.last = { x: down.obj.x, z: down.obj.z };
      if (!lampUnder(down.obj, down.r)) lampObjs.get(down.obj.id).g.position.set(M(down.obj.x), 0, M(down.obj.z)); }
    if (!sel || sel.id !== down.obj.id) select(down.p.kind, down.obj.id); reqShadow(); drawMapSoon(); return;
  }
  if (down.op) { const { r, o, w } = down.op, u = wallHit(e, r, w); if (u == null) return; o.off = Math.round(clamp(u - down.op.grab, 0, Math.max(0, w.L - o.w))); showOpGhost(r, o, w);
    $('#hint').innerHTML = `${o.type === 'window' ? 'Окно' : o.type === 'door' ? 'Дверь' : 'Проём'}: <b>${o.off} см</b> от начала стены, <b>${Math.round(w.L - o.off - o.w)} см</b> до конца · отпустите — стена перестроится`; return; }
  if (VIEW && TP.size > 1) return;   // двумя пальцами — щипок, не поворот головы
  if (mode === 'fp') { fp.yaw = down.yaw - dx * 0.0042; fp.pitch = clamp(down.pitch - dy * 0.0042, -1.45, 1.45); req(); }
});
cv.addEventListener('pointerup', e => {
  const d = down; down = null; if (!d) return; if (mode !== 'fp' && mode !== 'plan') orbit.enabled = true;
  if (d.viewer && RU.on) { if (!d.moved) rulerClick(e); return; }
  if (d.viewer) { if (!d.moved && d.p) { if (d.p.kind === 'opening' && d.p.door) { const st = doorState.get(d.p.door); if (st) { st.target = st.target > 0.5 ? 0 : 1; req(); } } else if (d.p.kind === 'item') toggleOpen(d.p.id); } return; }
  if (d.ruler) { if (!d.moved) rulerClick(e); return; }
  if (d.embed) { if (!d.moved) embedApply(e); return; }
  if (d.op) { hideOpGhost(); if (d.moved && d.op.o.off !== d.op.off0) { buildAll(); renderOpenTab(); drawMap(); commit(); } applyMode(); if (d.moved) return; }
  if (d.moved) { if (d.obj) { commit(); renderProps(); renderFurnList(); } return; }
  const p = d.p, now = performance.now();
  if (!p) { if (sel) select(null); return; }
  if (p.kind === 'opening') { if (p.door) { const st = doorState.get(p.door); if (st) { st.target = st.target > 0.5 ? 0 : 1; req(); } } else toast('Тяните окно мышью вдоль стены — передвинуть. Размеры — во вкладке «Двери, окна»'); return; }
  const dbl = now - lastClick.t < 380 && lastClick.id === p.id; lastClick = { t: now, id: p.id };
  if (p.kind === 'item' && dbl) { if (toggleOpen(p.id)) renderProps(); return; }
  select(p.kind, p.id);
});
cv.addEventListener('wheel', e => { poke(); if (mode === 'fp') { e.preventDefault(); camera.fov = clamp(camera.fov + Math.sign(e.deltaY) * 4, 35, 100); camera.updateProjectionMatrix(); req(); } }, { passive: false });
let hoverT = 0;
function hoverCursor(e) { const now = performance.now(); if (now - hoverT < 90 || now - interactT < 150) return; hoverT = now; const p = pick(e); cv.style.cursor = p ? (p.kind === 'opening' ? 'ew-resize' : 'grab') : (mode === 'fp' ? 'move' : 'default'); }
function findOpening(id) { for (const r of P.rooms) { const o = r.openings.find(x => x.id === id); if (o) return { r, o }; } return null; }
function wallHit(e, r, w) {   // точка луча на плоскости стены → расстояние вдоль стены от её начала, см
  setRay(e); const n = new THREE.Vector3(w.nout.x, 0, w.nout.z), A = new THREE.Vector3(M(r.pos.x + w.A.x), 0, M(r.pos.z + w.A.z)), p = new THREE.Vector3();
  if (!ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, A), p)) return null;
  return (p.x * 100 - r.pos.x - w.A.x) * w.d.x + (p.z * 100 - r.pos.z - w.A.z) * w.d.z;
}
let opGhost = null;
function showOpGhost(r, o, w) {
  if (!opGhost) { opGhost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#e7a84b', transparent: true, opacity: 0.45, depthTest: false })); opGhost.renderOrder = 20; scene.add(opGhost); }
  const v0 = o.type === 'window' ? o.sill : 0, c = o.off + o.w / 2, T = r.thick;
  opGhost.scale.set(M(o.w), M(o.h), M(T + 4)); opGhost.rotation.y = Math.atan2(-w.d.z, w.d.x);
  opGhost.position.set(M(r.pos.x + w.A.x + w.d.x * c + w.nout.x * T / 2), M(v0 + o.h / 2), M(r.pos.z + w.A.z + w.d.z * c + w.nout.z * T / 2)); opGhost.visible = true; req();
}
function hideOpGhost() { if (opGhost) { opGhost.visible = false; req(); } }
orbit = new OrbitControls(camera, cv);   // после своих обработчиков: нажатие на мебель успевает выключить вращение
orbit.enableDamping = true; orbit.dampingFactor = 0.1; orbit.maxPolarAngle = 88 * DEG; orbit.minDistance = 0.6; orbit.maxDistance = 60; orbit.screenSpacePanning = true;
orbit.addEventListener('change', () => { poke(); drawMapSoon(); });
addEventListener('keydown', e => {
  if (e.target.matches && e.target.matches('input,select,textarea')) return; const k = (e.key || '').toLowerCase();
  if (VIEW) { fp.keys[e.code] = true; if (e.key === 'Escape' && mode === 'fp') goOverview(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); undo(); return; }
  if ((e.ctrlKey || e.metaKey) && (k === 'y' || (e.shiftKey && k === 'z'))) { e.preventDefault(); redo(); return; }
  if (mode === 'plan') { planKey(e); return; }
  fp.keys[e.code] = true;
  if (EMB.id && e.key === 'Escape') { embedStop(); return; }
  if (RU.on && (e.key === 'Enter')) { rulerFinish(); return; }
  if (e.key === 'Escape') { if (RU.on) { if (RU.cur.length) { RU.cur = []; rulerDraw(); } else rulerToggle(false); return; } if (mode === 'fp') goOverview(); else select(null); }
  if (RU.on && e.key === 'Backspace') { e.preventDefault(); RU.cur.pop(); rulerDraw(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); deleteSel(); }
  if (k === 'r' && sel) rotateSel(e.shiftKey ? -15 : 90);
  if (k === 'o' && sel && sel.kind === 'item') { toggleOpen(sel.id); renderProps(); }
  if (e.code === 'KeyF' && e.shiftKey) $('#fps').classList.toggle('hidden');
  if (e.code === 'KeyM' && !e.ctrlKey) rulerToggle();
});
addEventListener('keyup', e => { fp.keys[e.code] = false; });
addEventListener('blur', () => { fp.keys = {}; });

/* ---------- прилипание к стенам и к мебели, запрет выхода за стены (галочки «🧲 Стены», «🧲 Мебель», «🚫 За стены») ---------- */
function arrange(it, r, snap = true, st = null) {
  if (snap && P.view.snapWall) snapItem(it, r);
  if (snap && P.view.snapItems) snapToItems(it, r);
  if (P.view.noOut && it.type !== 'rug') {
    pushInside(it, r);
    if (itemCorners(it, 0.5).some(p => !inPoly(geom(r).pts, p.x, p.z))) { const L = st && st.last; if (L) { it.x = L.x; it.z = L.z; } }   // всё равно торчит (угол Г-образной комнаты) — остаётся на прошлом месте
    else if (st) st.last = { x: it.x, z: it.z };
  }
}
function pushInside(it, r) {   // вдавить внутрь: стены, за которые предмет вылез
  const G = geom(r), { ax, az } = itemAxes(it), hx = it.w / 2, hz = it.d / 2;
  for (let pass = 0; pass < 3; pass++) G.walls.forEach(w => {
    const ext = hx * Math.abs(ax.x * w.nin.x + ax.z * w.nin.z) + hz * Math.abs(az.x * w.nin.x + az.z * w.nin.z), extA = hx * Math.abs(ax.x * w.d.x + ax.z * w.d.z) + hz * Math.abs(az.x * w.d.x + az.z * w.d.z);
    const rx = it.x - w.A.x, rz = it.z - w.A.z, dist = rx * w.nin.x + rz * w.nin.z, along = rx * w.d.x + rz * w.d.z;
    if (along < -extA + 1 || along > w.L + extA - 1) return; const gap = dist - ext; if (gap < 0 && gap > -ext * 2 - 50) { it.x -= w.nin.x * gap; it.z -= w.nin.z * gap; }
  });
}
function snapToItems(it, r) {   // встык к соседней мебели (с тем же поворотом с точностью до 90°) и заподлицо по фасаду/задней стенке
  const SN = 10;
  for (const o of r.items) {
    if (o === it || o.type === 'rug') continue;
    const dr = (((it.rot - o.rot) % 90) + 90) % 90; if (Math.min(dr, 90 - dr) > 1) continue;
    const a = o.rot * DEG, ux = { x: Math.cos(a), z: -Math.sin(a) }, uz = { x: Math.sin(a), z: Math.cos(a) };
    const swap = Math.abs(Math.round((it.rot - o.rot) / 90)) % 2 === 1, hx = swap ? it.d / 2 : it.w / 2, hz = swap ? it.w / 2 : it.d / 2, ohx = o.w / 2, ohz = o.d / 2;
    let lx = (it.x - o.x) * ux.x + (it.z - o.z) * ux.z, lz = (it.x - o.x) * uz.x + (it.z - o.z) * uz.z, hit = false;
    if (Math.abs(lz) < hz + ohz - 1) { const g1 = (lx - hx) - ohx, g2 = -ohx - (lx + hx); if (Math.abs(g1) < SN) { lx -= g1; hit = 'x'; } else if (Math.abs(g2) < SN) { lx += g2; hit = 'x'; } }
    if (!hit && Math.abs(lx) < hx + ohx - 1) { const g1 = (lz - hz) - ohz, g2 = -ohz - (lz + hz); if (Math.abs(g1) < SN) { lz -= g1; hit = 'z'; } else if (Math.abs(g2) < SN) { lz += g2; hit = 'z'; } }
    if (hit === 'x') { if (Math.abs((lz - hz) + ohz) < SN) lz = -ohz + hz; else if (Math.abs((lz + hz) - ohz) < SN) lz = ohz - hz; }   // выровнять заднюю стенку / фасад
    if (hit === 'z') { if (Math.abs((lx - hx) + ohx) < SN) lx = -ohx + hx; else if (Math.abs((lx + hx) - ohx) < SN) lx = ohx - hx; }
    if (hit) { it.x = o.x + lx * ux.x + lz * uz.x; it.z = o.z + lx * ux.z + lz * uz.z; }
  }
}
/* ---------- прилипание к стенам, «влезает ли» ---------- */
function itemAxes(it) { const a = it.rot * DEG; return { ax: { x: Math.cos(a), z: -Math.sin(a) }, az: { x: Math.sin(a), z: Math.cos(a) } }; }
function snapItem(it, r) {
  const G = geom(r), SN = 12, { ax, az } = itemAxes(it), hx = it.w / 2, hz = it.d / 2;
  for (let pass = 0; pass < 2; pass++) G.walls.forEach(w => {
    const ext = hx * Math.abs(ax.x * w.nin.x + ax.z * w.nin.z) + hz * Math.abs(az.x * w.nin.x + az.z * w.nin.z), extA = hx * Math.abs(ax.x * w.d.x + ax.z * w.d.z) + hz * Math.abs(az.x * w.d.x + az.z * w.d.z);
    const rx = it.x - w.A.x, rz = it.z - w.A.z, dist = rx * w.nin.x + rz * w.nin.z, along = rx * w.d.x + rz * w.d.z;
    if (along < -extA * 0.5 || along > w.L + extA * 0.5) return; const gap = dist - ext - baseOf(it); if (gap < SN && gap > -SN * 2.5) { it.x -= w.nin.x * gap; it.z -= w.nin.z * gap; }   /* к стене — вплотную к плинтусу */
  });
}
function itemCorners(it, s = 0) { const { ax, az } = itemAxes(it), hx = it.w / 2 - s, hz = it.d / 2 - s; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: it.x + ax.x * hx * a + az.x * hz * b, z: it.z + ax.z * hx * a + az.z * hz * b })); }
function rectsOverlap(A, B) { const ax = []; [A, B].forEach(Q => { for (let i = 0; i < 2; i++) { const p = Q[i], q = Q[i + 1]; ax.push({ x: -(q.z - p.z), z: q.x - p.x }); } }); return ax.every(n => { const pr = Q => Q.map(p => p.x * n.x + p.z * n.z); const a = pr(A), b = pr(B); return Math.max(...a) > Math.min(...b) && Math.max(...b) > Math.min(...a); }); }
function itemIssues(it, r) {
  r = r || roomOfItem(it.id); if (!r) return []; const G = geom(r), out = [], C = itemCorners(it, 0.5);
  if (it.type !== 'rug' && C.some(p => !inPoly(G.pts, p.x, p.z))) out.push('выходит за стену');
  const top = (it.elev || 0) + it.h; if (top > r.height + 0.5) out.push('выше потолка на ' + Math.round(top - r.height) + ' см');
  if (it.type !== 'rug') r.items.forEach(o => { if (o === it || o.type === 'rug') return; const e0 = o.elev || 0; if (e0 >= top - 0.5 || (it.elev || 0) >= e0 + o.h - 0.5) return; if (rectsOverlap(C, itemCorners(o, 0.5))) out.push('задевает «' + o.name + '»'); });
  r.openings.filter(o => o.type === 'door' && o.swing !== 'out').forEach(o => { const w = G.walls[o.wall]; if (!w || it.type === 'rug') return;
    const Z = [{ x: w.A.x + w.d.x * o.off, z: w.A.z + w.d.z * o.off }, { x: w.A.x + w.d.x * (o.off + o.w), z: w.A.z + w.d.z * (o.off + o.w) }];
    const R = [Z[0], Z[1], { x: Z[1].x + w.nin.x * o.w, z: Z[1].z + w.nin.z * o.w }, { x: Z[0].x + w.nin.x * o.w, z: Z[0].z + w.nin.z * o.w }];
    if ((it.elev || 0) < o.h && rectsOverlap(C, R)) out.push('мешает открыть дверь'); });
  return out;
}
function walkable(xw, zw) {   // в FP: внутри любой комнаты или в проёме двери
  for (const r of P.rooms) { if (!P.whole && r !== room()) continue; if (inPoly(geom(r).pts, xw - r.pos.x, zw - r.pos.z)) return true; }
  if (!P.whole) return false;
  for (const r of P.rooms) { const G = geom(r); for (const o of r.openings) { if (o.type === 'window') continue; const w = G.walls[o.wall]; if (!w) continue;
    const lx = xw - r.pos.x - w.A.x, lz = zw - r.pos.z - w.A.z, u = lx * w.d.x + lz * w.d.z, n = -(lx * w.nin.x + lz * w.nin.z);
    if (u > o.off + 12 && u < o.off + o.w - 12 && n > -25 && n < r.thick + 40) return true; } }
  return false;
}

/* ============================== ИСТОРИЯ, СОХРАНЕНИЕ ============================== */
const hist = [], fut = []; let lastSnap = null, saveT = null;
const snap = () => JSON.stringify(P);
function commit() { if (VIEW) return; const s = snap(); if (s === lastSnap) return; if (lastSnap) { hist.push(lastSnap); if (hist.length > 120) hist.shift(); fut.length = 0; } lastSnap = s; scheduleSave(); }
function undo() { if (!hist.length) { toast('Отменять нечего'); return; } fut.push(lastSnap); lastSnap = hist.pop(); P = JSON.parse(lastSnap); rebuildAll(); scheduleSave(); toast('Отменено'); }
function redo() { if (!fut.length) return; hist.push(lastSnap); lastSnap = fut.pop(); P = JSON.parse(lastSnap); rebuildAll(); scheduleSave(); }
function scheduleSave() { $('#saveState').textContent = 'сохраняю…'; clearTimeout(saveT); saveT = setTimeout(save, 700); }
async function save() {
  const body = snap(); try { localStorage.setItem('kv3d2', body); } catch (e) { }
  try { const r = await fetch('/api/project', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }); const j = await r.json(); $('#saveState').textContent = j.ok ? 'сохранено ' + j.saved : 'ошибка сохранения'; }
  catch (e) { $('#saveState').textContent = 'сохранено в браузере'; }
}
async function load() {
  if (VIEW) { try { const m = migrate(await (await fetch('project.json', { cache: 'no-store' })).json()); if (m) { P = m; P.whole = true; } } catch (e) { toast('Не удалось загрузить квартиру'); } lastSnap = snap(); return; }
  let d = null; try { const r = await fetch('/api/project'); if (r.ok) d = await r.json(); } catch (e) { }
  if (!d) try { d = JSON.parse(localStorage.getItem('kv3d2') || 'null'); } catch (e) { }
  const m = migrate(d); if (m) P = m;
  lastSnap = snap(); $('#saveState').textContent = m ? 'открыт сохранённый проект' : 'новый проект';
}
async function upload(file) { const r = await fetch('/api/upload?name=' + encodeURIComponent(file.name), { method: 'POST', body: file }); const j = await r.json(); if (!j.ok) throw new Error('upload'); return j.path; }

/* ============================== ПАНЕЛИ ============================== */
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2800); }
let rebuildT = null, commitT = null, hlWall = -1;
function rebuildSoon() { clearTimeout(rebuildT); rebuildT = setTimeout(() => { buildAll(); drawMap(); renderRoomWarn(); renderFlatTab(); if (mode === 'plan') drawPlan(); }, 120); }
function scheduleCommit() { clearTimeout(commitT); commitT = setTimeout(commit, 600); }
function rebuildAll() { sel = null; buildAll(); renderAll(); if (mode === 'overview' || mode === 'top') goOverview(true); if (mode === 'plan') drawPlan(); }
function renderAll() { renderSnapBar(); renderRoomSel(); renderFlatTab(); renderRoomTabs(); renderFurnTab(); renderLightTab(); renderViewTab(); renderProps(); drawMap(); }
function renderRoomTabs() { renderRoomTab(); renderOpenTab(); renderFurnList(); renderLightList(); const h = $('#furnRoom'); if (h) h.textContent = room().name; const h2 = $('#lightRoom'); if (h2) h2.textContent = room().name; }
function renderRoomSel() {
  $('#roomSel').innerHTML = `<option value="-1" ${P.whole ? 'selected' : ''}>🏠 Вся квартира</option>` + P.rooms.map((r, i) => `<option value="${i}" ${!P.whole && i === P.active ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
}
$('#roomSel').addEventListener('change', e => { const v = +e.target.value; if (v < 0) P.whole = true; else { P.whole = false; P.active = v; } viewCycle = { door: -1, window: -1 }; applyRoomVisibility(); relightShadows(); renderAll(); if (mode === 'fp') goInside(); else if (mode === 'top') goTop(); else if (mode !== 'plan') goOverview(); commit(); });
function relightShadows() { lampObjs.forEach(o => { const sh = lampShadow(o.rv); o.lights.forEach(l => { if (l.castShadow !== sh) l.castShadow = sh; }); }); applyLampVis(); }
/* какие лампы светят: днём в обзоре всей квартиры — ни одна (хватает дневного света), внутри — только лампы текущей комнаты.
   Каждая включённая лампа считается для каждой точки экрана — это главный расход времени кадра */
function lampOn(v) { if (!v.g.visible) return false; if (mode === 'fp') return v.r === room(); if (P.whole) return !P.view.day; return true; }
function applyLampVis() { lampObjs.forEach(o => { const on = lampOn(o.rv); o.lights.forEach(l => { l.visible = on; }); }); reqShadow(); }
function setActive(i) { P.active = i; renderRoomSel(); renderRoomTabs(); if (!P.whole) applyRoomVisibility(); relightShadows(); drawMap(); }

// материал: кнопка-образец + всплывающий выбор
function matLabel(spec) { const s = normSpec(spec), c = s.t && MATBY[s.t]; return c ? c.name : 'Цвет ' + (s.c || ''); }
function matChip(spec, onPick, cats) {
  const b = document.createElement('span'); b.className = 'mat'; const s = normSpec(spec), c = s.t && MATBY[s.t];
  b.innerHTML = `<i style="${c ? `background-image:url(materials/${c.id}/thumb.jpg);background-color:${s.c || '#fff'};background-blend-mode:multiply` : `background:${s.c}`}"></i><span>${esc(matLabel(spec))}</span>`;
  b.addEventListener('click', e => { e.stopPropagation(); openMatPop(b, spec, onPick, cats); }); return b;
}
let matPopCb = null;
function openMatPop(anchor, spec, onPick, cats) {
  const pop = $('#matPop'); matPopCb = onPick; let cur = (cats && cats[0]) || 'all';
  const draw = () => {
    const list = MATCAT.filter(m => cur === 'all' || m.cat === cur), ss = normSpec(spec);
    pop.innerHTML = `<div class="cats">${['all', ...Object.keys(MAT_CATS)].map(k => `<button data-c="${k}" class="${k === cur ? 'on' : ''}">${k === 'all' ? 'Все' : MAT_CATS[k]}</button>`).join('')}</div>
      <div class="note" style="margin:0 0 4px">Однотонный цвет:</div><div class="solid">${['#ffffff', '#f1eee8', '#e8e2d8', '#d9cfc0', '#c9c3b8', '#9aa4b1', '#5d6876', '#2f3238', '#1c1d20', '#7a5c43', '#a2805f', '#6e7f5e', '#3f5a7a', '#8e3b3b', '#c9a46a'].map(c => `<span data-solid="${c}" style="background:${c}"></span>`).join('')}<input type="color" id="mpCol" value="${ss.t ? '#ffffff' : (ss.c || '#ffffff')}" title="Любой цвет"></div>
      <div class="grid">${list.map(m => `<div class="sw ${ss.t === m.id ? 'on' : ''}" data-id="${m.id}"><img src="materials/${m.id}/thumb.jpg" loading="lazy"><div>${esc(m.name)}</div></div>`).join('')}</div>
      ${ss.t ? `<div class="row" style="margin-top:8px"><label>Оттенок (умножается)</label><input type="color" id="mpTint" value="${ss.c || '#ffffff'}"></div>
      <div class="row"><label>Размер рисунка</label><span class="muted" id="mpSv">×${(ss.s || 1).toFixed(2)}</span></div><input type="range" id="mpS" min="0.25" max="4" step="0.05" value="${ss.s || 1}">` : ''}
      <div class="row" style="justify-content:flex-end;margin-top:8px"><button id="mpOk" class="on">Готово</button></div>`;
    pop.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cur = b.dataset.c; draw(); });
    pop.querySelectorAll('[data-solid]').forEach(b => b.onclick = () => { spec = b.dataset.solid; onPick(spec); draw(); });
    pop.querySelector('#mpCol').oninput = e => { spec = e.target.value; onPick(spec); };
    pop.querySelectorAll('.sw').forEach(b => b.onclick = () => { spec = { t: b.dataset.id }; onPick(spec); draw(); });
    const tint = pop.querySelector('#mpTint'); if (tint) tint.oninput = e => { spec = { ...normSpec(spec), c: e.target.value }; onPick(spec); };
    const sc = pop.querySelector('#mpS'); if (sc) sc.oninput = e => { spec = { ...normSpec(spec), s: +e.target.value }; pop.querySelector('#mpSv').textContent = '×' + (+e.target.value).toFixed(2); onPick(spec); };
    pop.querySelector('#mpOk').onclick = closeMatPop;
  };
  draw(); pop.classList.remove('hidden');
  const r = anchor.getBoundingClientRect(), ph = Math.min(pop.offsetHeight, innerHeight * 0.7);
  pop.style.left = clamp(r.left, 6, innerWidth - 386) + 'px'; pop.style.top = clamp(r.bottom + 6, 6, innerHeight - ph - 6) + 'px';
}
function closeMatPop() { $('#matPop').classList.add('hidden'); if (matPopCb) { matPopCb = null; commit(); renderRoomTab(); renderProps(); } }
addEventListener('pointerdown', e => { const pop = $('#matPop'); if (!pop.classList.contains('hidden') && !pop.contains(e.target) && !e.target.closest('.mat')) closeMatPop(); }, true);
// маленький вопрос с полем ввода (вместо prompt)
function ask(q, def, cb, x, y) {
  const el = $('#ask'); el.innerHTML = `<div class="q">${q}</div><div class="row"><input type="text" id="askIn" value="${esc(def ?? '')}" style="flex:1"><button id="askOk" class="on">OK</button><button id="askNo" class="ghost">Отмена</button></div>`;
  el.classList.remove('hidden'); el.style.left = clamp((x ?? innerWidth / 2 - 150), 6, innerWidth - 330) + 'px'; el.style.top = clamp((y ?? innerHeight / 2 - 50), 6, innerHeight - 120) + 'px';
  const inp = el.querySelector('#askIn'); setTimeout(() => { inp.focus(); inp.select(); }, 0);
  const done = ok => { el.classList.add('hidden'); if (ok) cb(inp.value); };
  el.querySelector('#askOk').onclick = () => done(true); el.querySelector('#askNo').onclick = () => done(false);
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
}

/* ---------- вкладка «Квартира» ---------- */
function renderFlatTab() {
  const el = $('#tab-flat');
  el.innerHTML = `<h3>Планировка</h3>
  <div class="note">Загрузите картинку плана (скриншот, фото, скан). Потом: задайте масштаб по одному известному размеру и щёлкайте «волшебной палочкой» внутри каждой комнаты — она сама найдёт стены. Двери и окна — тоже на плане.</div>
  <div class="row"><button id="fPlan" class="on wide">📐 ${P.plan ? 'Открыть планировку' : 'Загрузить планировку…'}</button></div>
  ${P.plan ? `<div class="row"><button id="fPlanNew" class="ghost wide">Заменить картинку…</button></div>` : ''}
  <h3>Комнаты (${P.rooms.length})</h3>
  <div class="list rlist">${P.rooms.map((r, i) => { const G = geom(r); return `<div class="li ${!P.whole && i === P.active ? 'sel' : ''}" data-i="${i}"><div class="t"><span>${esc(r.name)}</span><span class="muted">${(G.area / 10000).toFixed(1)} м²</span></div>
    <div class="s">${r.walls.length} стен · ${r.openings.length ? r.openings.length + ' проёмов · ' : ''}${r.items.length} предм.</div></div>`; }).join('')}</div>
  <div class="row"><button id="fAdd" class="ghost wide">+ комната вручную (прямоугольная)</button></div>
  <div class="note">Клик по комнате — открыть только её. «🏠 Вся квартира» — в списке сверху. Общая площадь: ${(P.rooms.reduce((s, r) => s + geom(r).area, 0) / 10000).toFixed(1)} м².</div>`;
  el.querySelector('#fPlan').onclick = () => P.plan ? enterPlan() : $('#planFile').click();
  el.querySelector('#fPlanNew')?.addEventListener('click', () => $('#planFile').click());
  el.querySelectorAll('.li[data-i]').forEach(li => li.onclick = () => { P.whole = false; setActive(+li.dataset.i); applyRoomVisibility(); renderFlatTab(); if (mode === 'plan') { PE.sel = room().id; drawPlan(); } else if (mode === 'fp') goInside(); else goOverview(); commit(); });
  el.querySelector('#fAdd').onclick = () => {
    const b = sceneBoxAll(), r = Object.assign(defaultRoom('Комната ' + (P.rooms.length + 1)), { items: [], openings: [], lights: [] });
    r.pos = { x: Math.round(b.x1 + 50), z: Math.round(b.z0) }; r.walls = rectWalls(350, 300); r.lights = [newLamp('bulb', 175, 150)];
    P.rooms.push(r); P.active = P.rooms.length - 1; P.whole = false; rebuildAll(); commit(); toast('Новая комната — задайте стены во вкладке «Комната» или подвиньте на планировке');
  };
}
function sceneBoxAll() { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; P.rooms.forEach(r => worldPts(r).forEach(p => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); })); return x0 > x1 ? { x0: 0, x1: 0, z0: 0, z1: 0 } : { x0, x1, z0, z1 }; }
$('#planFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { toast('Загружаю картинку…'); const path = await upload(f); const b = sceneBoxAll(); P.plan = { src: path, scale: 1, ox: P.rooms.length ? b.x0 : 0, oz: P.rooms.length ? b.z0 : 0, op: 0.85, cal: false }; planImg = null; planPix = null; commit(); enterPlan(); setPlanTool('scale'); toast('Картинка загружена. Теперь «📏 Масштаб»: два щелчка по концам известного размера'); }
  catch (er) { toast('Не удалось загрузить картинку'); }
});

/* ---------- вкладка «Комната» ---------- */
function renderRoomTab() {
  const r = room(), el = $('#tab-room'); if (!r) { el.innerHTML = ''; return; }
  el.innerHTML = `<h3>${esc(r.name)}</h3>
  <div class="row"><label>Название</label><input type="text" id="rName" value="${esc(r.name)}" style="width:170px"></div>
  <div class="row"><label>Высота потолка</label><input type="number" id="rH" value="${r.height}"><span class="u">см</span></div>
  <div class="row"><label>Толщина стен</label><input type="number" id="rT" value="${r.thick}"><span class="u">см</span></div>
  <h3>Отделка комнаты</h3>
  <div class="row"><label>Стены</label><span id="fWall"></span></div>
  <div class="row"><label>Пол</label><span id="fFloor"></span></div>
  <div class="row"><label>Потолок</label><span id="fCeil"></span></div>
  <div class="row"><label>Плинтус, наличники</label><span id="fBase"></span></div>
  <h3>Стены по промерам</h3>
  <div class="note">Обходите комнату по кругу: длина стены (по внутренней стороне) и куда поворачиваете в конце. Номера — на плане справа внизу. Квадратик — своя отделка этой стены (акцентная стена, фартук).</div>
  <table class="walls"><tr><th></th><th>длина, см</th><th>потом</th><th>угол°</th><th></th><th></th></tr>
  ${r.walls.map((w, i) => `<tr data-i="${i}"><td class="n">${i + 1}</td><td><input type="number" data-k="len" value="${w.len}" step="0.5"></td>
    <td><select data-k="dir"><option value="R" ${w.dir !== 'L' ? 'selected' : ''}>направо</option><option value="L" ${w.dir === 'L' ? 'selected' : ''}>налево</option></select></td>
    <td><input type="number" data-k="ang" value="${w.ang ?? 90}" style="width:52px"></td><td data-wf="${i}" style="white-space:nowrap"></td>
    <td><button class="ghost danger" data-del="${i}" title="Удалить стену">✕</button></td></tr>`).join('')}</table>
  <div class="row"><button id="wAdd" class="ghost">+ стена</button><button id="wFix" class="ghost" title="Подогнать последнюю стену так, чтобы контур замкнулся">Замкнуть</button></div>
  <div id="roomWarn"></div>
  <h3>Быстро: прямоугольная</h3>
  <div class="row"><input type="number" id="qa" value="${Math.round(r.walls[0]?.len || 400)}"><span>×</span><input type="number" id="qb" value="${Math.round(r.walls[1]?.len || 300)}"><span class="u">см</span><button id="qGo">Задать</button></div>
  <h3>Комната целиком</h3>
  <div class="row"><button id="rDel" class="ghost danger wide">Удалить эту комнату</button></div>`;
  const on = (id, ev, f) => { const x = el.querySelector(id); if (x) x.addEventListener(ev, f); };
  on('#rName', 'input', e => { r.name = e.target.value; renderRoomSel(); scheduleCommit(); });
  on('#rH', 'change', e => { r.height = clamp(+e.target.value || 250, 150, 600); rebuildSoon(); commit(); });
  on('#rT', 'change', e => { r.thick = clamp(+e.target.value || 12, 4, 60); rebuildSoon(); commit(); });
  const fin = (id, k, cats) => el.querySelector(id).appendChild(matChip(r.fin[k], s => { r.fin[k] = s; rebuildSoon(); }, cats));
  fin('#fWall', 'wall', ['wall', 'tile']); fin('#fFloor', 'floor', ['floor', 'tile']); fin('#fCeil', 'ceil', ['wall']); fin('#fBase', 'base', ['wood']);
  el.querySelectorAll('[data-wf]').forEach(td => { const i = +td.dataset.wf, w = r.walls[i];
    const b = matChip(w.fin || r.fin.wall, s => { w.fin = s; rebuildSoon(); }, ['wall', 'tile']); b.querySelector('span').remove(); b.title = 'Своя отделка стены ' + (i + 1); if (!w.fin) b.style.opacity = 0.45;
    td.appendChild(b); if (w.fin) { const x = document.createElement('button'); x.className = 'ghost'; x.textContent = '↺'; x.title = 'Как вся комната'; x.onclick = () => { delete w.fin; rebuildSoon(); renderRoomTab(); commit(); }; td.appendChild(x); } });
  el.querySelectorAll('table.walls tr[data-i]').forEach(tr => { const i = +tr.dataset.i;
    tr.querySelectorAll('[data-k]').forEach(inp => {
      inp.addEventListener('input', () => { const k = inp.dataset.k; if (k === 'len' && geom(r).gap < 1) return; r.walls[i][k] = k === 'dir' ? inp.value : +inp.value || 0; GM.delete(r.id); rebuildSoon(); });
      inp.addEventListener('change', () => { if (inp.dataset.k === 'len' && geom(r).gap < 1) { const v = +inp.value; if (v > 0 && setWallLength(r, i, v)) { rebuildSoon(); setTimeout(renderRoomTab, 150); toast('Стена ' + (i + 1) + ': ' + v + ' см — соседние стены подстроились, контур замкнут'); } } commit(); });   /* замкнутый контур — длина меняется так, чтобы он остался замкнутым */
      inp.addEventListener('focus', () => { hlWall = i; drawMap(); tr.classList.add('hl'); }); inp.addEventListener('blur', () => { hlWall = -1; drawMap(); tr.classList.remove('hl'); });
    }); });
  el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
    if (r.walls.length <= 3) { toast('Нужно хотя бы 3 стены'); return; } const i = +b.dataset.del; r.walls.splice(i, 1);
    r.openings = r.openings.filter(o => o.wall !== i).map(o => (o.wall > i ? Object.assign(o, { wall: o.wall - 1 }) : o)); GM.delete(r.id); rebuildSoon(); renderRoomTab(); renderOpenTab(); commit(); }));
  on('#wAdd', 'click', () => { r.walls.push({ len: 100, dir: 'R', ang: 90 }); GM.delete(r.id); rebuildSoon(); renderRoomTab(); commit(); });
  on('#wFix', 'click', () => { fixClosure(r); GM.delete(r.id); rebuildSoon(); renderRoomTab(); commit(); });
  on('#qGo', 'click', () => { const a = +$('#qa').value, b = +$('#qb').value; if (!(a > 50 && b > 50)) return; r.walls = rectWalls(a, b); r.openings = r.openings.filter(o => o.wall < 4); GM.delete(r.id); rebuildSoon(); renderRoomTab(); renderOpenTab(); commit(); });
  on('#rDel', 'click', e => {
    if (P.rooms.length < 2) { toast('Это единственная комната'); return; }
    if (!e.target.dataset.armed) { e.target.dataset.armed = 1; e.target.textContent = 'Нажмите ещё раз — удалить «' + r.name + '»'; setTimeout(() => { if (e.target.isConnected) { delete e.target.dataset.armed; e.target.textContent = 'Удалить эту комнату'; } }, 4000); return; }
    P.rooms.splice(P.active, 1); P.active = 0; rebuildAll(); commit(); toast('Комната удалена (Ctrl+Z — вернуть)');
  });
  renderRoomWarn();
}
function renderRoomWarn() {
  const el = $('#roomWarn'); if (!el) return; const G = geom(room());
  el.innerHTML = G.gap > 1 ? `<div class="warn">⚠ Контур не замыкается: конец последней стены не дошёл до начала первой на ${Math.round(G.gap)} см. Проверьте промеры или нажмите «Замкнуть».</div>` : `<div class="okc">✓ Контур замкнут · площадь ${(G.area / 10000).toFixed(2)} м²</div>`;
}
function fixClosure(r) {
  if (r.walls.length < 3) return; const pts = [{ x: 0, z: 0 }]; let a = (r.ang0 || 0) * DEG;
  r.walls.slice(0, -1).forEach(w => { const p = pts[pts.length - 1]; pts.push({ x: p.x + w.len * Math.cos(a), z: p.z + w.len * Math.sin(a) }); a += (w.dir === 'L' ? -1 : 1) * (w.ang ?? 90) * DEG; });
  const p = pts[pts.length - 1], L = Math.hypot(p.x, p.z); if (L < 1) return;
  const need = Math.atan2(-p.z, -p.x), pw = r.walls[r.walls.length - 2], prevA = a - (pw.dir === 'L' ? -1 : 1) * (pw.ang ?? 90) * DEG;
  const turn = ((need - prevA) / DEG + 540) % 360 - 180; pw.dir = turn >= 0 ? 'R' : 'L'; pw.ang = +Math.abs(turn).toFixed(1);
  const lw = r.walls[r.walls.length - 1]; lw.len = +L.toFixed(1); const back = (((r.ang0 || 0) * DEG - need) / DEG + 540) % 360 - 180; lw.dir = back >= 0 ? 'R' : 'L'; lw.ang = +Math.abs(back).toFixed(1);
  toast('Последняя стена: ' + lw.len + ' см');
}

/* ---------- вкладка «Двери, окна» ---------- */
function renderOpenTab() {
  const r = room(), el = $('#tab-open'); if (!r) return;
  const wallOpts = s => r.walls.map((w, i) => `<option value="${i}" ${i === s ? 'selected' : ''}>стена ${i + 1}</option>`).join('');
  el.innerHTML = `<h3>${esc(r.name)}: двери, окна, проёмы</h3>
  <div class="note">Удобнее ставить их на планировке (кнопки 🚪 🪟 ▯ — щелчок по стене). Здесь — точные размеры. «От угла» — от начала стены до края проёма. Проём двери сам прорезается и в стене соседней комнаты.</div>
  <div class="row"><button data-add="door">+ дверь</button><button data-add="window">+ окно</button><button data-add="arch">+ проём</button></div>
  <div class="list">${r.openings.map(o => `<div class="li" data-id="${o.id}">
    <div class="t"><span>${o.type === 'door' ? '🚪 Дверь' : o.type === 'window' ? '🪟 Окно' : '▯ Проём'} · стена ${o.wall + 1}</span><button class="ghost danger" data-odel="${o.id}">✕</button></div>
    <div class="ogrid"><label>стена<select data-k="wall">${wallOpts(o.wall)}</select></label><label>от угла, см<input type="number" data-k="off" value="${Math.round(o.off)}"></label>
      <label>ширина, см<input type="number" data-k="w" value="${o.w}"></label><label>высота, см<input type="number" data-k="h" value="${o.h}"></label>
      ${o.type === 'window' ? `<label>подоконник от пола, см<input type="number" data-k="sill" value="${o.sill}"></label>` : ''}
      ${o.type === 'door' ? `<label>петли<select data-k="hinge"><option value="L" ${o.hinge === 'L' ? 'selected' : ''}>слева</option><option value="R" ${o.hinge === 'R' ? 'selected' : ''}>справа</option></select></label>
      <label>открывается<select data-k="swing"><option value="in" ${o.swing !== 'out' ? 'selected' : ''}>в комнату</option><option value="out" ${o.swing === 'out' ? 'selected' : ''}>наружу</option></select></label>
      <label>цвет полотна<input type="color" data-k="color" value="${o.color || '#efeae2'}"></label>` : ''}</div></div>`).join('')}</div>
  <div class="note">Петли «слева/справа» — если стоять в комнате лицом к двери. Клик по двери в 3D — открыть/закрыть.</div>`;
  el.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => { const t = b.dataset.add, w = geom(r).walls[0]; r.openings.push(newOpening(t, 0, Math.max(0, w.L / 2 - 45))); rebuildSoon(); renderOpenTab(); commit(); }));
  el.querySelectorAll('[data-odel]').forEach(b => b.addEventListener('click', () => { r.openings = r.openings.filter(o => o.id !== b.dataset.odel); rebuildSoon(); renderOpenTab(); commit(); }));
  el.querySelectorAll('.li[data-id]').forEach(li => { const o = r.openings.find(x => x.id === li.dataset.id);
    li.querySelectorAll('[data-k]').forEach(inp => { inp.addEventListener('input', () => { const k = inp.dataset.k; o[k] = ['hinge', 'swing', 'color'].includes(k) ? inp.value : +inp.value || 0; rebuildSoon(); });
      inp.addEventListener('change', () => commit()); inp.addEventListener('focus', () => { hlWall = o.wall; drawMap(); }); inp.addEventListener('blur', () => { hlWall = -1; drawMap(); }); }); });
}
function newOpening(t, wall, off) { return t === 'door' ? { id: uid(), type: 'door', wall, off, w: 80, h: 205, hinge: 'L', swing: 'in' } : t === 'window' ? { id: uid(), type: 'window', wall, off, w: 140, h: 145, sill: 85 } : { id: uid(), type: 'arch', wall, off, w: 90, h: 210 }; }

/* ---------- вкладки «Мебель», «Свет», «Вид» ---------- */
function renderFurnTab() {
  const el = $('#tab-furn'), cats = [...new Set(Object.values(FURN).map(f => f.cat))];
  el.innerHTML = `<div class="note">Предмет появится в центре текущей комнаты — тяните его мышью. У стены прилипает сам (<kbd>Alt</kbd> — без прилипания). Материалы деталей — в карточке справа.</div>
  ${cats.map(c => `<div class="fcat">${c}</div><div class="catalog">${Object.entries(FURN).filter(([, f]) => f.cat === c).map(([k, f]) => `<button data-add="${k}"><b>${f.name}</b><span>${f.w}×${f.d}×${f.h}${f.open ? ' · открывается' : ''}</span></button>`).join('')}</div>`).join('')}
  <div class="fcat">Реалистичные 3D-модели</div><div class="catalog">${MODCAT.map(m => `<button data-model="${m.id}"><img src="models/${m.id}/thumb.png" loading="lazy" onerror="this.remove()"><b>${esc(m.name)}</b></button>`).join('')}</div>
  <div class="row"><button id="mImp" class="ghost wide">Загрузить свою модель (.glb)…</button></div>
  <div class="note">Свою модель конкретного товара можно взять с сайта производителя или из 3D-библиотек (формат .glb / .gltf). Она подгонится под размеры, которые вы укажете.</div>
  <h3>В комнате «<span id="furnRoom">${esc(room()?.name || '')}</span>»</h3><div class="list" id="furnList"></div>`;
  el.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => { const r = room(), G = geom(r), it = newItem(b.dataset.add, G.c.x, G.c.z, 0); r.items.push(it); buildItem(it, RV.get(r.id)); select('item', it.id); commit(); }));
  el.querySelectorAll('[data-model]').forEach(b => b.addEventListener('click', () => { const m = MODCAT.find(x => x.id === b.dataset.model); addModel('models/' + m.file, m.name); }));
  el.querySelector('#mImp').onclick = () => $('#modelFile').click();
  renderFurnList();
}
async function addModel(src, name) {
  try { toast('Загружаю модель…'); const { box } = await loadModel(src), s = new THREE.Vector3(); box.getSize(s);
    const r = room(), G = geom(r), it = { id: uid(), type: 'model', name, src, w: Math.round(s.x * 100) || 60, d: Math.round(s.z * 100) || 60, h: Math.round(s.y * 100) || 60, x: G.c.x, z: G.c.z, rot: 0, elev: 0, mat: {} };
    r.items.push(it); buildItem(it, RV.get(r.id)); select('item', it.id); commit(); }
  catch (e) { toast('Не удалось открыть модель'); }
}
$('#modelFile').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const p = await upload(f); addModel(p, f.name.replace(/\.[^.]+$/, '')); } catch (er) { toast('Не удалось загрузить файл'); } });
function renderFurnList() {
  const el = $('#furnList'); if (!el) return; const r = room();
  el.innerHTML = r.items.map(it => { const iss = itemIssues(it, r); return `<div class="li ${sel && sel.id === it.id ? 'sel' : ''}" data-id="${it.id}"><div class="t"><span>${esc(it.name)}</span><span class="muted">${Math.round(it.w)}×${Math.round(it.d)}×${Math.round(it.h)}</span></div>${iss.length ? `<div class="s" style="color:var(--bad)">⚠ ${iss.join(', ')}</div>` : ''}</div>`; }).join('') || '<div class="note">Пусто — добавьте мебель из списка выше.</div>';
  el.querySelectorAll('.li').forEach(li => li.addEventListener('click', () => select('item', li.dataset.id)));
}
function renderLightTab() {
  const el = $('#tab-light');
  el.innerHTML = `<h3>Добавить светильник</h3><div class="catalog">${Object.entries(LAMPS).map(([k, c]) => `<button data-add="${k}"><b>${c.name}</b><span>${c.lm} лм · ${c.k} K</span></button>`).join('')}</div>
  <div class="note">Тяните светильник мышью, высоту и яркость — в карточке справа. Включите «☾ Ночь» вверху — видно только свет ламп и их тени.</div>
  <h3>В комнате «<span id="lightRoom">${esc(room()?.name || '')}</span>»</h3><div class="list" id="lightList"></div>`;
  el.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => { const r = room(), G = geom(r), l = newLamp(b.dataset.add, G.c.x, G.c.z); l.y = Math.min(l.y, r.height - 4); r.lights.push(l); buildLamp(l, RV.get(r.id)); select('lamp', l.id); commit(); }));
  renderLightList();
}
function renderLightList() {
  const el = $('#lightList'); if (!el) return;
  el.innerHTML = room().lights.map(l => `<div class="li ${sel && sel.id === l.id ? 'sel' : ''}" data-id="${l.id}"><div class="t"><span><span class="chip" style="background:#${kelvin(l.k).getHexString(THREE.SRGBColorSpace)}"></span>${esc(l.name)}</span><span class="muted">${l.on ? l.lm + ' лм' : 'выкл'}</span></div></div>`).join('') || '<div class="note">Нет светильников.</div>';
  el.querySelectorAll('.li').forEach(li => li.addEventListener('click', () => select('lamp', li.dataset.id)));
}
/* Лампа под мебелью (13.12): линейная или точечная, подведённая под навесной предмет (низ выше 30 см — верхние шкафы, полки,
   ТВ на стене…), прилипает к его низу у фасада, поворачивается вдоль, линейная — по ширине предмета минус 3 см с краёв; крепление
   становится «накладным» (без подвесов). Отвели в сторону — снова на подвесах под потолком. Возвращает true, если лампа перестроена */
function lampUnder(l, r) {
  if (l.type === 'bulb') return false;
  const host = r.items.find(it => (it.elev || 0) >= 30 && it.type !== 'rug' && inPoly(itemCorners(it), l.x, l.z) || (l.under === it.id && inPoly(itemCorners(it, -8), l.x, l.z)));
  if (host) {
    const { az } = itemAxes(host), fz = host.d / 2 - 5, nx = host.x + az.x * fz, nz = host.z + az.z * fz, ny = Math.round(((host.elev || 0) - 3.2) * 10) / 10, nl = l.type === 'line' ? Math.max(20, Math.round(host.w - 6)) : l.len;
    const same = l.under === host.id && l.y === ny && l.rot === host.rot && l.len === nl;
    if (l.type === 'line') { l.x = nx; l.z = nz; l.rot = host.rot; l.len = nl; }
    Object.assign(l, { y: ny, mount: 'surface', under: host.id, dir: 'down' });
    if (same) { lampObjs.get(l.id).g.position.set(M(l.x), 0, M(l.z)); return true; }
    buildLamp(l); return true;
  }
  if (l.under) { delete l.under; l.mount = 'hang'; l.y = Math.min(LAMPS[l.type].y, r.height - 4); buildLamp(l); return true; }
  return false;
}
/* ============================== ВСТРОИТЬ МЕБЕЛЬ ============================== */
// Выбранная мебель + щелчок по полу: задней стенкой к ближайшей стене (зазор 2 мм), ширина — до ближайших препятствий слева и
// справа вдоль стены (стены, выступы, другая мебель на той же высоте) минус по 2 мм; по галочке — высота до потолка минус 2 мм.
const EMB = { id: null, ghost: null, fit: null, t: 0 }, EMB_GAP = 0.2;
const BASE_T = 1.6, BASE_H = 7;   // плинтус: толщина и высота, см (такой строится в buildRoomView)
const baseOf = it => (it.elev || 0) < BASE_H ? BASE_T : 0;   // мебель ниже верха плинтуса упирается в плинтус, а не в стену
function embedStart(id) { if (RU.on) rulerToggle(false); EMB.id = id; cv.style.cursor = 'crosshair'; renderProps();
  $('#hint').innerHTML = '📐 <b>Встроить:</b> щёлкните точку на полу, куда поставить — ширина подберётся между стенами и соседней мебелью (зазор 2 мм) · тянуть мышью — вращать вид · <kbd>Esc</kbd> — отмена'; }
function embedStop() { EMB.id = null; EMB.fit = null; if (EMB.ghost) EMB.ghost.visible = false; cv.style.cursor = 'default'; renderProps(); applyMode(); req(); }
function rayHitSeg(S, dir, a, b) {   // луч S + t·dir (t>0) и отрезок ab → t или null
  const ex = b.x - a.x, ez = b.z - a.z, den = dir.x * ez - dir.z * ex; if (Math.abs(den) < 1e-9) return null;
  const t = ((a.x - S.x) * ez - (a.z - S.z) * ex) / den, u = ((a.x - S.x) * dir.z - (a.z - S.z) * dir.x) / den;
  return t > 1e-6 && u >= -1e-6 && u <= 1 + 1e-6 ? t : null;
}
function embedFit(e) {
  const it = findItem(EMB.id); if (!it) return null; const fh = floorHit(e, 0); if (!fh) return null;
  const wx = fh.x * 100, wz = fh.z * 100, r = (P.whole ? P.rooms : [room()]).find(q => inPoly(geom(q).pts, wx - q.pos.x, wz - q.pos.z)); if (!r) return { err: 'Укажите точку внутри комнаты' };
  const G = geom(r), px = wx - r.pos.x, pz = wz - r.pos.z;
  let w = null, wd = 1e9; G.walls.forEach(q => { const d = segDist(px, pz, q.A.x, q.A.z, q.B.x, q.B.z); if (d < wd) { wd = d; w = q; } });
  const D = it.d, u0 = (px - w.A.x) * w.d.x + (pz - w.A.z) * w.d.z, el = it.elev || 0, bt = baseOf(it);
  const H = P.view.embedCeil ? r.height - el - EMB_GAP : it.h, top = el + H;
  const obst = G.walls.map(q => [{ x: q.A.x + q.nin.x * bt, z: q.A.z + q.nin.z * bt }, { x: q.B.x + q.nin.x * bt, z: q.B.z + q.nin.z * bt }]);   // препятствия: стены (а у пола — лицо плинтуса) и мебель, пересекающая по высоте
  r.items.forEach(o => { if (o === it || o.type === 'rug') return; const e0 = o.elev || 0; if (e0 >= top - 0.5 || el >= e0 + o.h - 0.5) return; const C = itemCorners(o); for (let i = 0; i < 4; i++) obst.push([C[i], C[(i + 1) % 4]]); });
  let tR = 1e9, tL = 1e9;
  [bt + EMB_GAP + 1, bt + EMB_GAP + D / 2, bt + EMB_GAP + D - 1].forEach(s => { const S = { x: w.A.x + w.d.x * u0 + w.nin.x * s, z: w.A.z + w.d.z * u0 + w.nin.z * s };
    obst.forEach(([a, b]) => { const t1 = rayHitSeg(S, w.d, a, b); if (t1 != null && t1 < tR) tR = t1; const t2 = rayHitSeg(S, { x: -w.d.x, z: -w.d.z }, a, b); if (t2 != null && t2 < tL) tL = t2; }); });
  if (tR > 5000 || tL > 5000) return { err: 'Не нашёл стен по бокам' };
  const W = Math.round((tL + tR - 2 * EMB_GAP) * 10) / 10; if (W < 5) return { err: 'Здесь слишком узко' };
  const u = u0 + (tR - tL) / 2, c = bt + EMB_GAP + D / 2;
  return { r, it, W, H: Math.round(H * 10) / 10, D, x: w.A.x + w.d.x * u + w.nin.x * c, z: w.A.z + w.d.z * u + w.nin.z * c, rot: Math.round(Math.atan2(w.nin.x, w.nin.z) / DEG * 10) / 10, el };
}
function embedPreview(e) {
  const now = performance.now(); if (now - EMB.t < 40) return; EMB.t = now; const f = embedFit(e); EMB.fit = f;
  if (!EMB.ghost) { EMB.ghost = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#3fd0ff', transparent: true, opacity: 0.35, depthTest: false })); EMB.ghost.renderOrder = 25;
    EMB.ghost.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#3fd0ff', depthTest: false }))); scene.add(EMB.ghost); }
  if (!f || f.err) { EMB.ghost.visible = false; $('#hint').innerHTML = '📐 <b>Встроить:</b> ' + (f && f.err ? f.err : 'щёлкните точку на полу') + ' · <kbd>Esc</kbd> — отмена'; req(); return; }
  EMB.ghost.visible = true; EMB.ghost.scale.set(M(f.W), M(f.H), M(f.D)); EMB.ghost.rotation.y = f.rot * DEG; EMB.ghost.position.set(M(f.r.pos.x + f.x), M(f.el + f.H / 2), M(f.r.pos.z + f.z));
  $('#hint').innerHTML = `📐 <b>Встроить «${esc(f.it.name)}»:</b> ширина <b>${(f.W / 100).toFixed(3).replace('.', ',')} м</b>${P.view.embedCeil ? `, высота <b>${(f.H / 100).toFixed(3).replace('.', ',')} м</b>` : ''} · зазоры по 2 мм · щёлкните — поставить · <kbd>Esc</kbd> — отмена`; req();
}
function embedApply(e) {
  const f = embedFit(e); if (!f) return; if (f.err) { toast(f.err); return; }
  const { r, it } = f, from = roomOfItem(it.id);
  if (from !== r) { from.items = from.items.filter(x => x !== it); r.items.push(it); const o = itemObjs.get(it.id); if (o) { o.g.parent && o.g.parent.remove(o.g); disposeTree(o.g); itemObjs.delete(it.id); } }
  Object.assign(it, { w: f.W, h: f.H, x: Math.round(f.x * 10) / 10, z: Math.round(f.z * 10) / 10, rot: f.rot });
  buildItem(it, RV.get(r.id)); embedStop(); select('item', it.id); commit(); drawMap();
  toast(`Встроено: «${it.name}» ${(f.W / 100).toFixed(3).replace('.', ',')} м шириной${P.view.embedCeil ? ', ' + (f.H / 100).toFixed(3).replace('.', ',') + ' м высотой' : ''} — зазоры по 2 мм`);
}

/* ============================== РУЛЕТКА (3D) ============================== */
// Щелчки по любой поверхности (пол, стены, мебель) — точки ломаной; длины отрезков и общая; щелчок по первой точке — замкнуть, площадь.
// Прилипает к углам комнат и мебели (14 px), Shift — по одной оси (вдоль X / Y / Z). Enter или двойной щелчок — закончить, Esc — сбросить.
const RU = { on: false, obj: false, list: [], cur: [], grp: new THREE.Group(), labels: [], info: '' };
scene.add(RU.grp); RU.grp.renderOrder = 30;
const ruMat = new THREE.LineBasicMaterial({ color: '#ffcc33', depthTest: false, transparent: true }), ruDot = new THREE.MeshBasicMaterial({ color: '#ffcc33', depthTest: false, transparent: true });
function rulerToggle(on) {
  RU.on = on ?? !RU.on; if (!RU.on) { RU.cur = []; } cv.style.cursor = RU.on ? 'crosshair' : 'default'; renderSnapBar(); rulerDraw();
  if (VIEW) { syncRuBar(); const rb = $('#vRuBtn'); if (rb) rb.classList.toggle('on', RU.on); if (!RU.on) { RU.list = []; rulerDraw(); } return; }
  $('#hint').innerHTML = RU.on ? '📏 <b>Рулетка:</b> щёлкайте по точкам — пол, стены, мебель (липнет к углам) · <kbd>Shift</kbd> — строго по оси · по первой точке — замкнуть (площадь) · <kbd>Enter</kbd> / двойной щелчок — закончить · <kbd>Backspace</kbd> — убрать точку · <kbd>Esc</kbd> — сбросить' : '';
  if (!RU.on) applyMode();
}
const TOUCHY = VIEW || matchMedia('(pointer: coarse)').matches;   // палец — крупнее зона прилипания
function rulerSnapCands() {   // в метрах: точки (углы) и рёбра — комнат (пол, потолок, вертикальные углы), мебели, дверей и окон
  const pts = [], segs = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  (P.whole ? P.rooms : [room()]).forEach(r => {
    const H = M(r.height), G = geom(r), W = G.pts.map(p => [M(p.x + r.pos.x), M(p.z + r.pos.z)]);
    W.forEach(([x, z], i) => { const [x2, z2] = W[(i + 1) % W.length]; pts.push(V(x, 0, z), V(x, H, z));   /* углы комнат — без штрафа */ segs.push([V(x, 0, z), V(x, H, z)], [V(x, 0, z), V(x2, 0, z2)], [V(x, H, z), V(x2, H, z2)]); });
    r.openings.forEach(o => { const w = G.walls[o.wall]; if (!w) return; const y0 = M(o.type === 'window' ? o.sill : 0), y1 = y0 + M(o.h);
      const at = u => [M(r.pos.x + w.A.x + w.d.x * u), M(r.pos.z + w.A.z + w.d.z * u)], [ax, az] = at(o.off), [bx, bz] = at(o.off + o.w);
      const c = [V(ax, y0, az), V(bx, y0, bz), V(bx, y1, bz), V(ax, y1, az)]; c.forEach(q => { q.bias = 3; pts.push(q); }); for (let i = 0; i < 4; i++) segs.push([c[i], c[(i + 1) % 4]]); });
    r.items.forEach(it => { const y0 = M(it.elev || 0), y1 = M((it.elev || 0) + it.h), C = itemCorners(it).map(c => [M(c.x + r.pos.x), M(c.z + r.pos.z)]);
      C.forEach(([x, z], i) => { const [x2, z2] = C[(i + 1) % 4]; const a = V(x, y0, z), b = V(x, y1, z); a.bias = b.bias = 5; pts.push(a, b);   /* мебель у самого угла комнаты — угол комнаты важнее */ segs.push([V(x, y0, z), V(x, y1, z)], [V(x, y0, z), V(x2, y0, z2)], [V(x, y1, z), V(x2, y1, z2)]); }); });
  });
  return { pts, segs };
}
function rulerPoint(e) {
  setRay(e); const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, S = rulerSnapCands();
  const scr = c => { const v = c.clone().project(camera); return v.z > 1 ? null : [(v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height]; };
  let best = null, bd = TOUCHY ? 28 : 14;   // 1) углы
  for (const c of S.pts) { const q = scr(c); if (!q) continue; const d = Math.hypot(q[0] - mx, q[1] - my) + (c.bias || 0); if (d < bd) { bd = d; best = c; } }
  if (!best) { bd = TOUCHY ? 18 : 9;   // 2) рёбра: ближайшая точка ребра на экране
    for (const [a, b] of S.segs) { const qa = scr(a), qb = scr(b); if (!qa || !qb) continue; const dx = qb[0] - qa[0], dy = qb[1] - qa[1], L2 = dx * dx + dy * dy || 1, t = clamp(((mx - qa[0]) * dx + (my - qa[1]) * dy) / L2, 0, 1);
      const d = Math.hypot(qa[0] + dx * t - mx, qa[1] + dy * t - my); if (d < bd) { bd = d; best = a.clone().lerp(b, t); } } }
  let p = best ? best.clone() : null, snapped = !!best;
  if (!p) { const objs = []; RV.forEach(v => { if (v.g.visible) objs.push(v.g); });
    const h = ray.intersectObjects(objs, true).find(h => h.object.isMesh && h.object.material !== ghostMat && h.object.visible && !h.object.userData.sel);
    p = h ? h.point.clone() : floorHit(e, 0); }
  if (!p) return null;
  const last = RU.cur[RU.cur.length - 1];
  if (last && e.shiftKey) { const d = p.clone().sub(last), a = ['x', 'y', 'z'].reduce((m, k) => Math.abs(d[k]) > Math.abs(d[m]) ? k : m, 'x'); const q = last.clone(); q[a] = p[a]; p = q; }
  return { p, snapped };
}
/* «📐 Размеры объекта»: тап по мебели / двери / окну / стене / полу — все его размеры линиями с подписями (прежние размеры объекта убираются) */
function objectDims(e) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), out = [], seg = (a, b, closed) => { const m = [a, b]; m.dim = 1; out.push(m); }, lift = 0.01;
  let info = ''; const p = pick(e);
  if (p && p.kind === 'item') { const it = findItem(p.id), r = roomOfItem(p.id), y0 = M(it.elev || 0) + lift, y1 = M((it.elev || 0) + it.h), C = itemCorners(it).map(c => [M(c.x + r.pos.x), M(c.z + r.pos.z)]);
    const fl = C[3], fr = C[2], br = C[1]; seg(V(fl[0], y0, fl[1]), V(fr[0], y0, fr[1])); seg(V(fr[0], y0, fr[1]), V(br[0], y0, br[1])); seg(V(fr[0], y0 - lift, fr[1]), V(fr[0], y1, fr[1]));
    info = `${esc(it.name)}: ${Math.round(it.w * 10) / 10} × ${Math.round(it.d * 10) / 10} × ${Math.round(it.h * 10) / 10} см${it.elev ? ', от пола ' + it.elev + ' см' : ''}`; }
  else if (p && p.kind === 'opening') { const f = findOpening(p.id), { r, o } = f, w = geom(r).walls[o.wall], y0 = M(o.type === 'window' ? o.sill : 0), y1 = y0 + M(o.h);
    const at = u => [M(r.pos.x + w.A.x + w.d.x * u + w.nin.x * 1), M(r.pos.z + w.A.z + w.d.z * u + w.nin.z * 1)], [ax, az] = at(o.off), [bx, bz] = at(o.off + o.w);
    seg(V(ax, y0 + lift, az), V(bx, y0 + lift, bz)); seg(V(bx, y0, bz), V(bx, y1, bz)); if (o.type === 'window') seg(V(ax, lift, az), V(ax, y0, az));
    info = `${o.type === 'door' ? 'Дверь' : o.type === 'window' ? 'Окно' : 'Проём'}: ${o.w} × ${o.h} см${o.type === 'window' ? ', подоконник ' + o.sill + ' см от пола' : ''}`; }
  else {
    setRay(e); let wv = null, rv = null, best = 1e9; RV.forEach(v => { if (!v.g.visible) return; v.walls.forEach(x => { const h = ray.intersectObject(x.g, true).find(h => h.object.isMesh && h.object.material !== ghostMat); if (h && h.distance < best) { best = h.distance; wv = x; rv = v; } }); });
    const fh = floorHit(e, 0), fr = fh && (P.whole ? P.rooms : [room()]).find(q => inPoly(geom(q).pts, fh.x * 100 - q.pos.x, fh.z * 100 - q.pos.z)), fd = fh ? camera.position.distanceTo(fh) : 1e9;
    if (wv && best < fd - 0.02) { const r = rv.r, w = wv.w, H = M(r.height), A = [M(r.pos.x + w.A.x + w.nin.x), M(r.pos.z + w.A.z + w.nin.z)], B = [M(r.pos.x + w.B.x + w.nin.x), M(r.pos.z + w.B.z + w.nin.z)];
      seg(V(A[0], lift, A[1]), V(B[0], lift, B[1])); seg(V(B[0], 0, B[1]), V(B[0], H, B[1])); info = `Стена ${w.i + 1} («${esc(r.name)}»): ${Math.round(w.L * 10) / 10} см, высота ${r.height} см`; }
    else if (fr) { const G = geom(fr), m = G.pts.map(q => V(M(q.x + fr.pos.x), lift, M(q.z + fr.pos.z))); m.closed = true; m.dim = 1; out.push(m);
      info = `«${esc(fr.name)}»: площадь ${(G.area / 10000).toFixed(2).replace('.', ',')} м², периметр ${fmtLen(G.walls.reduce((s, w) => s + w.L, 0) / 100)}`; }
  }
  if (!out.length) { toast('Тапните по мебели, двери, окну, стене или полу'); return; }
  RU.list = RU.list.filter(m => !m.dim).concat(out); RU.info = info; rulerDraw(); if (VIEW) syncRuBar(); else toast(info.replace(/<[^>]+>/g, ''));
}
function rulerClick(e) {
  if (RU.obj) { objectDims(e); return; }
  const r = rulerPoint(e); if (!r) return;
  if (RU.cur.length > 2) { const f = RU.cur[0].clone().project(camera), cr = cv.getBoundingClientRect(); if (Math.hypot((f.x + 1) / 2 * cr.width - (e.clientX - cr.left), (1 - f.y) / 2 * cr.height - (e.clientY - cr.top)) < (TOUCHY ? 26 : 12)) { RU.cur.closed = true; rulerFinish(); return; } }
  RU.cur.push(r.p); rulerDraw(); const n = RU.cur.length; if (VIEW) { syncRuBar(); return; }
  if (n > 1) toast('Отрезок: ' + fmtLen(RU.cur[n - 1].distanceTo(RU.cur[n - 2])) + (n > 2 ? ' · всего ' + fmtLen(polyLen(RU.cur)) : ''));
}
function rulerFinish() { if (RU.cur.length > 1) { const m = RU.cur.slice(); m.closed = !!RU.cur.closed; RU.list.push(m); } RU.cur = []; rulerDraw(); if (VIEW) syncRuBar(); }
function syncRuBar() {   // телефон: панель рулетки сверху — режим, длины и кнопки вместо клавиш
  const b = $('#ruBar'); if (!b) return; b.classList.toggle('hidden', !RU.on); if (!RU.on) return; const c = RU.cur, n = c.length;
  const last = RU.list.filter(m => !m.dim).slice(-1)[0];
  const info = n > 1 ? `отрезок <b>${fmtLen(c[n - 1].distanceTo(c[n - 2]))}</b>${n > 2 ? ' · всего <b>' + fmtLen(polyLen(c)) + '</b>' : ''}`
    : n === 1 ? 'тапните вторую точку' : last ? `замер: <b>${fmtLen(polyLen(last, last.closed))}</b>${last.closed ? ' · ' + polyArea(last).toFixed(2).replace('.', ',') + ' м²' : ''} · тапните — новый` : 'тапните первую точку — липнет к углам и рёбрам';
  const mode = `<div class="rm"><button data-m="0" class="${RU.obj ? '' : 'on'}">📏 По точкам</button><button data-m="1" class="${RU.obj ? 'on' : ''}">📐 Размеры объекта</button></div>`;
  b.innerHTML = mode + (RU.obj
    ? `<div class="ri">${RU.info ? '📐 <b>' + RU.info + '</b>' : 'тапните по мебели, двери, окну, стене или полу'}</div><div class="rb"><button data-a="clr">Очистить</button><button data-a="exit">✕ Выйти</button></div>`
    : `<div class="ri">📏 ${info}</div><div class="rb"><button data-a="undo" ${n ? '' : 'disabled'}>↶</button><button data-a="done" ${n > 1 ? '' : 'disabled'}>Готово</button><button data-a="clr">Очистить</button><button data-a="exit">✕</button></div>`);
  b.querySelectorAll('[data-m]').forEach(x => x.onclick = () => { RU.obj = x.dataset.m === '1'; RU.cur = []; rulerDraw(); syncRuBar(); });
  b.querySelectorAll('[data-a]').forEach(x => x.onclick = () => { const a = x.dataset.a; if (a === 'undo') { RU.cur.pop(); rulerDraw(); } if (a === 'done') rulerFinish(); if (a === 'clr') { RU.list = []; RU.cur = []; RU.info = ''; rulerDraw(); } if (a === 'exit') { rulerToggle(false); } syncRuBar(); });
}
cv.addEventListener('dblclick', () => { if (RU.on) { RU.cur.pop(); rulerFinish(); } });
const fmtLen = m => m >= 1 ? m.toFixed(2).replace('.', ',') + ' м' : Math.round(m * 1000) / 10 + ' см';
const polyLen = (a, closed) => a.reduce((s, p, i) => i ? s + p.distanceTo(a[i - 1]) : 0, 0) + (closed && a.length > 2 ? a[a.length - 1].distanceTo(a[0]) : 0);
function polyArea(a) {   // площадь замкнутого контура (по проекции на его плоскость)
  if (a.length < 3) return 0; const n = new THREE.Vector3();
  for (let i = 0; i < a.length; i++) { const p = a[i], q = a[(i + 1) % a.length]; n.x += (p.y - q.y) * (p.z + q.z); n.y += (p.z - q.z) * (p.x + q.x); n.z += (p.x - q.x) * (p.y + q.y); }
  return n.length() / 2;
}
function rulerDraw() {
  RU.grp.children.forEach(c => { if (c.geometry) c.geometry.dispose(); }); RU.grp.clear();
  const all = RU.list.concat(RU.cur.length ? [RU.cur] : []);
  all.forEach(m => { if (m.length > 1) { const pts = m.concat(m.closed ? [m[0]] : []); const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ruMat); l.renderOrder = 30; RU.grp.add(l); }
    m.forEach(p => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), ruDot); d.position.copy(p); d.renderOrder = 31; RU.grp.add(d); }); });
  const box = $('#ruLabels'); box.innerHTML = ''; RU.labels = [];
  all.forEach(m => { const segs = m.length - 1 + (m.closed ? 1 : 0);
    for (let i = 0; i < segs; i++) { const a = m[i], b = m[(i + 1) % m.length], el = document.createElement('div'); el.className = 'rul'; el.textContent = fmtLen(a.distanceTo(b)); box.appendChild(el); RU.labels.push({ el, p: a.clone().add(b).multiplyScalar(0.5) }); }
    if (m.length > 2 || m.closed) { const el = document.createElement('div'); el.className = 'rul tot'; el.textContent = (m.closed ? 'периметр ' : 'всего ') + fmtLen(polyLen(m, m.closed)) + (m.closed ? ' · площадь ' + polyArea(m).toFixed(2).replace('.', ',') + ' м²' : ''); box.appendChild(el);
      const c = m.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / m.length); RU.labels.push({ el, p: m.closed ? c : m[m.length - 1].clone(), dy: m.closed ? 0 : -22 }); } });
  req();
}
function rulerLabels() {
  const r = cv.getBoundingClientRect(), hide = mode === 'plan';
  RU.labels.forEach(L => { const v = L.p.clone().project(camera); const ok = !hide && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    L.el.style.display = ok ? '' : 'none'; if (ok) { L.el.style.left = ((v.x + 1) / 2 * r.width) + 'px'; L.el.style.top = ((1 - v.y) / 2 * r.height + (L.dy || 0)) + 'px'; } });
}
function renderSnapBar() {
  const v = P.view, b = $('#snapBar'); if (!b) return;
  b.innerHTML = [['snapWall', '🧲 К стенам', 'Мебель прилипает к стене, если подвести ближе 12 см'], ['snapItems', '🧲 К мебели', 'Мебель встаёт встык к соседней и выравнивается по фасаду'], ['noOut', '🚫 Не за стены', 'Мебель и светильники нельзя вытащить за стены комнаты']]
    .map(([k, n, t]) => `<button data-sb="${k}" class="${v[k] ? 'on' : ''}" title="${t}">${n}</button>`).join('')
    + `<span style="width:1px;background:var(--line);margin:0 3px"></span><button id="ruBtn" class="${RU.on ? 'on' : ''}" title="Рулетка: измерить расстояния, контуры, площадь (клавиша M)">📏 Рулетка</button>${RU.on ? `<button id="ruObj" class="${RU.obj ? 'on' : ''}" title="Щелчок по мебели, двери, окну, стене или полу — показать все его размеры">📐 Размеры объекта</button>` : ''}${RU.list.length ? '<button id="ruClr" class="ghost" title="Стереть все замеры">✕ замеры</button>' : ''}`;
  b.querySelector('#ruBtn').onclick = () => rulerToggle(); const ro = b.querySelector('#ruObj'); if (ro) ro.onclick = () => { RU.obj = !RU.obj; RU.cur = []; rulerDraw(); renderSnapBar(); }; const rc = b.querySelector('#ruClr'); if (rc) rc.onclick = () => { RU.list = []; RU.cur = []; rulerDraw(); renderSnapBar(); };
  b.querySelectorAll('[data-sb]').forEach(x => x.onclick = () => { v[x.dataset.sb] = !v[x.dataset.sb]; renderSnapBar(); commit(); toast(x.title + ': ' + (v[x.dataset.sb] ? 'включено' : 'выключено')); });
  b.classList.toggle('hidden', mode === 'plan');
}
function renderViewTab() {
  const v = P.view, el = $('#tab-view');
  el.innerHTML = `<h3>Освещение</h3>
  <div class="seg"><button data-day="1" class="${v.day ? 'on' : ''}">☀ День</button><button data-day="0" class="${!v.day ? 'on' : ''}">☾ Ночь</button></div>
  <div class="row"><label>Солнце: высота</label><span class="muted" id="vAltV">${v.sunAlt}°</span></div><input type="range" id="vAlt" min="3" max="75" value="${v.sunAlt}">
  <div class="row"><label>Солнце: направление</label><span class="muted" id="vAzV">${v.sunAz}°</span></div><input type="range" id="vAz" min="0" max="359" value="${v.sunAz}">
  <div class="row"><label>Экспозиция</label><span class="muted" id="vExV">${v.exposure.toFixed(2)}</span></div><input type="range" id="vEx" min="0.2" max="3" step="0.05" value="${v.exposure}">
  <h3>Скорость и качество</h3>
  <div class="row"><label>Тени от ламп</label><select id="vSh"><option value="room" ${v.shadows === 'room' ? 'selected' : ''}>в текущей комнате</option><option value="all" ${v.shadows === 'all' ? 'selected' : ''}>везде (медленнее)</option><option value="off" ${v.shadows === 'off' ? 'selected' : ''}>выключены</option></select></div>
  <div class="row"><label>Чёткость при вращении</label><select id="vQ"><option value="auto" ${v.quality === 'auto' ? 'selected' : ''}>авто (быстро)</option><option value="high" ${v.quality === 'high' ? 'selected' : ''}>всегда высокая</option></select></div>
  <h3>Стены в обзоре</h3>
  <div class="row"><label>Одна комната</label><select id="vWR"><option value="auto" ${v.wallsRoom === 'auto' ? 'selected' : ''}>прятать ближние</option><option value="cut" ${v.wallsRoom === 'cut' ? 'selected' : ''}>срез на 1.15 м</option><option value="all" ${v.wallsRoom === 'all' ? 'selected' : ''}>все целиком</option></select></div>
  <div class="row"><label>Общие стены соседних комнат</label><select id="vMW"><option value="1" ${v.mergeWalls ? 'selected' : ''}>одна перегородка</option><option value="0" ${!v.mergeWalls ? 'selected' : ''}>у каждой своя</option></select></div>
  <div class="row"><label>Вся квартира</label><select id="vWW"><option value="cut" ${v.wallsWhole === 'cut' ? 'selected' : ''}>срез на 1.15 м</option><option value="auto" ${v.wallsWhole === 'auto' ? 'selected' : ''}>прятать ближние</option><option value="all" ${v.wallsWhole === 'all' ? 'selected' : ''}>все целиком</option></select></div>
  <h3>Управление</h3>
  <div class="note"><b>Обзор:</b> левая кнопка — вращать, правая — сдвигать, колесо — ближе.<br><b>Внутри:</b> тяните мышью — осмотреться, <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> — шагать (через двери — в соседние комнаты), колесо — угол обзора.<br><b>Мебель:</b> клик — выбрать, тянуть — двигать, двойной клик или <kbd>O</kbd> — открыть, <kbd>R</kbd> — повернуть на 90°, <kbd>Shift</kbd>+<kbd>R</kbd> — на 15°, <kbd>Del</kbd> — удалить. <kbd>Ctrl</kbd>+<kbd>Z</kbd> — отменить. <kbd>Shift</kbd>+<kbd>F</kbd> — счётчик кадров.</div>
  <div class="note">Материалы: ambientCG, 3D-модели: Poly Haven — свободная лицензия CC0.</div>`;
  el.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => { v.day = b.dataset.day === '1'; updateSun(); renderViewTab(); commit(); }));
  const rng = (id, k, f) => { const x = el.querySelector(id); x.addEventListener('input', () => { v[k] = +x.value; el.querySelector(id + 'V').textContent = f(v[k]); updateSun(); }); x.addEventListener('change', commit); };
  rng('#vAlt', 'sunAlt', x => x + '°'); rng('#vAz', 'sunAz', x => x + '°'); rng('#vEx', 'exposure', x => x.toFixed(2));
  el.querySelector('#vSh').onchange = e => { v.shadows = e.target.value; relightShadows(); updateSun(); commit(); };
  el.querySelector('#vQ').onchange = e => { v.quality = e.target.value; commit(); };
  el.querySelector('#vWR').onchange = e => { v.wallsRoom = e.target.value; wallStateDirty = true; commit(); };
  el.querySelector('#vWW').onchange = e => { v.wallsWhole = e.target.value; wallStateDirty = true; commit(); };
  el.querySelector('#vMW').onchange = e => { v.mergeWalls = e.target.value === '1'; buildAll(); commit(); };
}
$('#dayBtn').addEventListener('click', () => { P.view.day = !P.view.day; updateSun(); renderViewTab(); commit(); });

/* ---------- карточка выбранного ---------- */
function renderProps() {
  const el = $('#props'); if (!sel || mode === 'plan') { el.classList.add('hidden'); return; } el.classList.remove('hidden');
  if (sel.kind === 'item') {
    const it = findItem(sel.id); if (!it) { el.classList.add('hidden'); return; }
    const r = roomOfItem(it.id), iss = itemIssues(it, r), rt = runtime.get(it.id), opened = rt && rt.target > 0.5, F = FURN[it.type];
    el.innerHTML = `<h4><input type="text" id="pName" value="${esc(it.name)}"><button class="ghost" id="pClose" title="Снять выделение">✕</button></h4>
    <div class="ogrid"><label>ширина, см<input type="number" data-k="w" step="0.1" value="${Math.round(it.w * 10) / 10}"></label><label>глубина, см<input type="number" data-k="d" step="0.1" value="${Math.round(it.d * 10) / 10}"></label>
      <label>высота, см<input type="number" data-k="h" step="0.1" value="${Math.round(it.h * 10) / 10}"></label><label>от пола, см<input type="number" data-k="elev" value="${it.elev || 0}"></label>
      <label>поворот, °<input type="number" data-k="rot" value="${Math.round(it.rot)}"></label><label>&nbsp;<button id="pRot">⟳ 90°</button></label></div>
    <div id="pMats" style="margin-top:6px"></div>
    ${iss.length ? `<div class="warn">⚠ ${iss.join('<br>⚠ ')}</div>` : `<div class="okc">✓ Встаёт свободно</div>`}
    <div class="btns">${canOpen(it) ? `<button id="pOpen">${opened ? 'Закрыть' : 'Открыть'}</button>` : ''}<button id="pCopy">Копия</button><button id="pDel" class="danger">Удалить</button></div>
    <div class="btns" style="margin-top:6px;align-items:center"><button id="pEmb" class="${EMB.id === it.id ? 'on' : ''}" title="Щёлкните точку на полу — мебель встанет к ближайшей стене и сама растянется по ширине между стенами/соседней мебелью с зазором 2 мм">📐 Встроить</button>
      <label class="muted" style="display:flex;gap:5px;align-items:center;font-size:12px"><input type="checkbox" id="pEmbH" ${P.view.embedCeil ? 'checked' : ''}> и до потолка</label></div>`;
    const pm = el.querySelector('#pMats');
    if (F) Object.keys(F.parts).forEach(p => { const row = document.createElement('div'); row.className = 'row'; row.innerHTML = `<label>${PART_RU[p] || p}</label>`;
      row.appendChild(matChip(itemSpec(it, p), s => { it.mat = Object.assign({}, it.mat, { [p]: s }); buildItem(it); }, p === 'fabric' || p === 'linen' ? ['fabric', 'leather'] : p === 'top' ? ['tile', 'wood'] : ['wood', 'metal'])); pm.appendChild(row); });
    else pm.innerHTML = '<div class="note">Модель со своими материалами. Размеры можно менять — она растянется.</div>';
    el.querySelectorAll('[data-k]').forEach(inp => {
      inp.addEventListener('input', () => { const k = inp.dataset.k; it[k] = +inp.value || 0; if (['w', 'd', 'h'].includes(k)) it[k] = Math.max(1, it[k]); if (P.view.noOut) pushInside(it, r); buildItem(it); drawMapSoon(); renderFurnList(); });
      inp.addEventListener('change', () => { commit(); renderProps(); }); });
    el.querySelector('#pName').addEventListener('input', e => { it.name = e.target.value; renderFurnList(); scheduleCommit(); });
    el.querySelector('#pRot').onclick = () => rotateSel(90);
    el.querySelector('#pOpen')?.addEventListener('click', () => { toggleOpen(it.id); renderProps(); });
    el.querySelector('#pEmb').onclick = () => EMB.id === it.id ? embedStop() : embedStart(it.id);
    el.querySelector('#pEmbH').onchange = e => { P.view.embedCeil = e.target.checked; commit(); };
    el.querySelector('#pCopy').onclick = () => { const n = Object.assign(JSON.parse(JSON.stringify(it)), { id: uid(), x: it.x + 20, z: it.z + 20 }); r.items.push(n); buildItem(n, RV.get(r.id)); select('item', n.id); commit(); };
    el.querySelector('#pDel').onclick = deleteSel;
  } else {
    const l = findLamp(sel.id); if (!l) { el.classList.add('hidden'); return; } const r = roomOfItem(l.id);
    el.innerHTML = `<h4><input type="text" id="pName" value="${esc(l.name)}"><button class="ghost" id="pClose">✕</button></h4>
    <div class="seg"><button id="pOn" class="${l.on ? 'on' : ''}">${l.on ? '● Включён' : '○ Выключен'}</button></div>
    <div class="row"><label>Яркость</label><span class="muted" id="lmV">${l.lm} лм</span></div><input type="range" data-k="lm" min="50" max="6000" step="50" value="${l.lm}">
    <div class="row"><label>Цвет света <span class="chip" id="kChip" style="background:#${kelvin(l.k).getHexString(THREE.SRGBColorSpace)}"></span></label><span class="muted" id="kV">${l.k} K ${kName(l.k)}</span></div><input type="range" data-k="k" min="2200" max="6500" step="100" value="${l.k}">
    ${l.under ? `<div class="okc">Под «${esc((r.items.find(i => i.id === l.under) || {}).name || 'мебелью')}»: держится сама — отведите в сторону, чтобы снять</div>` : l.type !== 'bulb' ? '<div class="note">Подведите под навесной шкаф или полку — лампа прилипнет к низу и подстроится по длине</div>' : ''}
    <div class="ogrid"><label>высота от пола, см<input type="number" data-k="y" value="${l.y}"></label>${l.type !== 'bulb' ? `<label>крепление<select data-k="mount"><option value="hang" ${l.mount !== 'surface' ? 'selected' : ''}>на подвесах</option><option value="surface" ${l.mount === 'surface' ? 'selected' : ''}>накладное</option></select></label>` : ''}
    ${l.type === 'line' ? `<label>длина, см<input type="number" data-k="len" value="${l.len}"></label><label>поворот, °<input type="number" data-k="rot" value="${l.rot}"></label>
      <label>светит<select data-k="dir"><option value="down" ${l.dir !== 'up' ? 'selected' : ''}>вниз</option><option value="up" ${l.dir === 'up' ? 'selected' : ''}>вверх (на потолок)</option></select></label>` : ''}</div>
    <div class="note">Лампа 60 Вт ≈ 700 лм, светодиодная лента 1 м ≈ 400–1000 лм. 2700 K — тёплый, 4000 K — нейтральный, 6500 K — холодный.</div>
    <div class="btns"><button id="pCopy">Копия</button><button id="pDel" class="danger">Удалить</button></div>`;
    el.querySelector('#pOn').onclick = () => { l.on = !l.on; buildLamp(l); renderProps(); renderLightList(); commit(); };
    el.querySelectorAll('[data-k]').forEach(inp => { inp.addEventListener('input', () => { const k = inp.dataset.k; l[k] = k === 'dir' || k === 'mount' ? inp.value : (+inp.value || 0); if (k === 'y') l.y = clamp(l.y, 1, r.height - 1);
      buildLamp(l); if (k === 'lm') el.querySelector('#lmV').textContent = l.lm + ' лм'; if (k === 'k') { el.querySelector('#kV').textContent = l.k + ' K ' + kName(l.k); el.querySelector('#kChip').style.background = '#' + kelvin(l.k).getHexString(THREE.SRGBColorSpace); } drawMapSoon(); });
      inp.addEventListener('change', () => { commit(); renderLightList(); }); });
    el.querySelector('#pName').addEventListener('input', e => { l.name = e.target.value; renderLightList(); scheduleCommit(); });
    el.querySelector('#pCopy').onclick = () => { const n = Object.assign(JSON.parse(JSON.stringify(l)), { id: uid(), x: l.x + 40 }); r.lights.push(n); buildLamp(n, RV.get(r.id)); select('lamp', n.id); commit(); };
    el.querySelector('#pDel').onclick = deleteSel;
  }
  el.querySelector('#pClose').onclick = () => select(null);
}
const kName = k => k < 3000 ? '(тёплый)' : k < 4500 ? '(нейтральный)' : '(холодный)';
function rotateSel(deg) {
  if (!sel) return; const r = roomOfItem(sel.id);
  if (sel.kind === 'item') { const it = findItem(sel.id); it.rot = ((it.rot + deg) % 360 + 360) % 360; if (it.rot > 180) it.rot -= 360; arrange(it, r); placeItem(itemObjs.get(it.id).g, it); reqShadow(); }
  else { const l = findLamp(sel.id); l.rot = ((l.rot || 0) + deg) % 360; buildLamp(l); }
  renderProps(); renderFurnList(); drawMap(); commit();
}
function deleteSel() {
  if (!sel) return; const r = roomOfItem(sel.id); if (!r) return;
  const map = sel.kind === 'item' ? itemObjs : lampObjs, o = map.get(sel.id); if (o) { o.g.parent && o.g.parent.remove(o.g); disposeTree(o.g); map.delete(sel.id); }
  if (sel.kind === 'item') r.items = r.items.filter(i => i.id !== sel.id); else r.lights = r.lights.filter(i => i.id !== sel.id);
  sel = null; selBox = null; reqShadow(); renderProps(); renderFurnList(); renderLightList(); drawMap(); commit(); toast('Удалено (Ctrl+Z — вернуть)');
}
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('on', t.id === 'tab-' + b.dataset.tab));
}));
document.querySelectorAll('.views button').forEach(b => b.addEventListener('click', () => {
  const v = b.dataset.view; if (v === 'plan') { P.plan ? enterPlan() : $('#planFile').click(); return; }
  if (v === 'overview') goOverview(); else if (v === 'top') goTop(); else { lastFpView = v; if (v === 'inside') goInside(); else goFrom(v); }
}));
$('#undoBtn').onclick = undo; $('#redoBtn').onclick = redo;
$('#fileBtn').addEventListener('click', e => { e.stopPropagation(); $('#fileMenu').classList.toggle('hidden'); });
addEventListener('click', () => $('#fileMenu').classList.add('hidden'));
$('#expBtn').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([snap()], { type: 'application/json' })); a.download = 'квартира_' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); };
$('#impBtn').onclick = () => $('#impFile').click();
$('#impFile').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { const d = migrate(JSON.parse(await f.text())); if (!d) throw 0; P = d; rebuildAll(); commit(); toast('Проект открыт: ' + f.name); } catch (er) { toast('Это не файл проекта'); } e.target.value = ''; });
/* Экспорт «только смотреть»: .usdz открывается на iPhone встроенным просмотром (крутить, приближать, AR — без правки), .glb — Android/ПК.
   В файл — то, что выбрано вверху (вся квартира или комната): стены целиком, без потолка, мебель и материалы; центр — в нуле координат */
async function exportModel(kind) {
  toast('Готовлю файл… (несколько секунд)'); await new Promise(r => setTimeout(r, 50));
  const saved = { pos: world.position.clone(), states: [] }, hidden = [];
  try {
    RV.forEach(v => { if (!v.g.visible) return; hidden.push([v.ceil, v.ceil.visible]); v.ceil.visible = false;
      v.walls.forEach(wv => { hidden.push([wv.stub, wv.stub.visible]); wv.stub.visible = false; saved.states.push(wv); [wv.g, wv.corner].forEach(g => g && g.traverse(c => { if (c.isMesh && c.userData.mat) c.material = c.userData.mat; })); wv.state = ''; }); });
    if (selBox) { hidden.push([selBox, selBox.visible]); selBox.visible = false; }
    lampObjs.forEach(o => o.lights.forEach(l => { hidden.push([l, l.visible]); l.visible = false; }));
    const b = sceneBox(); world.position.set(-M(b.cx), 0, -M(b.cz)); world.updateMatrixWorld(true);
    const name = (P.whole ? 'квартира' : room().name).replace(/[\\/:*?"<>|]+/g, '_');
    let blob;
    if (kind === 'usdz') { const ab = await new USDZExporter().parseAsync(world, { quickLookCompatible: true, maxTextureSize: 1024, onlyVisible: true }); blob = new Blob([ab], { type: 'model/vnd.usdz+zip' }); }
    else {   // служебные пометки объектов (в т.ч. ссылки на материалы с картинками) экспортёр пишет в файл — на время убрать
      const ud = []; world.traverse(o => { ud.push([o, o.userData]); o.userData = {}; });
      try { const ab = await new GLTFExporter().parseAsync(world, { binary: true, onlyVisible: true, maxTextureSize: 1024 }); blob = new Blob([ab], { type: 'model/gltf-binary' }); }
      finally { ud.forEach(([o, u]) => o.userData = u); } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.' + kind; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast(`Готово: ${name}.${kind} (${(blob.size / 1048576).toFixed(1)} МБ) — в «Загрузках». ${kind === 'usdz' ? 'Перешлите на iPhone и нажмите на файл' : ''}`);
  } catch (e) { console.error(e); toast('Не получилось сохранить модель: ' + (e && e.message || e)); }
  finally { world.position.copy(saved.pos); world.updateMatrixWorld(true); hidden.forEach(([o, v]) => o.visible = v); wallStateDirty = true; applyMode(); reqShadow(); }
}
$('#usdzBtn').onclick = () => exportModel('usdz');
$('#webBtn') && ($('#webBtn').onclick = async () => {
  toast('Публикую страницу для телефона… (до минуты)');
  try { const r = await fetch('/api/publish', { method: 'POST' }), j = await r.json(); if (!j.ok) throw new Error(j.error || 'ошибка');
    try { await navigator.clipboard.writeText(j.url); } catch (e) { }
    ask('Готово! Ссылка для телефона (скопирована). Страница обновляется на GitHub 1–2 минуты:', j.url, () => {}); }
  catch (e) { toast('Не удалось опубликовать: ' + e.message); }
});
$('#glbBtn').onclick = () => exportModel('glb');
$('#shotBtn').onclick = () => { renderer.render(scene, camera); const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = (P.whole ? 'квартира' : room().name) + '.png'; a.click(); };

/* ============================== ПЛАНИРОВКА (2D) ============================== */
const planCv = $('#planCv'), pctx = planCv.getContext('2d');
let planImg = null, planPix = null;
const PE = { k: 0.6, cx: 300, cz: 300, tool: 'select', temp: [], scaleA: null, drag: null, gap: 45, mouse: null, sel: null, prevMode: 'overview', dims: true, selWall: null, rul: [], ruls: [] };
const PLAN_TOOLS = [['select', '✋ Выбор', 'Щелчок по стене — ввести её точную длину. Тяните: угол — поправить, стену — сдвинуть целиком, комнату — передвинуть, дверь/окно — вдоль стены. Двойной щелчок по стене — новый угол, по углу — убрать. Del — удалить выбранное. Пустое место — двигать план, колесо — масштаб.'],
  ['scale', '📐 Масштаб', 'Два щелчка по концам ИЗВЕСТНОГО размера на картинке (например, стены 3.65 м) — и введите его длину.'],
  ['wand', '🪄 Палочка', 'Щелчок внутри комнаты на картинке — комната найдётся сама по стенам. Если «протекает» в соседнюю — увеличьте «проёмы до …».'],
  ['draw', '✏ Обвести', 'Щелчками по углам комнаты (углы 90° подправляются сами, Shift — свободно). Замкнуть — щелчок по первой точке или Enter. Backspace — убрать точку.'],
  ['node', '⊕ Узел', 'Щелчок по любой стене — добавить узловую точку (угол), потом её можно тянуть в «Выборе». Alt+щелчок по узлу — убрать.'],
  ['ruler', '📏 Рулетка', 'Щелчки по точкам — длины отрезков и общая длина; щелчок по первой точке — замкнуть контур (периметр и площадь). Липнет к углам комнат, Shift — строго по горизонтали/вертикали. Enter — закончить замер, Esc — стереть.'],
  ['door', '🚪 Дверь', 'Щелчок по стене комнаты — поставить дверь (размеры — во вкладке «Двери, окна»).'], ['window', '🪟 Окно', 'Щелчок по стене — поставить окно.'], ['arch', '▯ Проём', 'Щелчок по стене — проём без двери.']];
function enterPlan() {
  if (mode !== 'plan') PE.prevMode = mode; mode = 'plan'; orbit.enabled = false; select(null);
  planCv.classList.remove('hidden'); $('#planBar').classList.remove('hidden'); $('#mapBox').classList.add('hidden');
  ensurePlanImg(); renderPlanBar(); resizePlan(); planFit(); drawPlan(); applyMode();
}
function leavePlan() { if (planCv.classList.contains('hidden')) return; closeWallLen(); planCv.classList.add('hidden'); $('#planBar').classList.add('hidden'); $('#mapBox').classList.remove('hidden'); PE.temp = []; PE.scaleA = null; req(); }
function ensurePlanImg() {
  if (P.plan && (!planImg || planImg.dataset.src !== P.plan.src)) { planImg = new Image(); planImg.dataset.src = P.plan.src; planImg.onload = () => { planPix = null; if (mode === 'plan') { planFit(); drawPlan(); } }; planImg.src = P.plan.src; }
}
function renderPlanBar() {
  const b = $('#planBar'), pl = P.plan;
  b.innerHTML = PLAN_TOOLS.map(([k, n]) => `<button data-pt="${k}" class="${PE.tool === k ? 'on' : ''}">${n}</button>`).join('') +
    `<span class="sep"></span><label>картинка<input type="range" id="pOp" min="0" max="1" step="0.05" value="${pl ? pl.op : 0.85}"></label>
    <label title="Палочка: щели в стенах (двери) уже этого — перекрывать">проёмы до <input type="range" id="pGap" min="20" max="140" step="5" value="${PE.gap}"><span id="pGapV">${PE.gap}</span> см</label>
    <span class="sep"></span><button id="pSnap" class="${P.view.planSnap ? 'on' : ''}" title="SNAP: углы и стены липнут к углам и линиям других комнат — и к их наружной стороне, через толщину стены (клавиша S). Shift — временно без SNAP">🧲 SNAP</button><button id="pMerge" class="${P.view.mergeWalls ? 'on' : ''}" title="Стены соседних комнат друг напротив друга (до 60 см) — одной перегородкой на всю ширину промежутка, а не двумя слоями">⧉ Общие стены</button><button id="pDims" class="${PE.dims ? 'on' : ''}" title="Подписать длины всех стен">↔ Размеры</button><button id="pLoad" class="ghost">Картинка…</button><button id="pDelRoom" class="ghost danger" ${PE.sel ? '' : 'disabled'}>Удалить комнату</button><button id="p3d" class="on">Готово → 3D</button>
    <div class="phint">${P.view.planSnap ? '<b style="color:#3fd0ff">🧲 SNAP</b> · ' : ''}${PLAN_TOOLS.find(t => t[0] === PE.tool)[2]}${pl && !pl.cal ? ' <b style="color:var(--accent)">Масштаб ещё не задан — сначала 📏.</b>' : ''}</div>`;
  b.querySelectorAll('[data-pt]').forEach(x => x.onclick = () => setPlanTool(x.dataset.pt));
  b.querySelector('#pOp').oninput = e => { if (P.plan) { P.plan.op = +e.target.value; drawPlan(); scheduleCommit(); } };
  b.querySelector('#pGap').oninput = e => { PE.gap = +e.target.value; b.querySelector('#pGapV').textContent = PE.gap; };
  b.querySelector('#pLoad').onclick = () => $('#planFile').click();
  b.querySelector('#pDims').onclick = () => { PE.dims = !PE.dims; renderPlanBar(); drawPlan(); };
  b.querySelector('#pSnap').onclick = () => toggleSnap();
  b.querySelector('#pMerge').onclick = () => { P.view.mergeWalls = !P.view.mergeWalls; buildAll(); renderPlanBar(); renderViewTab(); drawPlan(); commit(); toast(P.view.mergeWalls ? 'Общие стены — одной перегородкой' : 'У каждой комнаты своя стена'); };
  b.querySelector('#pDelRoom').onclick = () => { if (!PE.sel) return; const i = P.rooms.findIndex(r => r.id === PE.sel); if (i < 0 || P.rooms.length < 2) { toast('Нельзя удалить единственную комнату'); return; } P.rooms.splice(i, 1); PE.sel = null; P.active = 0; buildAll(); renderAll(); renderPlanBar(); drawPlan(); commit(); toast('Комната удалена (Ctrl+Z — вернуть)'); };
  b.querySelector('#p3d').onclick = () => { const m = PE.prevMode; leavePlan(); if (m === 'fp') goInside(); else if (m === 'top') goTop(); else goOverview(); };
}
function setPlanTool(t) { PE.tool = t; PE.snapHit = null; PE.temp = []; PE.scaleA = null; closeWallLen(); renderPlanBar(); drawPlan(); }
function resizePlan() { const r = planCv.getBoundingClientRect(), d = devicePixelRatio || 1; planCv.width = Math.max(1, r.width * d); planCv.height = Math.max(1, r.height * d); pctx.setTransform(d, 0, 0, d, 0, 0); }
const pW = () => planCv.clientWidth, pH = () => planCv.clientHeight;
const toS = (x, z) => [(x - PE.cx) * PE.k + pW() / 2, (z - PE.cz) * PE.k + pH() / 2];
const toW = (sx, sy) => ({ x: (sx - pW() / 2) / PE.k + PE.cx, z: (sy - pH() / 2) / PE.k + PE.cz });
function planFit() {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const ext = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
  P.rooms.forEach(r => worldPts(r).forEach(p => ext(p.x, p.z)));
  if (P.plan && planImg && planImg.naturalWidth) { ext(P.plan.ox, P.plan.oz); ext(P.plan.ox + planImg.naturalWidth / P.plan.scale, P.plan.oz + planImg.naturalHeight / P.plan.scale); }
  if (x0 > x1) { x0 = 0; x1 = 600; z0 = 0; z1 = 600; }
  PE.cx = (x0 + x1) / 2; PE.cz = (z0 + z1) / 2; PE.k = Math.min((pW() - 80) / (x1 - x0 || 1), (pH() - 150) / (z1 - z0 || 1)); PE.cz -= 30 / PE.k;
}
function drawPlan() {
  if (mode !== 'plan') return; const c = pctx, W = pW(), H = pH(); c.clearRect(0, 0, W, H); c.fillStyle = '#1a1e25'; c.fillRect(0, 0, W, H);
  const step = PE.k * 100 > 30 ? 100 : 500; c.strokeStyle = '#ffffff0d'; c.lineWidth = 1; const a = toW(0, 0), b = toW(W, H);
  for (let x = Math.floor(a.x / step) * step; x < b.x; x += step) { const [sx] = toS(x, 0); c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx, H); c.stroke(); }
  for (let z = Math.floor(a.z / step) * step; z < b.z; z += step) { const [, sy] = toS(0, z); c.beginPath(); c.moveTo(0, sy); c.lineTo(W, sy); c.stroke(); }
  if (P.plan && planImg && planImg.complete && planImg.naturalWidth) { const [sx, sy] = toS(P.plan.ox, P.plan.oz); c.globalAlpha = P.plan.op; c.drawImage(planImg, sx, sy, planImg.naturalWidth / P.plan.scale * PE.k, planImg.naturalHeight / P.plan.scale * PE.k); c.globalAlpha = 1; }
  if (P.view.mergeWalls) { const SP = sharedSpans(); c.fillStyle = 'rgba(200,210,225,.55)';   // общие перегородки — серой полосой
    SP.forEach((list, key) => { const [rid, wi] = key.split('|'), r = P.rooms.find(x => x.id === rid); if (!r) return; const w = geom(r).walls[+wi];
      list.forEach(q => { const P4 = [[q.u0, 0], [q.u1, 0], [q.u1, q.g / 2], [q.u0, q.g / 2]].map(([u, t]) => toS(r.pos.x + w.A.x + w.d.x * u + w.nout.x * t, r.pos.z + w.A.z + w.d.z * u + w.nout.z * t));
        c.beginPath(); P4.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill(); }); }); }
  P.rooms.forEach(r => {
    const pts = worldPts(r), G = geom(r), isSel = PE.sel === r.id;
    c.beginPath(); pts.forEach((p, i) => { const [x, y] = toS(p.x, p.z); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath();
    c.fillStyle = isSel ? 'rgba(231,168,75,.28)' : 'rgba(92,201,138,.18)'; c.fill(); c.lineWidth = isSel ? 3 : 2; c.strokeStyle = isSel ? '#e7a84b' : '#5cc98a'; c.stroke();
    r.openings.forEach(o => { const w = G.walls[o.wall]; if (!w) return; const p0 = { x: r.pos.x + w.A.x + w.d.x * o.off, z: r.pos.z + w.A.z + w.d.z * o.off }, p1 = { x: p0.x + w.d.x * o.w, z: p0.z + w.d.z * o.w };
      const [x0, y0] = toS(p0.x, p0.z), [x1, y1] = toS(p1.x, p1.z), on = PE.selOp === o.id; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineWidth = on ? 10 : 6; c.strokeStyle = on ? '#e7a84b' : o.type === 'window' ? '#7fb6e0' : o.type === 'door' ? '#ef6a5b' : '#c3cad6'; c.stroke();
      if (on) { const [lx, ly] = toS(r.pos.x + w.A.x + w.d.x * (o.off + o.w / 2) + w.nin.x * 22, r.pos.z + w.A.z + w.d.z * (o.off + o.w / 2) + w.nin.z * 22); const t = `${Math.round(o.off)} ← ${o.w} → ${Math.round(w.L - o.off - o.w)} см`;
        c.font = '600 12px Segoe UI'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = '#000c'; c.strokeText(t, lx, ly); c.fillStyle = '#e7a84b'; c.fillText(t, lx, ly); } });
    const [tx, ty] = toS(r.pos.x + G.c.x, r.pos.z + G.c.z); c.font = '600 13px Segoe UI'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.strokeStyle = '#000a'; c.lineWidth = 3;
    const t1 = r.name, t2 = (G.area / 10000).toFixed(1) + ' м²'; c.strokeText(t1, tx, ty - 8); c.fillText(t1, tx, ty - 8); c.font = '12px Segoe UI'; c.strokeText(t2, tx, ty + 9); c.fillText(t2, tx, ty + 9);
    if (PE.selWall && PE.selWall.rid === r.id) { const w = G.walls[PE.selWall.i]; if (w) { const [ax, ay] = toS(r.pos.x + w.A.x, r.pos.z + w.A.z), [bx, by] = toS(r.pos.x + w.B.x, r.pos.z + w.B.z); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.lineWidth = 6; c.strokeStyle = '#ffcc33'; c.stroke(); } }
    if (isSel || PE.dims) { G.walls.forEach(w => { if (w.L * PE.k < 26) return; const off = isSel ? 16 : 11, [mx, my] = toS(r.pos.x + w.mid.x + w.nin.x * off, r.pos.z + w.mid.z + w.nin.z * off), s = (isSel ? (w.i + 1) + ': ' : '') + (w.L / 100).toFixed(2);
        c.save(); c.translate(mx, my); let an = Math.atan2(w.d.z, w.d.x); if (an > Math.PI / 2) an -= Math.PI; if (an < -Math.PI / 2) an += Math.PI; c.rotate(an);
        c.font = (isSel ? '600 11px' : '10px') + ' Segoe UI'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = '#000b'; c.lineWidth = 3; c.strokeText(s, 0, 0); c.fillStyle = isSel ? '#e7a84b' : '#dfe6ee'; c.fillText(s, 0, 0); c.restore(); }); }
    if (isSel || PE.tool === 'node') pts.forEach(p => { const [x, y] = toS(p.x, p.z); c.fillStyle = isSel ? '#e7a84b' : '#5cc98a'; c.fillRect(x - 4, y - 4, 8, 8); });
  });
  if (PE.temp.length) { c.beginPath(); PE.temp.forEach((p, i) => { const [x, y] = toS(p.x, p.z); i ? c.lineTo(x, y) : c.moveTo(x, y); }); if (PE.mouse) { const q = snapDraw(PE.mouse); const [x, y] = toS(q.x, q.z); c.lineTo(x, y); } c.lineWidth = 2; c.strokeStyle = '#e7a84b'; c.setLineDash([6, 4]); c.stroke(); c.setLineDash([]); PE.temp.forEach(p => { const [x, y] = toS(p.x, p.z); c.fillStyle = '#e7a84b'; c.fillRect(x - 4, y - 4, 8, 8); }); }
  if (PE.scaleA) { const [x0, y0] = toS(PE.scaleA.x, PE.scaleA.z); c.fillStyle = '#e7a84b'; c.beginPath(); c.arc(x0, y0, 5, 0, 7); c.fill(); if (PE.mouse) { const [x1, y1] = toS(PE.mouse.x, PE.mouse.z); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = '#e7a84b'; c.lineWidth = 2; c.stroke(); } }
  PE.ruls.concat(PE.rul.length ? [Object.assign(PE.rul.concat(PE.mouse && PE.tool === 'ruler' ? [rulPlanSnap(PE.mouse)] : []), { live: 1 })] : []).forEach(m => drawPlanRuler(c, m));
  drawSnapHit(c);
  const sb = 100 * PE.k; c.fillStyle = '#c3cad6'; c.fillRect(16, H - 22, sb, 3); c.font = '11px Segoe UI'; c.textAlign = 'left'; c.fillText('1 м', 16, H - 30);
}
function drawPlanRuler(c, m) {
  if (!m.length) return; const pts = m.concat(m.closed ? [m[0]] : []);
  c.beginPath(); pts.forEach((p, i) => { const [x, y] = toS(p.x, p.z); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.lineWidth = 2; c.strokeStyle = '#ffcc33'; c.setLineDash(m.live ? [6, 4] : []); c.stroke(); c.setLineDash([]);
  if (m.closed) { c.fillStyle = 'rgba(255,204,51,.12)'; c.fill(); }
  m.forEach(p => { const [x, y] = toS(p.x, p.z); c.fillStyle = '#ffcc33'; c.beginPath(); c.arc(x, y, 3.5, 0, 7); c.fill(); });
  c.font = '600 12px Segoe UI'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const lab = (t, x, y, hot) => { const w = c.measureText(t).width + 10; c.fillStyle = hot ? '#ffcc33' : 'rgba(20,23,28,.9)'; c.fillRect(x - w / 2, y - 9, w, 18); c.fillStyle = hot ? '#1a1205' : '#ffcc33'; c.fillText(t, x, y); };
  let tot = 0; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.z - a.z); tot += d; const [x, y] = toS((a.x + b.x) / 2, (a.z + b.z) / 2); if (d * PE.k > 30) lab(fmtLen(d / 100), x, y - 12); }
  if (pts.length > 2) { let ar = 0; if (m.closed) { for (let i = 0; i < m.length; i++) { const p = m[i], q = m[(i + 1) % m.length]; ar += p.x * q.z - q.x * p.z; } }
    const L = pts[pts.length - 1], [x, y] = m.closed ? toS(m.reduce((s, p) => s + p.x, 0) / m.length, m.reduce((s, p) => s + p.z, 0) / m.length) : toS(L.x, L.z);
    lab((m.closed ? 'периметр ' : 'всего ') + fmtLen(tot / 100) + (m.closed ? ' · ' + (Math.abs(ar) / 2e4).toFixed(2).replace('.', ',') + ' м²' : ''), x + (m.closed ? 0 : 0), y + (m.closed ? 0 : 20), true); }
}
/* ===== SNAP на планировке ===== Цели — углы и стены других комнат: внутренние (их контур) и наружные (контур + толщина стены,
   чтобы соседняя комната вставала вплотную через одну общую стену). Углы — 12 px, линии — 9 px; Shift — без SNAP. */
const SNAP_NODE = 12, SNAP_LINE = 9;
function snapTargets(exRoom) {
  const nodes = [], segs = [];
  P.rooms.forEach(r => { if (r === exRoom) return; const G = geom(r);
    const inner = G.pts.map(p => ({ x: p.x + r.pos.x, z: p.z + r.pos.z })), outer = offsetPoly(G, r.thick).map(p => ({ x: p.x + r.pos.x, z: p.z + r.pos.z }));
    [[inner, 'in'], [outer, 'out']].forEach(([pts, k]) => pts.forEach((q, i) => { nodes.push({ ...q, k }); segs.push({ a: q, b: pts[(i + 1) % pts.length], k }); })); });
  return { nodes, segs };
}
function planSnap(p, exRoom, shift) {   // точка → ближайший узел или линия (в пределах порога на экране)
  if (!P.view.planSnap || shift) return null; const T = snapTargets(exRoom), [mx, my] = toS(p.x, p.z);
  let best = null, bd = SNAP_NODE;
  T.nodes.forEach(q => { const [x, y] = toS(q.x, q.z), d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = { x: q.x, z: q.z, kind: 'node' }; } });
  if (best) return best; bd = SNAP_LINE;
  T.segs.forEach(s => { const dx = s.b.x - s.a.x, dz = s.b.z - s.a.z, L2 = dx * dx + dz * dz || 1, t = clamp(((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / L2, 0, 1), q = { x: s.a.x + dx * t, z: s.a.z + dz * t };
    const [x, y] = toS(q.x, q.z), d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = { x: q.x, z: q.z, kind: 'line', a: s.a, b: s.b }; } });
  return best;
}
function drawSnapHit(c) {
  const h = PE.snapHit; if (!h || mode !== 'plan') return; c.save(); c.strokeStyle = '#3fd0ff'; c.fillStyle = '#3fd0ff'; c.lineWidth = 2;
  if (h.a && h.b) { const [ax, ay] = toS(h.a.x, h.a.z), [bx, by] = toS(h.b.x, h.b.z); c.setLineDash([5, 4]); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); c.setLineDash([]); }
  if (h.x != null) { const [x, y] = toS(h.x, h.z); c.beginPath(); if (h.kind === 'node') c.arc(x, y, 7, 0, 7); else { c.moveTo(x - 6, y); c.lineTo(x, y - 6); c.lineTo(x + 6, y); c.lineTo(x, y + 6); c.closePath(); } c.stroke(); }
  c.restore();
}
function rulPlanSnap(p) {   // к углам комнат (10 px), Shift — по горизонтали/вертикали от прошлой точки
  let best = null, bd = 10; P.rooms.forEach(r => worldPts(r).forEach(q => { const [x, y] = toS(q.x, q.z), [mx, my] = toS(p.x, p.z), d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = q; } }));
  if (!best) { const h = planSnap(p, null, p.shift); if (h) best = h; } PE.snapHit = best && best.kind ? best : null;
  let q = best ? { x: best.x, z: best.z } : { x: p.x, z: p.z }; const a = PE.rul[PE.rul.length - 1];
  if (a && p.shift) q = Math.abs(q.x - a.x) > Math.abs(q.z - a.z) ? { x: q.x, z: a.z } : { x: a.x, z: q.z };
  return q;
}
/* точная длина стены: конец стены едет вдоль неё; следующие стены, идущие поперёк, едут вместе с ним — прямые углы
   сохраняются, изменение «забирает» ближайшая стена, параллельная этой (у прямоугольной комнаты — противоположная) */
function setWallLength(r, i, L) {
  const pts = worldPts(r), n = pts.length, a = pts[i], b = pts[(i + 1) % n], cur = Math.hypot(b.x - a.x, b.z - a.z) || 1, d = { x: (b.x - a.x) / cur, z: (b.z - a.z) / cur }, delta = L - cur;
  if (Math.abs(delta) < 0.05) return false;
  const move = [(i + 1) % n];
  for (let k = (i + 1) % n, steps = 0; steps < n - 2; steps++) { const q = pts[k], q2 = pts[(k + 1) % n], l = Math.hypot(q2.x - q.x, q2.z - q.z) || 1, dot = ((q2.x - q.x) * d.x + (q2.z - q.z) * d.z) / l;
    if (Math.abs(dot) > 0.7) break; const nk = (k + 1) % n; if (nk === i) break; move.push(nk); k = nk; }
  move.forEach(k => { pts[k] = { x: pts[k].x + d.x * delta, z: pts[k].z + d.z * delta }; });
  setRoomPoly(r, pts); return true;
}
let wlenT = null;
function openWallLen(r, i) {
  closeWallLen(); PE.selWall = { rid: r.id, i }; drawPlan(); const w = geom(r).walls[i]; if (!w) return;
  const [mx, my] = toS(r.pos.x + w.mid.x + w.nin.x * 30, r.pos.z + w.mid.z + w.nin.z * 30), box = document.createElement('div'); box.className = 'wlen'; box.id = 'wlen';
  box.innerHTML = `<span>стена ${i + 1}:</span><input type="text" value="${(w.L / 100).toFixed(2)}"><span>м</span><button class="on">OK</button>`;
  $('#stage').appendChild(box); box.style.left = clamp(mx - 90, 4, pW() - 230) + 'px'; box.style.top = clamp(my - 18, 4, pH() - 44) + 'px';
  const inp = box.querySelector('input'); setTimeout(() => { inp.focus(); inp.select(); }, 0);
  const ok = () => { let v = parseFloat(inp.value.replace(',', '.')); if (!(v > 0)) { toast('Введите длину, например 3.65'); return; } if (v > 20) v /= 100;
    if (setWallLength(r, i, v * 100)) { buildAll(); renderAll(); commit(); toast('Стена ' + (i + 1) + ': ' + v.toFixed(2) + ' м — соседние стены подстроились'); } closeWallLen(); drawPlan(); };
  box.querySelector('button').onclick = ok; inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') ok(); if (e.key === 'Escape') { closeWallLen(); drawPlan(); } };
}
function closeWallLen() { clearTimeout(wlenT); const b = $('#wlen'); if (b) b.remove(); PE.selWall = null; }
function snapDraw(p) {
  const h = planSnap(p, null, PE.mouse && PE.mouse.shift); PE.snapHit = h;
  if (h && !(PE.temp.length > 2 && (() => { const f = PE.temp[0], [fx, fy] = toS(f.x, f.z), [mx, my] = toS(p.x, p.z); return Math.hypot(fx - mx, fy - my) < 12; })())) return { x: h.x, z: h.z };
  if (!PE.temp.length || (PE.mouse && PE.mouse.shift)) return p; const a = PE.temp[PE.temp.length - 1], dx = p.x - a.x, dz = p.z - a.z;
  const f = PE.temp[0], [fx, fy] = toS(f.x, f.z), [mx, my] = toS(p.x, p.z); if (PE.temp.length > 2 && Math.hypot(fx - mx, fy - my) < 12) return { x: f.x, z: f.z, close: 1 };
  return Math.abs(dx) > Math.abs(dz) * 4 ? { x: p.x, z: a.z } : Math.abs(dz) > Math.abs(dx) * 4 ? { x: a.x, z: p.z } : p;
}
function roomAtPlan(x, z) { for (let i = P.rooms.length - 1; i >= 0; i--) { const r = P.rooms[i]; if (inPoly(geom(r).pts, x - r.pos.x, z - r.pos.z)) return r; } return null; }
function nearestWall(x, z, maxD = 40) {
  let best = null; P.rooms.forEach(r => { geom(r).walls.forEach(w => { const lx = x - r.pos.x - w.A.x, lz = z - r.pos.z - w.A.z, u = lx * w.d.x + lz * w.d.z, n = Math.abs(lx * w.nin.x + lz * w.nin.z);
    if (u < 0 || u > w.L) return; if (n < maxD && (!best || n < best.n)) best = { r, w, u, n }; }); }); return best;
}
function addOpeningAt(t, x, z, maxD, wdt) {
  const nw = nearestWall(x, z, maxD); if (!nw) return null; const o = newOpening(t, nw.w.i, 0); if (wdt) o.w = wdt;
  o.off = clamp(Math.round(nw.u - o.w / 2), 0, Math.max(0, Math.round(nw.w.L - o.w))); nw.r.openings.push(o); return { o, r: nw.r };
}
planCv.addEventListener('wheel', e => { e.preventDefault(); const a = toW(e.offsetX, e.offsetY); PE.k = clamp(PE.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 0.05, 20); const b = toW(e.offsetX, e.offsetY); PE.cx += a.x - b.x; PE.cz += a.z - b.z; drawPlan(); }, { passive: false });
planCv.addEventListener('contextmenu', e => e.preventDefault());
planCv.addEventListener('pointerdown', e => {
  planCv.setPointerCapture(e.pointerId); const p = toW(e.offsetX, e.offsetY); PE.down = { x: e.offsetX, y: e.offsetY };
  if (e.button !== 0 || e.altKey) { PE.drag = { kind: 'pan', sx: e.offsetX, sy: e.offsetY, cx: PE.cx, cz: PE.cz }; return; }
  const t = PE.tool;
  if (t === 'scale') { if (!P.plan) { toast('Сначала загрузите картинку'); return; } if (!PE.scaleA) { PE.scaleA = p; drawPlan(); return; }
    const a = PE.scaleA; PE.scaleA = null; const pxLen = Math.hypot(p.x - a.x, p.z - a.z) * P.plan.scale; drawPlan();
    ask('Сколько это в метрах?', '3.65', v => { const m = parseFloat(String(v).replace(',', '.')); if (!(m > 0.2)) { toast('Нужна длина в метрах, например 3.65'); return; }
      P.plan.scale = pxLen / (m * 100); P.plan.cal = true; planPix = null; planFit(); drawPlan(); renderPlanBar(); commit(); setPlanTool('wand'); toast('Масштаб задан. Теперь 🪄 — щёлкайте внутри комнат'); }, e.clientX + 10, e.clientY + 10);
    return; }
  if (t === 'wand') { if (!P.plan) { toast('Сначала загрузите картинку планировки'); return; } if (!P.plan.cal) { toast('Сначала задайте масштаб (📏)'); setPlanTool('scale'); return; }
    const poly = wandAt(p.x, p.z); if (!poly) return; createRoomFromPoly(poly, e.clientX, e.clientY); return; }
  if (t === 'ruler') { const q = rulPlanSnap({ ...p, shift: e.shiftKey });
    if (PE.rul.length > 2) { const [fx, fy] = toS(PE.rul[0].x, PE.rul[0].z); if (Math.hypot(fx - e.offsetX, fy - e.offsetY) < 10) { const m = PE.rul.slice(); m.closed = true; PE.ruls.push(m); PE.rul = []; drawPlan(); return; } }
    PE.rul.push(q); drawPlan(); return; }
  if (t === 'node') {
    if (e.altKey) { for (const r of P.rooms) { const pts = worldPts(r), vi = pts.findIndex(q => { const [x, y] = toS(q.x, q.z); return Math.hypot(x - e.offsetX, y - e.offsetY) < 9; }); if (vi >= 0) { if (pts.length <= 3) { toast('Меньше трёх углов нельзя'); return; } removeCorner(r, vi); buildAll(); renderAll(); drawPlan(); commit(); return; } } return; }
    const nw = nearestWall(p.x, p.z, 12 / PE.k + 3); if (!nw) { toast('Щёлкните по стене комнаты'); return; }
    { const h = planSnap(p, nw.r, e.shiftKey); if (h) nw.u = (h.x - nw.r.pos.x - nw.w.A.x) * nw.w.d.x + (h.z - nw.r.pos.z - nw.w.A.z) * nw.w.d.z; }   /* SNAP: узел напротив угла соседней комнаты */
    insertCorner(nw.r, nw.w.i, clamp(Math.round(nw.u), 5, nw.w.L - 5)); PE.sel = nw.r.id; P.active = P.rooms.indexOf(nw.r); buildAll(); renderAll(); drawPlan(); commit(); return; }
  if (t === 'draw') { const q = snapDraw(p); if (q.close) { finishDraw(e.clientX, e.clientY); return; } PE.temp.push({ x: q.x, z: q.z }); drawPlan(); return; }
  if (t === 'door' || t === 'window' || t === 'arch') { const res = addOpeningAt(t, p.x, p.z, 40 / Math.max(0.3, PE.k) + 15); if (!res) { toast('Щёлкните точно по стене комнаты'); return; }
    PE.sel = res.r.id; P.active = P.rooms.indexOf(res.r); buildAll(); renderAll(); drawPlan(); commit(); toast((t === 'door' ? 'Дверь' : t === 'window' ? 'Окно' : 'Проём') + ' — в «' + res.r.name + '». Размеры — во вкладке «Двери, окна»'); return; }
  { const sr0 = PE.sel && P.rooms.find(r => r.id === PE.sel);   // углы выбранной комнаты — раньше дверей (в маленький угол иначе не попасть)
    if (sr0) { const pts = worldPts(sr0), vi = pts.findIndex(q => { const [x, y] = toS(q.x, q.z); return Math.hypot(x - e.offsetX, y - e.offsetY) < 9; }); if (vi >= 0) { PE.drag = { kind: 'vert', r: sr0, vi, pts }; return; } } }
  { const oh = opAtPlan(e.offsetX, e.offsetY);   // дверь/окно — взять и вести вдоль стены
    if (oh) { PE.selOp = oh.o.id; PE.sel = oh.r.id; P.active = P.rooms.indexOf(oh.r); const u = (p.x - oh.r.pos.x - oh.w.A.x) * oh.w.d.x + (p.z - oh.r.pos.z - oh.w.A.z) * oh.w.d.z;
      PE.drag = { kind: 'op', ...oh, grab: u - oh.o.off }; renderRoomTabs(); renderPlanBar(); drawPlan(); return; } }
  PE.selOp = null;
  const sr = PE.sel && P.rooms.find(r => r.id === PE.sel);
  if (sr) { const pts = worldPts(sr); const vi = pts.findIndex(q => { const [x, y] = toS(q.x, q.z); return Math.hypot(x - e.offsetX, y - e.offsetY) < 9; });
    if (vi >= 0) { PE.drag = { kind: 'vert', r: sr, vi, pts }; return; } }
  for (const er of (sr ? [sr] : []).concat(P.rooms.filter(x => x !== sr))) { const ei = edgeAtPlan(er, e.offsetX, e.offsetY);   // стена любой комнаты: тянуть — сдвинуть, щелчок — длина
    if (ei >= 0) { if (PE.sel !== er.id) { PE.sel = er.id; P.active = P.rooms.indexOf(er); renderRoomSel(); renderRoomTabs(); renderFlatTab(); renderPlanBar(); } PE.drag = { kind: 'edge', r: er, ei, pts: worldPts(er), p0: p }; closeWallLen(); drawPlan(); return; } }
  const r = roomAtPlan(p.x, p.z);
  if (r) { PE.sel = r.id; P.active = P.rooms.indexOf(r); renderRoomSel(); renderRoomTabs(); renderFlatTab(); renderPlanBar(); PE.drag = { kind: 'room', r, p0: p, pos0: { ...r.pos } }; drawPlan(); return; }
  PE.sel = null; renderPlanBar(); PE.drag = { kind: 'pan', sx: e.offsetX, sy: e.offsetY, cx: PE.cx, cz: PE.cz }; drawPlan();
});
planCv.addEventListener('pointermove', e => {
  const p = toW(e.offsetX, e.offsetY); PE.mouse = { ...p, shift: e.shiftKey }; const d = PE.drag;
  if (!d) {
    if (PE.tool === 'draw' && !PE.temp.length || PE.tool === 'node') PE.snapHit = planSnap(p, null, e.shiftKey);   /* куда прилипнет — видно ещё до щелчка */
    else if (PE.tool === 'ruler' && !PE.rul.length) rulPlanSnap({ ...p, shift: e.shiftKey });
    if (PE.temp.length || PE.scaleA || PE.rul.length || ['draw', 'ruler', 'node'].includes(PE.tool)) drawPlan(); return; }
  if (d.kind !== 'pan' && !d.moved && PE.down && Math.hypot(e.offsetX - PE.down.x, e.offsetY - PE.down.y) < 4) return;   /* дрожание руки при щелчке — не перетаскивание */
  if (d.kind === 'pan') { PE.cx = d.cx - (e.offsetX - d.sx) / PE.k; PE.cz = d.cz - (e.offsetY - d.sy) / PE.k; drawPlan(); return; }
  if (d.kind === 'room') { let dx = p.x - d.p0.x, dz = p.z - d.p0.z; PE.snapHit = null;
    if (P.view.planSnap && !e.shiftKey) {   // SNAP: угол к углу (внутреннему или наружному) соседей; иначе — по каждой оси отдельно
      if (!d.lp) { d.r.pos = { ...d.pos0 }; d.lp = worldPts(d.r); } const T = snapTargets(d.r).nodes, tol = SNAP_NODE / PE.k;
      let best = null, bd = tol; d.lp.forEach(v => T.forEach(q => { const e2 = Math.hypot(v.x + dx - q.x, v.z + dz - q.z); if (e2 < bd) { bd = e2; best = { v, q }; } }));
      if (best) { dx = best.q.x - best.v.x; dz = best.q.z - best.v.z; PE.snapHit = { x: best.q.x, z: best.q.z, kind: 'node' }; }
      else { let bx = SNAP_LINE / PE.k, bz = bx, sx = null, sz = null; d.lp.forEach(v => T.forEach(q => { const ex = Math.abs(v.x + dx - q.x), ez = Math.abs(v.z + dz - q.z); if (ex < bx) { bx = ex; sx = q.x - v.x; } if (ez < bz) { bz = ez; sz = q.z - v.z; } }));
        if (sx != null) dx = sx; if (sz != null) dz = sz; } }
    d.r.pos = { x: Math.round((d.pos0.x + dx) * 10) / 10, z: Math.round((d.pos0.z + dz) * 10) / 10 }; d.moved = 1; drawPlan(); return; }
  if (d.kind === 'op') { const u = (p.x - d.r.pos.x - d.w.A.x) * d.w.d.x + (p.z - d.r.pos.z - d.w.A.z) * d.w.d.z; d.o.off = Math.round(clamp(u - d.grab, 0, Math.max(0, d.w.L - d.o.w))); d.moved = 1; drawPlan(); return; }
  if (d.kind === 'edge') { const n = d.pts.length, a = d.pts[d.ei], b = d.pts[(d.ei + 1) % n], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
    let k = Math.round((p.x - d.p0.x) * nx + (p.z - d.p0.z) * nz); const pts = d.pts.map(q => ({ ...q })); PE.snapHit = null;
    if (P.view.planSnap && !e.shiftKey) { let bd = SNAP_LINE / PE.k, bq = null; snapTargets(d.r).nodes.forEach(q => { const c = (q.x - a.x) * nx + (q.z - a.z) * nz; if (Math.abs(c - k) < bd) { bd = Math.abs(c - k); k = Math.round(c * 10) / 10; bq = q; } });
      if (bq) PE.snapHit = { x: bq.x, z: bq.z, kind: 'node', a: { x: a.x + nx * k, z: a.z + nz * k }, b: { x: b.x + nx * k, z: b.z + nz * k } }; }
    pts[d.ei] = { x: a.x + nx * k, z: a.z + nz * k }; pts[(d.ei + 1) % n] = { x: b.x + nx * k, z: b.z + nz * k }; setRoomPoly(d.r, pts); d.moved = 1; drawPlan(); return; }
  if (d.kind === 'vert') { const pts = d.pts.map(q => ({ ...q })), n = pts.length, a = pts[(d.vi - 1 + n) % n], b = pts[(d.vi + 1) % n], sn = 8 / PE.k + 4;
    const h = planSnap(p, d.r, e.shiftKey); PE.snapHit = h; let q = h ? { x: h.x, z: h.z } : { x: p.x, z: p.z };
    if (!e.shiftKey && !h) { if (Math.abs(q.x - a.x) < sn) q.x = a.x; else if (Math.abs(q.x - b.x) < sn) q.x = b.x; if (Math.abs(q.z - a.z) < sn) q.z = a.z; else if (Math.abs(q.z - b.z) < sn) q.z = b.z; }
    pts[d.vi] = q; setRoomPoly(d.r, pts); d.moved = 1; drawPlan(); }
});
planCv.addEventListener('pointerup', () => { const d = PE.drag; PE.drag = null; PE.snapHit = null; if (d && d.moved) { buildAll(); renderAll(); drawPlan(); commit(); }
  else if (d && d.kind === 'edge') { clearTimeout(wlenT); wlenT = setTimeout(() => openWallLen(d.r, d.ei), 260); } });   /* щелчок по стене — поле точной длины (двойной щелчок — новый угол, поле не нужно) */
planCv.addEventListener('dblclick', e => {
  clearTimeout(wlenT); closeWallLen();
  if (PE.tool === 'draw' && PE.temp.length > 2) { finishDraw(e.clientX, e.clientY); return; }
  if (PE.tool === 'ruler') { if (PE.rul.length > 1) { PE.rul.pop(); PE.ruls.push(PE.rul.slice()); } PE.rul = []; drawPlan(); return; }
  if (PE.tool !== 'select') return; const r = PE.sel && P.rooms.find(x => x.id === PE.sel); if (!r) return;
  const pts = worldPts(r), vi = pts.findIndex(q => { const [x, y] = toS(q.x, q.z); return Math.hypot(x - e.offsetX, y - e.offsetY) < 9; });
  if (vi >= 0) { if (pts.length <= 3) { toast('У комнаты должно остаться хотя бы 3 угла'); return; } removeCorner(r, vi); }
  else { const ei = edgeAtPlan(r, e.offsetX, e.offsetY); if (ei < 0) return; const p = toW(e.offsetX, e.offsetY), a = pts[ei], b = pts[(ei + 1) % pts.length], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, u = clamp(((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / L, 10, L - 10);
    insertCorner(r, ei, u); }
  buildAll(); renderAll(); drawPlan(); commit();
});
function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1, t = clamp(((px - ax) * dx + (py - ay) * dy) / L2, 0, 1); return Math.hypot(px - ax - t * dx, py - ay - t * dy); }
function edgeAtPlan(r, sx, sy) { const pts = worldPts(r); for (let i = 0; i < pts.length; i++) { const [ax, ay] = toS(pts[i].x, pts[i].z), [bx, by] = toS(pts[(i + 1) % pts.length].x, pts[(i + 1) % pts.length].z); if (segDist(sx, sy, ax, ay, bx, by) < 7) return i; } return -1; }
function opAtPlan(sx, sy) {
  for (const r of P.rooms) { const G = geom(r); for (const o of r.openings) { const w = G.walls[o.wall]; if (!w) continue;
    const [ax, ay] = toS(r.pos.x + w.A.x + w.d.x * o.off, r.pos.z + w.A.z + w.d.z * o.off), [bx, by] = toS(r.pos.x + w.A.x + w.d.x * (o.off + o.w), r.pos.z + w.A.z + w.d.z * (o.off + o.w));
    if (segDist(sx, sy, ax, ay, bx, by) < 7) return { r, o, w }; } }
  return null;
}
function insertCorner(r, ei, u) {   // разбить стену ei на две в точке u (см от её начала); проёмы переезжают на свою часть
  const pts = worldPts(r), a = pts[ei], b = pts[(ei + 1) % pts.length], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, m = { x: a.x + (b.x - a.x) * u / L, z: a.z + (b.z - a.z) * u / L };
  pts.splice(ei + 1, 0, m);
  r.openings.forEach(o => { if (o.wall > ei) o.wall++; else if (o.wall === ei && o.off + o.w / 2 > u) { o.wall = ei + 1; o.off = Math.max(0, o.off - u); } });
  const fins = r.walls.map(w => w.fin); fins.splice(ei + 1, 0, fins[ei]); r.walls = fins.map(f => (f ? { fin: f } : {}));
  setRoomPoly(r, pts); toast('Добавлен угол — тяните его или половинку стены');
}
function removeCorner(r, vi) {   // убрать угол: две соседние стены становятся одной
  const pts = worldPts(r), n = pts.length, prev = (vi - 1 + n) % n, Lp = Math.hypot(pts[vi].x - pts[prev].x, pts[vi].z - pts[prev].z);
  r.openings.forEach(o => { if (o.wall === vi) { o.wall = prev; o.off += Lp; } });
  r.openings.forEach(o => { if (o.wall > vi) o.wall--; });
  const fins = r.walls.map(w => w.fin); fins.splice(vi, 1); r.walls = fins.map(f => (f ? { fin: f } : {}));
  pts.splice(vi, 1); setRoomPoly(r, pts); toast('Угол убран');
}
function toggleSnap() { P.view.planSnap = !P.view.planSnap; PE.snapHit = null; renderPlanBar(); drawPlan(); commit(); toast('SNAP ' + (P.view.planSnap ? 'включён: углы и стены липнут к другим комнатам' : 'выключен')); }
function planKey(e) {
  if ((e.key === 's' || e.key === 'ы' || e.key === 'S' || e.key === 'Ы') && !e.ctrlKey) { toggleSnap(); return; }
  if (e.key === 'Escape') { if (PE.tool === 'ruler' && !PE.rul.length) PE.ruls = []; PE.rul = []; PE.temp = []; PE.scaleA = null; closeWallLen(); drawPlan(); }
  if (e.key === 'Enter' && PE.tool === 'ruler') { if (PE.rul.length > 1) PE.ruls.push(PE.rul.slice()); PE.rul = []; drawPlan(); return; }
  if (e.key === 'Backspace' && PE.tool === 'ruler' && PE.rul.length) { PE.rul.pop(); drawPlan(); e.preventDefault(); return; }
  if (e.key === 'Enter' && PE.tool === 'draw' && PE.temp.length > 2) finishDraw();
  if (e.key === 'Backspace' && PE.temp.length) { PE.temp.pop(); drawPlan(); e.preventDefault(); }
  if (e.key === 'Delete' && PE.selOp) { const f = findOpening(PE.selOp); if (f) { f.r.openings = f.r.openings.filter(o => o !== f.o); PE.selOp = null; buildAll(); renderAll(); drawPlan(); commit(); toast('Проём удалён (Ctrl+Z — вернуть)'); } return; }
  if (e.key === 'Delete' && PE.sel) $('#pDelRoom').click();
}
function finishDraw(x, y) { const pts = PE.temp.slice(); PE.temp = []; drawPlan(); if (pts.length < 3) return; createRoomFromPoly(pts, x, y); }
function createRoomFromPoly(pts, x, y, name) {
  const r = { id: uid(), name: name || 'Комната ' + (P.rooms.length + 1), height: room()?.height || 270, thick: 10, pos: { x: 0, z: 0 }, ang0: 0, walls: [], fin: defFin(name || ''), openings: [], items: [], lights: [] };
  setRoomPoly(r, cleanPoly(pts)); const G = geom(r); r.lights = [newLamp('bulb', G.c.x, G.c.z)];   /* очистка — только у новой комнаты: иначе новый угол посреди стены сразу пропадает */
  P.rooms.push(r); PE.sel = r.id; P.active = P.rooms.length - 1; buildAll(); renderAll(); drawPlan(); commit();
  if (!name) ask(`Комната найдена: ${(G.area / 10000).toFixed(1)} м², ${r.walls.length} стен. Как назвать?`, r.name, v => { if (v.trim()) { r.name = v.trim(); r.fin = defFin(r.name); buildAll(); renderAll(); drawPlan(); commit(); } }, x, y);
  return r;
}

/* ---------- «волшебная палочка»: комната по картинке ---------- */
function planAnalyze() {
  const key = P.plan.src + '|' + P.plan.scale; if (planPix && planPix.key === key) return planPix;
  const iw = planImg.naturalWidth, ih = planImg.naturalHeight, f = Math.min(1, 1800 / Math.max(iw, ih)), W = Math.round(iw * f), H = Math.round(ih * f);
  const cnv = document.createElement('canvas'); cnv.width = W; cnv.height = H; const cx = cnv.getContext('2d', { willReadFrequently: true }); cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H); cx.drawImage(planImg, 0, 0, W, H);
  const d = cx.getImageData(0, 0, W, H).data, N = W * H, bar = new Uint8Array(N);
  for (let i = 0; i < N; i++) { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], lum = (r * 3 + g * 6 + b) / 10, mx = Math.max(r, g, b), mn = Math.min(r, g, b); bar[i] = lum < 165 || mx - mn > 70 ? 1 : 0; }
  // надписи (цифры размеров, номера комнат) — не стены: связные кусочки размером с букву убираем
  const pxm = P.plan.scale * 100 * f, lo = 0.16 * pxm, hi = 0.6 * pxm, mnS = 0.09 * pxm, lab = new Int32Array(N), stack = new Int32Array(N); let nl = 0;
  for (let s = 0; s < N; s++) { if (!bar[s] || lab[s]) continue; nl++; let sp = 0, x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; stack[sp++] = s; lab[s] = nl; const members = [];
    while (sp) { const i = stack[--sp], x = i % W, y = (i / W) | 0; members.push(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = yy * W + xx; if (bar[j] && !lab[j]) { lab[j] = nl; stack[sp++] = j; } } }
    const w = x1 - x0 + 1, h = y1 - y0 + 1; if (Math.max(w, h) >= lo && Math.max(w, h) <= hi && Math.min(w, h) >= mnS) members.forEach(i => bar[i] = 0); }
  planPix = { key, W, H, f, bar, dist: chamfer(bar, W, H) }; return planPix;
}
function chamfer(src, W, H) {   // расстояние до ближайшего «1»
  const D = new Float32Array(W * H), INF = 1e9, R2 = 1.4142; for (let i = 0; i < W * H; i++) D[i] = src[i] ? 0 : INF;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = D[i]; if (!v) continue;
    if (x > 0) v = Math.min(v, D[i - 1] + 1); if (y > 0) { v = Math.min(v, D[i - W] + 1); if (x > 0) v = Math.min(v, D[i - W - 1] + R2); if (x < W - 1) v = Math.min(v, D[i - W + 1] + R2); } D[i] = v; }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = D[i]; if (!v) continue;
    if (x < W - 1) v = Math.min(v, D[i + 1] + 1); if (y < H - 1) { v = Math.min(v, D[i + W] + 1); if (x < W - 1) v = Math.min(v, D[i + W + 1] + R2); if (x > 0) v = Math.min(v, D[i + W - 1] + R2); } D[i] = v; }
  return D;
}
function wandAt(xcm, zcm) {
  if (!planImg || !planImg.naturalWidth) { toast('Картинка ещё грузится'); return null; }
  const pp = planAnalyze(), { W, H, f, dist } = pp, sc = P.plan.scale * f, r = PE.gap / 2 * sc;
  const ix = Math.round((xcm - P.plan.ox) * sc), iy = Math.round((zcm - P.plan.oz) * sc);
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) { toast('Это за пределами картинки'); return null; }
  const R = Math.round(0.8 * 100 * sc); let best = -1e9, bi = -1;   // ближайшее свободное место рядом (если щёлкнули по надписи)
  for (let y = Math.max(0, iy - R); y < Math.min(H, iy + R); y += 2) for (let x = Math.max(0, ix - R); x < Math.min(W, ix + R); x += 2) { const v = dist[y * W + x] - Math.hypot(x - ix, y - iy) * 0.05; if (v > best) { best = v; bi = y * W + x; } }
  if (bi < 0 || dist[bi] <= r) { toast('Здесь слишком тесно — уменьшите «проёмы до …» или обведите вручную (✏)'); return null; }
  const N = W * H, reg = new Uint8Array(N), st = new Int32Array(N); let sp = 0, cnt = 0, border = false; reg[bi] = 1; st[sp++] = bi;
  while (sp) { const i = st[--sp], x = i % W, y = (i / W) | 0; cnt++; if (x === 0 || y === 0 || x === W - 1 || y === H - 1) border = true;
    if (x > 0 && !reg[i - 1] && dist[i - 1] > r) { reg[i - 1] = 1; st[sp++] = i - 1; } if (x < W - 1 && !reg[i + 1] && dist[i + 1] > r) { reg[i + 1] = 1; st[sp++] = i + 1; }
    if (y > 0 && !reg[i - W] && dist[i - W] > r) { reg[i - W] = 1; st[sp++] = i - W; } if (y < H - 1 && !reg[i + W] && dist[i + W] > r) { reg[i + W] = 1; st[sp++] = i + W; } }
  if (border || cnt > N * 0.5) { toast('Заливка вытекла за стены — увеличьте «проёмы до …» и попробуйте снова'); return null; }
  const dr = chamfer(reg, W, H), fin = new Uint8Array(N); for (let i = 0; i < N; i++) fin[i] = dr[i] <= r + 0.5 ? 1 : 0;   // вернуть отступ от стен
  const out = new Uint8Array(N); sp = 0;   // дырки (надписи внутри) — залить: снаружи — то, что достижимо от края
  const seed = i => { if (!fin[i] && !out[i]) { out[i] = 1; st[sp++] = i; } };
  for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); } for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + W - 1); }
  while (sp) { const i = st[--sp], x = i % W, y = (i / W) | 0; if (x > 0) seed(i - 1); if (x < W - 1) seed(i + 1); if (y > 0) seed(i - W); if (y < H - 1) seed(i + W); }
  for (let i = 0; i < N; i++) fin[i] = out[i] ? 0 : 1;
  let poly = traceMask(fin, W, H); if (!poly || poly.length < 4) { toast('Не получилось найти контур'); return null; }
  poly = dpClosed(poly, Math.max(1.5, 0.05 * 100 * sc));
  poly = rectify(poly, Math.max(2, 0.18 * 100 * sc), Math.max(3 * r, 0.35 * 100 * sc));
  if (!poly || poly.length < 3) { toast('Не получилось выпрямить контур — обведите вручную (✏)'); return null; }
  return poly.map(([x, y]) => ({ x: P.plan.ox + x / sc, z: P.plan.oz + y / sc }));
}
function traceMask(m, W, H) {   // обход границы по рёбрам пикселей, область справа
  let s = -1; for (let i = 0; i < W * H; i++) if (m[i]) { s = i; break; } if (s < 0) return null;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x] === 1;
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], sx = s % W, sy = (s / W) | 0; let x = sx, y = sy, d = 0, guard = 0; const pts = [[x, y]];
  do {
    x += DX[d]; y += DY[d];
    const al = d === 0 ? inside(x, y - 1) : d === 1 ? inside(x, y) : d === 2 ? inside(x - 1, y) : inside(x - 1, y - 1);
    const ar = d === 0 ? inside(x, y) : d === 1 ? inside(x - 1, y) : d === 2 ? inside(x - 1, y - 1) : inside(x, y - 1);
    const nd = al ? (d + 3) % 4 : ar ? d : (d + 1) % 4; if (nd !== d) pts.push([x, y]); d = nd;
  } while ((x !== sx || y !== sy || d !== 0) && ++guard < 4e6);
  if (pts.length > 1 && pts[pts.length - 1][0] === sx && pts[pts.length - 1][1] === sy) pts.pop();
  return pts;
}
function dpClosed(pts, tol) {
  const n = pts.length; if (n < 4) return pts; let far = 0, fd = -1; for (let i = 1; i < n; i++) { const dd = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (dd > fd) { fd = dd; far = i; } }
  const dp = a => { if (a.length < 3) return a; const [x0, y0] = a[0], [x1, y1] = a[a.length - 1], L = Math.hypot(x1 - x0, y1 - y0) || 1; let mi = 0, md = 0;
    for (let i = 1; i < a.length - 1; i++) { const d = Math.abs((x1 - x0) * (y0 - a[i][1]) - (x0 - a[i][0]) * (y1 - y0)) / L; if (d > md) { md = d; mi = i; } }
    if (md <= tol) return [a[0], a[a.length - 1]]; const l = dp(a.slice(0, mi + 1)), r = dp(a.slice(mi)); return l.slice(0, -1).concat(r); };
  const A = dp(pts.slice(0, far + 1)), B = dp(pts.slice(far).concat([pts[0]])); return A.slice(0, -1).concat(B.slice(0, -1));
}
function rectify(pts, minHV, minD) {   // почти горизонтальные/вертикальные стороны — ровно; мелкие зубцы и скругления — убрать
  const cls = (a, b) => { const an = Math.atan2(Math.abs(b[1] - a[1]), Math.abs(b[0] - a[0])) / DEG; return an < 12 ? 'H' : an > 78 ? 'V' : 'D'; };
  const L = pts.map((a, i) => { const b = pts[(i + 1) % pts.length], c = cls(a, b), len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { c, len, a, b, acc: c === 'H' ? (a[1] + b[1]) / 2 * len : c === 'V' ? (a[0] + b[0]) / 2 * len : 0 }; });
  const mergeAll = () => { let ch = true; while (ch && L.length > 3) { ch = false; for (let i = 0; i < L.length; i++) { const j = (i + 1) % L.length; if (i !== j && L[i].c === L[j].c && L[i].c !== 'D') { const m = { c: L[i].c, len: L[i].len + L[j].len, a: L[i].a, b: L[j].b, acc: L[i].acc + L[j].acc }; if (j === 0) { L[0] = m; L.splice(i, 1); } else { L[i] = m; L.splice(j, 1); } ch = true; break; } } } };
  mergeAll(); let guard = 0;
  while (L.length > 4 && guard++ < 1000) { let bi = -1, bl = 1e9; L.forEach((l, i) => { const lim = l.c === 'D' ? minD : minHV; if (l.len < lim && l.len < bl) { bl = l.len; bi = i; } }); if (bi < 0) break; L.splice(bi, 1); mergeAll(); }
  const val = l => l.acc / (l.len || 1);
  const isect = (p, q) => {
    if (p.c === 'H' && q.c === 'V') return [val(q), val(p)]; if (p.c === 'V' && q.c === 'H') return [val(p), val(q)];
    const line = l => l.c === 'H' ? [[0, val(l)], [1, val(l)]] : l.c === 'V' ? [[val(l), 0], [val(l), 1]] : [l.a, l.b];
    const [[x1, y1], [x2, y2]] = line(p), [[x3, y3], [x4, y4]] = line(q), den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(den) < 1e-9) return [(p.b[0] + q.a[0]) / 2, (p.b[1] + q.a[1]) / 2];
    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den; return [x1 + t * (x2 - x1), y1 + t * (y2 - y1)];
  };
  return L.map((l, i) => isect(L[(i - 1 + L.length) % L.length], l));
}
new ResizeObserver(() => { if (mode === 'plan') { resizePlan(); drawPlan(); } }).observe($('#stage'));

/* ============================== МИНИ-КАРТА ============================== */
const mapCv = $('#map'), mctx = mapCv.getContext('2d'); let mapTf = null, mapT = null;
function drawMapSoon() { if (mapT) return; mapT = setTimeout(() => { mapT = null; drawMap(); }, 80); }
function drawMap() {
  if (!P.rooms.length || mode === 'plan') return; const dpr = devicePixelRatio || 1, W = mapCv.clientWidth || 240, H = mapCv.clientHeight || 200; mapCv.width = W * dpr; mapCv.height = H * dpr; mctx.setTransform(dpr, 0, 0, dpr, 0, 0); mctx.clearRect(0, 0, W, H);
  const rs = P.whole ? P.rooms : [room()], b = sceneBox(), pad = 18, bw = b.x1 - b.x0 || 1, bh = b.z1 - b.z0 || 1, k = Math.min((W - 2 * pad) / bw, (H - 2 * pad) / bh);
  const ox = (W - bw * k) / 2 - b.x0 * k, oz = (H - bh * k) / 2 - b.z0 * k; mapTf = { k, ox, oz }; const X = x => ox + x * k, Z = z => oz + z * k;
  rs.forEach(r => {
    const G = geom(r), act = r === room(), px = r.pos.x, pz = r.pos.z;
    mctx.beginPath(); G.pts.forEach((p, i) => i ? mctx.lineTo(X(p.x + px), Z(p.z + pz)) : mctx.moveTo(X(p.x + px), Z(p.z + pz))); mctx.closePath(); mctx.fillStyle = act && P.whole ? '#3a4150' : '#2a2f39'; mctx.fill();
    G.walls.forEach(w => { mctx.beginPath(); mctx.moveTo(X(w.A.x + px), Z(w.A.z + pz)); mctx.lineTo(X(w.B.x + px), Z(w.B.z + pz)); const hl = act && w.i === hlWall; mctx.lineWidth = hl ? 5 : 2.5; mctx.strokeStyle = hl ? '#e7a84b' : '#cfd5de'; mctx.stroke();
      if (act && !P.whole) { const mx = X(w.mid.x + px) - w.nin.x * 11, mz = Z(w.mid.z + pz) - w.nin.z * 11; mctx.fillStyle = hl ? '#e7a84b' : '#8a93a3'; mctx.font = 'bold 10px Segoe UI'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle'; mctx.fillText(w.i + 1, mx, mz); } });
    r.openings.forEach(o => { const w = G.walls[o.wall]; if (!w) return; const a = { x: w.A.x + w.d.x * o.off + px, z: w.A.z + w.d.z * o.off + pz }, c = { x: a.x + w.d.x * o.w, z: a.z + w.d.z * o.w };
      mctx.beginPath(); mctx.moveTo(X(a.x), Z(a.z)); mctx.lineTo(X(c.x), Z(c.z)); mctx.lineWidth = 4; mctx.strokeStyle = o.type === 'window' ? '#7fb6e0' : '#2a2f39'; mctx.stroke(); });
    r.items.forEach(it => { const C = itemCorners(it).map(p => ({ x: p.x + px, z: p.z + pz })); mctx.beginPath(); C.forEach((p, i) => i ? mctx.lineTo(X(p.x), Z(p.z)) : mctx.moveTo(X(p.x), Z(p.z))); mctx.closePath();
      const isSel = sel && sel.id === it.id; mctx.fillStyle = '#b8a48ccc'; mctx.fill(); mctx.lineWidth = isSel ? 2 : 1; mctx.strokeStyle = isSel ? '#e7a84b' : '#0008'; mctx.stroke(); });
    r.lights.forEach(l => { mctx.beginPath(); mctx.arc(X(l.x + px), Z(l.z + pz), sel && sel.id === l.id ? 4.5 : 3, 0, 7); mctx.fillStyle = l.on ? '#ffd86b' : '#666'; mctx.fill(); });
  });
  const cx = camera.position.x * 100, cz = camera.position.z * 100, dir = new THREE.Vector3(); camera.getWorldDirection(dir); const ang = Math.atan2(dir.z, dir.x), fov = Math.min(1.2, camera.fov * DEG * camera.aspect / 2);
  const px = clamp(X(cx), 4, W - 4), pz = clamp(Z(cz), 4, H - 4); mctx.beginPath(); mctx.moveTo(px, pz); mctx.arc(px, pz, 24, ang - fov, ang + fov); mctx.closePath(); mctx.fillStyle = 'rgba(231,168,75,.18)'; mctx.fill();
  mctx.beginPath(); mctx.arc(px, pz, 4, 0, 7); mctx.fillStyle = '#e7a84b'; mctx.fill();
}
mapCv.addEventListener('pointerdown', e => {
  if (!mapTf) return; const rr = mapCv.getBoundingClientRect(), x = (e.clientX - rr.left - mapTf.ox) / mapTf.k, z = (e.clientY - rr.top - mapTf.oz) / mapTf.k;
  const r = (P.whole ? P.rooms : [room()]).find(q => inPoly(geom(q).pts, x - q.pos.x, z - q.pos.z)); if (!r) { toast('Это за стеной — щёлкните внутри комнаты'); return; }
  if (r !== room()) setActive(P.rooms.indexOf(r));
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir); dir.y = 0; if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1); dir.normalize();
  const pos = new THREE.Vector3(M(x), 1.6, M(z)); lastFpView = 'inside'; goFP(pos, pos.clone().add(new THREE.Vector3(dir.x, -0.12, dir.z)));
});

/* ============================== ЦИКЛ ============================== */
function resize() { const r = $('#stage').getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); req(); }
new ResizeObserver(resize).observe($('#stage'));
const timer = new THREE.Timer(); let fpsN = 0, fpsT = 0;
function loop() {
  requestAnimationFrame(loop); timer.update(); const raw = timer.getDelta(), dt = Math.min(raw, 0.05), now = performance.now();
  if (mode === 'plan') return;
  if (tween) {
    poke(); tween.t = Math.min(1, tween.t + dt / tween.dur); const k = ease(tween.t); camera.position.lerpVectors(tween.p0, tween.p1, k);
    if (tween.kind === 'orbit') { orbit.target.lerpVectors(tween.t0, tween.t1, k); camera.lookAt(orbit.target); } else camera.quaternion.slerpQuaternions(tween.q0, tween.q1, k);
    if (tween.t >= 1) { if (tween.kind === 'fp') { fp.yaw = tween.yaw; fp.pitch = tween.pitch; } else orbit.update(); tween = null; drawMap(); }
  } else if (mode === 'fp') {
    const K = fp.keys, sp = (K.ShiftLeft || K.ShiftRight ? 3 : 1.3) * dt, f = new THREE.Vector3(-Math.sin(fp.yaw), 0, -Math.cos(fp.yaw)), rt = new THREE.Vector3(Math.cos(fp.yaw), 0, -Math.sin(fp.yaw)), mv = new THREE.Vector3();
    if (K.KeyW || K.ArrowUp) mv.add(f); if (K.KeyS || K.ArrowDown) mv.sub(f); if (K.KeyD || K.ArrowRight) mv.add(rt); if (K.KeyA || K.ArrowLeft) mv.sub(rt);
    const jm = Math.hypot(JOY.x, JOY.y); if (jm > 0.12) { mv.addScaledVector(f, -JOY.y / jm).addScaledVector(rt, JOY.x / jm); }   // джойстик: направление; скорость — по отклонению
    const jk = jm > 0.12 ? Math.min(1, jm) : 1;
    const vh = (K.KeyE ? 1 : 0) - (K.KeyQ ? 1 : 0) + JOY.h;   // E/▲ — выше, Q/▼ — ниже (до 12 см от пола: заглянуть под полки)
    if (vh) { camera.position.y = clamp(camera.position.y + vh * sp * 0.7, 0.12, M(room().height) - 0.08); poke(); drawEye(); }
    if (mv.lengthSq()) { mv.normalize().multiplyScalar(sp * jk); const nx = camera.position.x + mv.x, nz = camera.position.z + mv.z; if (walkable(nx * 100, nz * 100)) { camera.position.x = nx; camera.position.z = nz; enterRoomAt(nx * 100, nz * 100); } poke(); drawMapSoon(); }
    const e = new THREE.Euler(fp.pitch, fp.yaw, 0, 'YXZ'); if (Math.abs(camera.rotation.x - e.x) > 1e-6 || Math.abs(camera.rotation.y - e.y) > 1e-6 || Math.abs(camera.rotation.z) > 1e-6) { camera.rotation.copy(e); poke(); }
  } else if (orbit.update()) poke();
  let anim = false;
  doorObjs.forEach(d => { const st = d.st; if (st.t !== st.target) { st.t = st.target > st.t ? Math.min(st.target, st.t + dt / 0.9) : Math.max(st.target, st.t - dt / 0.9); d.pivot.rotation.y = d.ang * ease(st.t); anim = true; } });
  runtime.forEach((rt, id) => { if (rt.t !== rt.target) { rt.t = rt.target > rt.t ? Math.min(rt.target, rt.t + dt / 1.1) : Math.max(rt.target, rt.t - dt / 1.1); const o = itemObjs.get(id); if (o) applyOpen(o, ease(rt.t)); anim = true; } });
  if (anim) reqShadow();
  updateWallVis();
  { const nr = mode === 'fp' ? 0.03 : clamp(camera.position.distanceTo(orbit.target) * 0.03, 0.05, 2);   /* ближняя плоскость по расстоянию — точнее глубина, без мерцания */
    if (Math.abs(nr - camera.near) > camera.near * 0.15) { camera.near = nr; camera.updateProjectionMatrix(); needR = true; } }
  if (DYN.moving && now - interactT > 280 && !tween) { DYN.moving = false; setDPR(BASE_DPR); needR = true; }
  if (!needR) { if (raw > 0.003 && raw < 0.05) { DYN.idle.push(raw); if (DYN.idle.length > 90) DYN.idle.shift(); if (DYN.idle.length > 20) DYN.period = [...DYN.idle].sort((a, b) => a - b)[DYN.idle.length >> 1]; } return; }
  needR = false;
  if (DYN.moving && P.view.quality === 'auto' && raw < 0.2) {   // подбор чёткости под частоту экрана (цель — не ниже 120 кадр/с, если монитор их показывает)
    DYN.acc += raw; DYN.n++;
    if (now - DYN.t > 450 && DYN.n > 8) { const avg = DYN.acc / DYN.n, target = Math.max(DYN.period, 1 / 120);
      if (avg > target * 1.3) DYN.scale = Math.max(0.4 / BASE_DPR, DYN.scale * 0.85); else if (avg < target * 1.08) DYN.scale = Math.min(1, DYN.scale * 1.06);
      setDPR(BASE_DPR * DYN.scale); DYN.acc = 0; DYN.n = 0; DYN.t = now; } }
  renderer.render(scene, camera); fpsN++; if (RU.list.length || RU.cur.length) rulerLabels();
  if (now - fpsT > 1000) { $('#fps').textContent = fpsN + ' кадр/с · ' + renderer.info.render.calls + ' вызовов · ' + Math.round(renderer.info.render.triangles / 1000) + 'k треуг.'; fpsN = 0; fpsT = now; }
}
function enterRoomAt(x, z) { if (!P.whole) return; const r = P.rooms.find(q => inPoly(geom(q).pts, x - q.pos.x, z - q.pos.z)); if (r && r !== room()) { P.active = P.rooms.indexOf(r); renderRoomSel(); renderRoomTabs(); relightShadows(); } }

/* ============================== ПРОСМОТРЩИК ДЛЯ ТЕЛЕФОНА ============================== */
function setupViewer() {
  document.title = 'Квартира 3D — просмотр';
  /* Safari на iPhone не слушается user-scalable=no и забирает щипок себе (масштаб страницы) — до сцены жест не доходил */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || e.target === cv) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
  /* щипок внутри (режим «Внутри»): угол обзора — как зум камеры телефона; в обзоре щипок обрабатывает OrbitControls */
  let pinch0 = null;
  cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; TP.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (TP.size === 2) { const [a, b] = [...TP.values()]; pinch0 = { d: Math.hypot(a.x - b.x, a.y - b.y), fov: camera.fov }; } });
  cv.addEventListener('pointermove', e => { if (!TP.has(e.pointerId)) return; TP.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (TP.size === 2 && pinch0 && mode === 'fp') { const [a, b] = [...TP.values()], d = Math.hypot(a.x - b.x, a.y - b.y); camera.fov = clamp(pinch0.fov * pinch0.d / Math.max(20, d), 25, 100); camera.updateProjectionMatrix(); poke(); } });
  const tpEnd = e => { TP.delete(e.pointerId); if (TP.size < 2) pinch0 = null; };
  cv.addEventListener('pointerup', tpEnd); cv.addEventListener('pointercancel', tpEnd);
  const joy = document.createElement('div'); joy.id = 'joy'; joy.innerHTML = '<i></i>'; $('#stage').appendChild(joy); const knob = joy.firstChild;
  const upd = e => { const r = joy.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    JOY.x = x; JOY.y = y; knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; poke(); };
  joy.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); JOY.id = e.pointerId; joy.setPointerCapture(e.pointerId); if (mode !== 'fp') { lastFpView = 'inside'; goInside(); } upd(e); });
  joy.addEventListener('pointermove', e => { if (JOY.id === e.pointerId) upd(e); });
  const end = e => { if (JOY.id !== e.pointerId) return; JOY.id = null; JOY.x = JOY.y = 0; knob.style.transform = ''; };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  // кнопки над мини-картой: меню и день/ночь; меню — шторка снизу с видами и комнатами
  const fab = document.createElement('div'); fab.id = 'vfab'; fab.innerHTML = '<button id="vRuBtn" title="Рулетка">📏</button><button id="vMenuBtn" title="Меню">☰</button><button id="vDayBtn" title="День / ночь"></button>'; $('#stage').appendChild(fab);
  const ud = document.createElement('div'); ud.id = 'vUpDn'; ud.innerHTML = '<button data-h="1">▲</button><span id="eyeH"></span><button data-h="-1">▼</button>'; $('#stage').appendChild(ud);
  ud.querySelectorAll('button').forEach(b => { const go = e => { e.preventDefault(); if (mode !== 'fp') { lastFpView = 'inside'; goInside(); } JOY.h = +b.dataset.h; poke(); }, stop = () => { JOY.h = 0; };
    b.addEventListener('pointerdown', go); b.addEventListener('pointerup', stop); b.addEventListener('pointercancel', stop); b.addEventListener('pointerleave', stop); });
  const rbar = document.createElement('div'); rbar.id = 'ruBar'; rbar.className = 'hidden'; $('#stage').appendChild(rbar);
  fab.querySelector('#vRuBtn').onclick = () => { rulerToggle(); if (RU.on) { $('#hint').style.opacity = 0; toast('Рулетка: тапайте по точкам — липнет к углам и рёбрам стен, мебели, дверей'); } };
  const sheet = document.createElement('div'); sheet.id = 'vsheet'; sheet.className = 'hidden'; $('#stage').appendChild(sheet);
  const dayBtn = fab.querySelector('#vDayBtn'), syncDay = () => { dayBtn.textContent = P.view.day ? '☀' : '☾'; dayBtn.classList.toggle('night', !P.view.day); };
  dayBtn.onclick = () => { P.view.day = !P.view.day; updateSun(); syncDay(); toast(P.view.day ? 'День — солнце через окна' : 'Ночь — горят только лампы'); }; syncDay();
  const VIEWS = [['overview', '⟲ Обзор', () => goOverview()], ['top', '▦ Сверху', () => goTop()], ['inside', '👁 Внутри', () => { lastFpView = 'inside'; goInside(); }],
    ['door', '🚪 От двери', () => { lastFpView = 'door'; goFrom('door'); }], ['window', '🪟 От окна', () => { lastFpView = 'window'; goFrom('window'); }]];
  const drawSheet = () => {
    const cur = mode === 'fp' ? lastFpView : mode;
    sheet.innerHTML = `<div class="vgrab"></div><div class="vh">Как смотреть</div><div class="vgrid">${VIEWS.map(([k, n]) => `<button data-v="${k}" class="${cur === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="vh">Комната</div><div class="vgrid">${[['-1', '🏠 Вся квартира']].concat(P.rooms.map((r, i) => [String(i), r.name])).map(([i, n]) => `<button data-r="${i}" class="${(i === '-1' ? P.whole : !P.whole && +i === P.active) ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
      <div class="vh">Стены в обзоре</div><div class="vgrid">${[['cut', 'Срез 1,15 м'], ['auto', 'Прятать ближние'], ['all', 'Во всю высоту']].map(([k, n]) => `<button data-w="${k}" class="${P.view[P.whole ? 'wallsWhole' : 'wallsRoom'] === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="vgrid" style="margin-top:10px"><button data-day="1" class="${P.view.day ? 'on' : ''}">☀ День</button><button data-day="0" class="${!P.view.day ? 'on' : ''}">☾ Ночь</button></div>
      <button class="vclose">Закрыть</button>`;
    sheet.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { VIEWS.find(v => v[0] === b.dataset.v)[2](); closeSheet(); });
    sheet.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const sel = $('#roomSel'); sel.value = b.dataset.r; sel.dispatchEvent(new Event('change')); closeSheet(); });
    sheet.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { P.view[P.whole ? 'wallsWhole' : 'wallsRoom'] = b.dataset.w; wallStateDirty = true; if (mode !== 'overview') goOverview(); req(); drawSheet(); });
    sheet.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { P.view.day = b.dataset.day === '1'; updateSun(); syncDay(); drawSheet(); });
    sheet.querySelector('.vclose').onclick = closeSheet;
  };
  const closeSheet = () => sheet.classList.add('hidden');
  fab.querySelector('#vMenuBtn').onclick = () => { if (sheet.classList.contains('hidden')) { drawSheet(); sheet.classList.remove('hidden'); } else closeSheet(); };
  cv.addEventListener('pointerdown', () => closeSheet());
  const help = () => { drawEye(); $('#vUpDn').classList.toggle('dim', mode !== 'fp'); $('#hint').innerHTML = mode === 'fp' ? 'Палец по экрану — осмотреться · два пальца — приблизить · ▲▼ — выше/ниже (заглянуть под полки) · джойстик — идти (через двери — в другие комнаты) · тап по двери, шкафу, комоду — открыть · план внизу — тап, чтобы встать туда · ☰ — виды и комнаты'
    : 'Палец — крутить, двумя — приблизить и сдвинуть · тап по двери/шкафу — открыть · джойстик — пройтись по квартире · ☰ — виды и комнаты · ☀ — день/ночь'; };
  let ht = null; const showHelp = () => { help(); const h = $('#hint'); h.style.opacity = 1; clearTimeout(ht); ht = setTimeout(() => { h.style.opacity = 0; }, 7000); };
  $('#hint').style.transition = 'opacity .6s';
  const am = applyMode; applyMode = function () { am(); showHelp(); }; showHelp();
  toast('Только просмотр: крутите, ходите, открывайте двери и шкафы');
}
/* ============================== ЗАПУСК ============================== */
(async function start() {
  try { MATCAT = await (await fetch('materials/catalog.json')).json(); MATCAT.forEach(m => MATBY[m.id] = m); } catch (e) { console.warn('нет каталога материалов'); }
  try { MODCAT = await (await fetch('models/catalog.json')).json(); } catch (e) { }
  await load();
  resize(); buildAll(); renderAll(); goOverview(true); applyMode();
  if (P.plan && !VIEW) ensurePlanImg();
  if (VIEW) setupViewer();
  loop();
  window.__kv = { THREE, exportModel, EMB, embedStart, RU, rulerToggle, setWallLength, planSnap, snapTargets, P: () => P, setP: d => { P = migrate(d); rebuildAll(); commit(); }, rebuildAll, buildAll, renderAll, commit, scene, camera, renderer, toggleOpen, itemObjs, doorState, select, enterPlan, leavePlan, wandAt, setRoomPoly, createRoomFromPoly, geom, setPlanTool, PE,
    planImgReady: () => !!(planImg && planImg.complete && planImg.naturalWidth > 0), ensurePlanImg, go: v => document.querySelector(`.views button[data-view="${v}"]`).click(), newOpening, nearestWall, addOpeningAt, save, defFin, newItem, newLamp, buildItem, RV };
})();
