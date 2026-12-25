/*
 * DeepWeb Aurora Fjord - a deterministic Photopea URL-script painting.
 *
 * Run through Photopea's URL API:
 *   https://www.photopea.com#<encodeURIComponent(JSON.stringify({script}))>
 *
 * Built entirely from Photopea's Photoshop-compatible scripting model:
 *   app.documents.add, artLayers.add, SolidColor, selection.select,
 *   selection.fill, plus layer opacity / Gaussian blur for atmosphere.
 * No imported images. No Math.random(): every mark comes from fixed
 * coordinates or the fixed hash() below.
 *
 * Scene: a cold Arctic fjord at night. A pale moon hangs upper-left over
 * four overlapping mountain ranges. Layered violet / teal / green aurora
 * ribbons sweep diagonally up toward the right and are mirrored in the
 * fjord below. A small domed observatory with one amber window sits on
 * the right headland, its dock reaching into the water. Pine silhouettes
 * frame the scene.
 */

var W = 1280;
var H = 800;
var doc = app.documents.add(W, H, 72, 'Aurora over DeepWeb Fjord', NewDocumentMode.RGB, DocumentFill.WHITE);

/* ------------------------------------------------------------------ */
/*  helpers                                                            */
/* ------------------------------------------------------------------ */

function col(hex) {
  var c = new SolidColor();
  c.rgb.hexValue = hex;
  return c;
}

function layer(name) {
  var l = doc.artLayers.add();
  l.name = name;
  doc.activeLayer = l;
  return l;
}

function poly(l, pts, hex) {
  var q = [];
  for (var i = 0; i < pts.length; i++) {
    /* clamp to the artboard so no selection point ever leaves the document */
    q.push([
      Math.max(0, Math.min(W, Math.round(pts[i][0]))),
      Math.max(0, Math.min(H, Math.round(pts[i][1])))
    ]);
  }
  doc.activeLayer = l;
  doc.selection.select(q, SelectionType.REPLACE, 0, true);
  doc.selection.fill(col(hex));
  doc.selection.deselect();
}

function rect(l, x, y, w, h, hex) {
  poly(l, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], hex);
}

function ellipse(l, cx, cy, rx, ry, hex) {
  var n = 48;
  var pts = [];
  for (var i = 0; i < n; i++) {
    var a = i * Math.PI * 2 / n;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  poly(l, pts, hex);
}

function circle(l, cx, cy, r, hex) {
  ellipse(l, cx, cy, r, r, hex);
}

function diamond(l, cx, cy, r, hex) {
  poly(l, [[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]], hex);
}

function sparkle(l, cx, cy, r, hex) {
  poly(l, [
    [cx, cy - r], [cx + r * 0.16, cy - r * 0.16], [cx + r, cy],
    [cx + r * 0.16, cy + r * 0.16], [cx, cy + r], [cx - r * 0.16, cy + r * 0.16],
    [cx - r, cy], [cx - r * 0.16, cy - r * 0.16]
  ], hex);
}

/* fixed pseudo-random sequence - identical on every run */
function hash(i) {
  var v = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
  return v - Math.floor(v);
}

function hex2rgb(h) {
  return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)];
}

function rgb2hex(r, g, b) {
  var a = [r, g, b];
  var s = '#';
  for (var i = 0; i < 3; i++) {
    var v = Math.max(0, Math.min(255, Math.round(a[i])));
    s += (v < 16 ? '0' : '') + v.toString(16);
  }
  return s;
}

function mix(a, b, t) {
  var x = hex2rgb(a);
  var y = hex2rgb(b);
  return rgb2hex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
}

function gradColor(stops, y) {
  if (y <= stops[0][0]) return stops[0][1];
  for (var i = 0; i < stops.length - 1; i++) {
    if (y <= stops[i + 1][0]) {
      var t = (y - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
      return mix(stops[i][1], stops[i + 1][1], t);
    }
  }
  return stops[stops.length - 1][1];
}

/* smooth vertical curve through sorted [x, y] control points */
function curveY(x, pts) {
  var n = pts.length;
  if (x <= pts[0][0]) return pts[0][1];
  if (x >= pts[n - 1][0]) return pts[n - 1][1];
  for (var i = 0; i < n - 1; i++) {
    if (x <= pts[i + 1][0]) {
      var t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
      t = t * t * (3 - 2 * t);
      return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
    }
  }
  return pts[n - 1][1];
}

/* a curved ribbon: top edge (y - topW) and lower edge (y + botW) */
function ribbonPts(pts, topW, botW, x0, x1, step) {
  if (x0 === undefined) x0 = pts[0][0];
  if (x1 === undefined) x1 = pts[pts.length - 1][0];
  if (step === undefined) step = 14;
  var top = [];
  var bot = [];
  var total = pts[pts.length - 1][0] - pts[0][0];
  for (var x = x0; x <= x1; x += step) {
    var t = (x - pts[0][0]) / total;
    var y = curveY(x, pts);
    var w1 = (typeof topW === 'number') ? topW : topW(t);
    var w2 = (typeof botW === 'number') ? botW : botW(t);
    top.push([x, y - w1]);
    bot.push([x, y + w2]);
  }
  var tl = (x1 - pts[0][0]) / total;
  var yl = curveY(x1, pts);
  var wl1 = (typeof topW === 'number') ? topW : topW(tl);
  var wl2 = (typeof botW === 'number') ? botW : botW(tl);
  top.push([x1, yl - wl1]);
  bot.push([x1, yl + wl2]);
  bot.reverse();
  return top.concat(bot);
}

function band(l, pts, topW, botW, x0, x1, hex, step) {
  poly(l, ribbonPts(pts, topW, botW, x0, x1, step), hex);
}

/* jagged snow cap hanging from a summit */
function cap(l, x, y, w, h, hex) {
  poly(l, [
    [x, y],
    [x + w * 0.5, y + h],
    [x + w * 0.28, y + h * 0.72],
    [x + w * 0.10, y + h * 0.95],
    [x - w * 0.06, y + h * 0.60],
    [x - w * 0.26, y + h * 0.90],
    [x - w * 0.5, y + h]
  ], hex);
}

/* tiered, jagged conifer silhouette (w = full base width) */
function pine(l, x, baseY, h, w, hex, snowHex) {
  rect(l, x - w * 0.035, baseY - h * 0.22, w * 0.07, h * 0.22, hex);
  var tiers = 6;
  for (var k = 0; k < tiers; k++) {
    var f = k / (tiers - 1);
    var yTop = baseY - h + f * h * 0.72;
    var dh = h * (0.26 + 0.04 * f);
    var hw = w * (0.14 + 0.36 * f);
    var mid = yTop + dh * 0.5;
    var low = yTop + dh * 0.8;
    var bot = yTop + dh;
    poly(l, [
      [x, yTop],
      [x + hw * 0.42, mid], [x + hw * 0.26, mid],
      [x + hw * 0.76, low], [x + hw * 0.55, low],
      [x + hw, bot],
      [x + hw * 0.50, bot - dh * 0.10], [x + hw * 0.16, bot + dh * 0.05], [x, bot - dh * 0.06],
      [x - hw * 0.16, bot + dh * 0.05], [x - hw * 0.50, bot - dh * 0.10],
      [x - hw, bot],
      [x - hw * 0.55, low], [x - hw * 0.76, low],
      [x - hw * 0.26, mid], [x - hw * 0.42, mid]
    ], hex);
    if (snowHex && k < 2) {
      poly(l, [
        [x - hw * 0.10, yTop + dh * 0.10],
        [x - hw * 0.36, mid + dh * 0.02],
        [x - hw * 0.20, mid + dh * 0.12],
        [x - hw * 0.28, mid + dh * 0.25],
        [x - hw * 0.06, yTop + dh * 0.28]
      ], snowHex);
    }
  }
}

function offsetPts(pts, dy) {
  var out = [];
  for (var i = 0; i < pts.length; i++) out.push([pts[i][0], pts[i][1] + dy]);
  return out;
}

/* ================================================================== */
/*  01  deep night sky : indigo at the top -> teal at the horizon     */
/* ================================================================== */

var sky = layer('01 Deep Night Sky');
var skyStops = [
  [0, '#02040f'], [50, '#040816'], [100, '#060c1f'], [150, '#081126'],
  [200, '#09182e'], [250, '#0b1f36'], [300, '#0c263d'], [340, '#0d2e43'],
  [380, '#0e3547'], [415, '#0f3d4d'], [440, '#104451'], [455, '#124b55'],
  [470, '#134e57']
];
for (var y = 0; y < 470; y += 6) {
  rect(sky, 0, y, W, Math.min(6, 470 - y), gradColor(skyStops, y + 3));
}

/* 02 - teal airglow hugging the horizon */
var hglow = layer('02 Horizon Glow');
ellipse(hglow, 360, 462, 520, 46, '#195560');
ellipse(hglow, 980, 458, 350, 32, '#184f5a');
try { hglow.applyGaussianBlur(26); } catch (e) {}
hglow.opacity = 60;

/* 03 - dense field of faint stars */
var stars = layer('03 Star Field');
var faintCols = ['#4a608c', '#5c75a3', '#7390bd', '#8aa2c9', '#627ba8', '#9bb0d3'];
for (var i = 0; i < 250; i++) {
  var sx = 5 + hash(i * 2.31 + 0.7) * (W - 10);
  var sy = 5 + hash(i * 1.77 + 4.3) * 428;
  var dxm = sx - 335;
  var dym = sy - 140;
  if (dxm * dxm + dym * dym < 132 * 132) continue;
  var ss = 1 + (hash(i * 5.1 + 2.9) > 0.78 ? 1 : 0);
  rect(stars, sx, sy, ss, ss, faintCols[i % faintCols.length]);
}

/* 04 - bright stars, sparkles and a few warm ones */
var bright = layer('04 Bright Stars');
var brightCols = ['#e8f2ff', '#c6daff', '#f7fbff', '#aac6ff', '#fff0d2', '#ffe6b8'];
for (var i = 0; i < 36; i++) {
  var sx = 14 + hash(i * 7.13 + 1.9) * (W - 28);
  var sy = 10 + hash(i * 4.47 + 8.1) * 405;
  var dxm = sx - 335;
  var dym = sy - 140;
  if (dxm * dxm + dym * dym < 142 * 142) continue;
  var r = 1.4 + hash(i * 3.17 + 6.2) * 2.4;
  var bc = brightCols[i % brightCols.length];
  if (r > 2.7) diamond(bright, sx, sy, r * 1.9, '#223a5a');
  diamond(bright, sx, sy, r, bc);
}

var sparkles = [
  [120, 60, 8], [500, 45, 6], [640, 70, 5], [820, 45, 6], [60, 240, 5],
  [1020, 30, 5], [1240, 28, 4], [90, 320, 4], [760, 330, 4], [1180, 330, 4]
];
for (var i = 0; i < sparkles.length; i++) {
  sparkle(bright, sparkles[i][0], sparkles[i][1], sparkles[i][2], '#eaf4ff');
}

var warmStars = [[110, 150, 2.4], [590, 55, 2.0], [980, 300, 2.2], [770, 330, 1.8], [170, 60, 1.8]];
for (var i = 0; i < warmStars.length; i++) {
  diamond(bright, warmStars[i][0], warmStars[i][1], warmStars[i][2], '#ffe4ae');
}

/* 05 - soft moon halo (radial bands, then blurred) */
var halo = layer('05 Moon Halo');
var haloOuter = '#071026';
var haloInner = '#4d8191';
for (var i = 0; i < 12; i++) {
  var rr = 134 - i * 6.4;
  circle(halo, 335, 140, rr, mix(haloOuter, haloInner, Math.pow(i / 11, 1.6)));
}
try { halo.applyGaussianBlur(5); } catch (e) {}

/* 06 - pale moon with maria and bright flecks */
var moon = layer('06 Moon');
circle(moon, 335, 140, 60, '#d7d1b2');
circle(moon, 332, 137, 57, '#e9e3c6');
circle(moon, 328, 133, 50, '#f2ecd2');
circle(moon, 322, 127, 38, '#f8f2db');
ellipse(moon, 352, 152, 15, 11, '#d9d2b3');
ellipse(moon, 330, 165, 9, 6, '#dcd5b6');
ellipse(moon, 356, 125, 7, 9, '#ded7b9');
ellipse(moon, 313, 137, 6, 5, '#e0d9bb');
ellipse(moon, 341, 113, 4, 3, '#dfd8ba');
ellipse(moon, 340, 146, 6, 4, '#e4ddbf');
circle(moon, 308, 150, 3.2, '#fcf7e1');
circle(moon, 349, 110, 2.4, '#fbf5de');
circle(moon, 359, 144, 2.2, '#f4eed5');
circle(moon, 326, 135, 2, '#fdf8e3');

/* ================================================================== */
/*  aurora ribbons                                                     */
/* ================================================================== */

/* centre lines, shared by the ribbon, core and reflection layers */
var v1 = [[250, 310], [420, 240], [600, 180], [800, 132], [1020, 92], [1260, 34]];
var t1 = [[180, 380], [360, 322], [560, 262], [780, 212], [1000, 170], [1210, 132], [1280, 116]];
var t2 = [[360, 360], [560, 305], [780, 260], [1000, 218], [1280, 170]];
var g1 = [[170, 350], [350, 300], [560, 230], [780, 170], [1000, 130], [1240, 68]];
var g2 = [[430, 310], [640, 268], [860, 225], [1080, 188], [1280, 148]];

/* 07 - broad violet veil and its lower fringes */
var violet = layer('07 Aurora Violet Veil');
band(violet, v1, function (t) { return 32 + 18 * Math.sin(Math.PI * t); },
  function (t) { return 66 + 48 * Math.sin(Math.PI * t); }, 250, 1260, '#2c2870', 16);
band(violet, v1, function (t) { return 24 + 14 * Math.sin(Math.PI * t); },
  function (t) { return 52 + 38 * Math.sin(Math.PI * t); }, 250, 1260, '#40388f', 16);
band(violet, v1, function (t) { return 14 + 9 * Math.sin(Math.PI * t); },
  function (t) { return 34 + 26 * Math.sin(Math.PI * t); }, 250, 1260, '#5548ac', 16);
band(violet, v1, function (t) { return 3 + 2 * Math.sin(Math.PI * t); },
  function (t) { return 6 + 4 * Math.sin(Math.PI * t); }, 250, 1260, '#8474de', 16);
band(violet, t1, function (t) { return 50 + 24 * Math.sin(Math.PI * t); },
  function (t) { return 72 + 34 * Math.sin(Math.PI * t); }, 260, 1280, '#3a3386', 18);
band(violet, t2, function (t) { return 28 + 14 * Math.sin(Math.PI * t); },
  function (t) { return 44 + 22 * Math.sin(Math.PI * t); }, 420, 1280, '#37307f', 18);
try { violet.applyGaussianBlur(3); } catch (e) {}
violet.opacity = 90;

/* 08 - teal veils */
var teal = layer('08 Aurora Teal Veil');
band(teal, t1, function (t) { return 30 + 14 * Math.sin(Math.PI * t); },
  function (t) { return 48 + 30 * Math.sin(Math.PI * t); }, 180, 1280, '#0c4a5c', 18);
band(teal, t1, function (t) { return 24 + 12 * Math.sin(Math.PI * t); },
  function (t) { return 42 + 24 * Math.sin(Math.PI * t); }, 180, 1280, '#106875', 18);
band(teal, t1, function (t) { return 16 + 10 * Math.sin(Math.PI * t); },
  function (t) { return 32 + 20 * Math.sin(Math.PI * t); }, 180, 1280, '#17918f', 18);
band(teal, t1, function (t) { return 8 + 6 * Math.sin(Math.PI * t); },
  function (t) { return 18 + 12 * Math.sin(Math.PI * t); }, 180, 1280, '#33c4bb', 18);
band(teal, t1, function (t) { return 2.5 + 2 * Math.sin(Math.PI * t); },
  function (t) { return 4 + 2 * Math.sin(Math.PI * t); }, 180, 1280, '#9df7ee', 18);
band(teal, t2, function (t) { return 16 + 10 * Math.sin(Math.PI * t); },
  function (t) { return 26 + 16 * Math.sin(Math.PI * t); }, 360, 1280, '#0d5d6c', 18);
band(teal, t2, function (t) { return 10 + 8 * Math.sin(Math.PI * t); },
  function (t) { return 20 + 12 * Math.sin(Math.PI * t); }, 360, 1280, '#1a8c92', 18);
band(teal, t2, function (t) { return 4 + 3 * Math.sin(Math.PI * t); },
  function (t) { return 8 + 5 * Math.sin(Math.PI * t); }, 360, 1280, '#57ddd3', 18);
try { teal.applyGaussianBlur(2); } catch (e) {}
teal.opacity = 92;

/* 09 - the green ribbon pair (nested bands = glowing cross-section) */
var green = layer('09 Aurora Green Ribbon');
band(green, g1, function (t) { return 32 + 20 * Math.sin(Math.PI * t); },
  function (t) { return 54 + 34 * Math.sin(Math.PI * t); }, 170, 1240, '#0f655c', 16);
band(green, g1, function (t) { return 26 + 16 * Math.sin(Math.PI * t); },
  function (t) { return 44 + 26 * Math.sin(Math.PI * t); }, 170, 1240, '#1a8f72', 16);
band(green, g1, function (t) { return 18 + 12 * Math.sin(Math.PI * t); },
  function (t) { return 32 + 20 * Math.sin(Math.PI * t); }, 170, 1240, '#2bb58a', 16);
band(green, g1, function (t) { return 11 + 8 * Math.sin(Math.PI * t); },
  function (t) { return 20 + 14 * Math.sin(Math.PI * t); }, 170, 1240, '#4bdba3', 16);
band(green, g1, function (t) { return 4 + 3 * Math.sin(Math.PI * t); },
  function (t) { return 8 + 5 * Math.sin(Math.PI * t); }, 170, 1240, '#9af5c6', 16);
band(green, g1, function (t) { return 1.5 + 1 * Math.sin(Math.PI * t); },
  function (t) { return 2.5 + 1.5 * Math.sin(Math.PI * t); }, 170, 1240, '#dcffec', 16);
band(green, g2, function (t) { return 20 + 10 * Math.sin(Math.PI * t); },
  function (t) { return 34 + 18 * Math.sin(Math.PI * t); }, 430, 1280, '#0f665f', 18);
band(green, g2, function (t) { return 14 + 8 * Math.sin(Math.PI * t); },
  function (t) { return 26 + 14 * Math.sin(Math.PI * t); }, 430, 1280, '#1f9479', 18);
band(green, g2, function (t) { return 8 + 5 * Math.sin(Math.PI * t); },
  function (t) { return 16 + 9 * Math.sin(Math.PI * t); }, 430, 1280, '#3cc994', 18);
band(green, g2, function (t) { return 2 + 1.5 * Math.sin(Math.PI * t); },
  function (t) { return 5 + 3 * Math.sin(Math.PI * t); }, 430, 1280, '#a4f7ce', 18);
try { green.applyGaussianBlur(2); } catch (e) {}
green.opacity = 96;

/* 10 - bright broken crests and vertical curtain folds */
var core = layer('10 Aurora Bright Core');
band(core, g1, 1.5, 4, 190, 330, '#e6fff1', 12);
band(core, g1, 1.5, 4, 380, 520, '#e6fff1', 12);
band(core, g1, 1.5, 4, 600, 760, '#e6fff1', 12);
band(core, g1, 1.5, 4, 830, 1010, '#e6fff1', 12);
band(core, g1, 1.5, 4, 1070, 1210, '#e6fff1', 12);
band(core, t1, 1.5, 3.5, 250, 480, '#b5fff6', 14);
band(core, t1, 1.5, 3.5, 620, 860, '#b5fff6', 14);
band(core, t1, 1.5, 3.5, 980, 1180, '#b5fff6', 14);
band(core, g2, 1.2, 3, 520, 760, '#d3ffe9', 14);
band(core, g2, 1.2, 3, 880, 1100, '#d3ffe9', 14);

var foldX = [250, 282, 320, 365, 402, 446, 498, 530, 580, 615, 660, 705, 752, 800,
  842, 880, 925, 962, 1005, 1042, 1085, 1120, 1160, 1200];
for (var i = 0; i < foldX.length; i++) {
  var fx = foldX[i];
  var fy = curveY(fx, g1) - 18;
  var flen = 14 + hash(i * 4.7 + 3.3) * 26;
  var fw = 2 + hash(i * 2.1 + 7.7) * 4;
  poly(core, [[fx - fw / 2, fy], [fx + fw / 2, fy], [fx + fw * 0.35, fy + flen], [fx - fw * 0.25, fy + flen]],
    (i % 3 === 0 ? '#d4ffe7' : '#8ff6c5'));
}

/* 11 - hanging rays / curtain folds below the ribbons */
var rays = layer('11 Aurora Hanging Rays');
for (var i = 0; i < 52; i++) {
  var rx = 180 + i * 20;
  if (rx > 1230) break;
  var rt = (rx - 170) / (1240 - 170);
  var ry = curveY(rx, g1) + 8 + hash(i * 1.7 + 2.1) * 8;
  var rlen = 18 + hash(i * 5.3 + 1.7) * 66 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, Math.max(0, rt))));
  var rw = 2 + hash(i * 2.9 + 6.2) * 6;
  var rc = ['#1f8f80', '#2aa88e', '#36c49c', '#1b7d78', '#47d7aa'][i % 5];
  poly(rays, [[rx - rw / 2, ry], [rx + rw / 2, ry], [rx + rw * 0.22, ry + rlen], [rx - rw * 0.22, ry + rlen]], rc);
}
for (var i = 0; i < 32; i++) {
  var rx = 210 + i * 32;
  if (rx > 1260) break;
  var ry = curveY(rx, t1) + 6 + hash(i * 3.1 + 9.2) * 8;
  var rlen = 14 + hash(i * 4.3 + 5.1) * 40;
  var rw = 2 + hash(i * 1.9 + 8.3) * 4;
  var rc = ['#1a6e79', '#23848c', '#2a9998', '#1c7c83'][i % 4];
  poly(rays, [[rx - rw / 2, ry], [rx + rw / 2, ry], [rx + rw * 0.2, ry + rlen], [rx - rw * 0.2, ry + rlen]], rc);
}
try { rays.applyGaussianBlur(1.1); } catch (e) {}
rays.opacity = 55;

/* ================================================================== */
/*  four mountain ranges                                               */
/* ================================================================== */

var farTop = [[0, 414], [44, 402], [96, 384], [128, 392], [162, 362], [188, 380], [214, 392],
  [250, 372], [282, 350], [306, 372], [338, 396], [368, 380], [398, 398], [430, 374], [462, 398],
  [496, 382], [524, 410], [560, 388], [600, 412], [640, 390], [674, 404], [712, 376], [744, 398],
  [776, 418], [810, 388], [842, 406], [880, 380], [906, 402], [944, 388], [980, 414], [1016, 392],
  [1050, 368], [1076, 392], [1108, 408], [1134, 384], [1168, 406], [1204, 392], [1240, 412],
  [1280, 398]];

var midTop = [[0, 432], [40, 420], [86, 404], [126, 392], [158, 406], [188, 424], [226, 404],
  [262, 386], [292, 402], [326, 424], [356, 408], [390, 426], [426, 402], [458, 424], [494, 404],
  [528, 398], [560, 420], [592, 438], [630, 414], [664, 430], [700, 408], [736, 428], [770, 418],
  [806, 398], [836, 416], [872, 430], [906, 410], [940, 428], [974, 406], [1010, 422], [1046, 404],
  [1080, 396], [1112, 418], [1144, 430], [1178, 410], [1212, 424], [1246, 408], [1280, 424]];

var nearTop = [[0, 448], [30, 438], [64, 424], [96, 436], [130, 414], [160, 432], [196, 442],
  [228, 428], [262, 444], [300, 432], [336, 444], [372, 430], [410, 444], [446, 428], [482, 442],
  [518, 422], [548, 440], [584, 446], [620, 434], [656, 446], [692, 426], [728, 444], [764, 438],
  [800, 448], [834, 430], [866, 444], [902, 422], [934, 440], [968, 446], [1002, 434], [1040, 446],
  [1074, 428], [1108, 442], [1144, 432], [1180, 446], [1216, 430], [1252, 444], [1280, 436]];

var shoreTop = [[0, 452], [36, 444], [76, 434], [108, 444], [146, 430], [178, 442], [214, 450],
  [250, 438], [286, 448], [322, 438], [356, 450], [392, 440], [430, 450], [468, 436], [502, 448],
  [540, 440], [576, 450], [616, 442], [654, 450], [692, 436], [726, 448], [762, 442], [800, 450],
  [836, 440], [872, 450], [910, 434], [944, 446], [982, 438], [1018, 450], [1054, 440], [1090, 450],
  [1126, 438], [1162, 446], [1200, 432], [1232, 444], [1262, 450], [1280, 444]];

/* 12 - far range */
var far = layer('12 Mountains Far');
poly(far, farTop.concat([[1280, 452], [0, 452]]), '#33456c');
cap(far, 162, 362, 30, 26, '#aebcd9');
cap(far, 282, 350, 38, 34, '#aebcd9');
cap(far, 430, 374, 32, 26, '#aebcd9');
cap(far, 600, 412, 22, 18, '#9fb0d0');
cap(far, 712, 376, 34, 30, '#aebcd9');
cap(far, 880, 380, 30, 26, '#aebcd9');
cap(far, 1050, 368, 40, 34, '#aebcd9');
cap(far, 1134, 384, 30, 26, '#aebcd9');
cap(far, 1240, 412, 22, 18, '#9fb0d0');

/* 13 - mid range */
var mid = layer('13 Mountains Mid');
poly(mid, midTop.concat([[1280, 452], [0, 452]]), '#243357');
cap(mid, 126, 392, 26, 22, '#94a6c9');
cap(mid, 262, 386, 32, 26, '#94a6c9');
cap(mid, 426, 402, 26, 22, '#94a6c9');
cap(mid, 528, 398, 30, 26, '#94a6c9');
cap(mid, 700, 408, 26, 20, '#94a6c9');
cap(mid, 806, 398, 32, 26, '#94a6c9');
cap(mid, 974, 406, 26, 22, '#94a6c9');
cap(mid, 1080, 396, 32, 26, '#94a6c9');
cap(mid, 1246, 408, 24, 20, '#94a6c9');

/* 14 - near range */
var near = layer('14 Mountains Near');
poly(near, nearTop.concat([[1280, 452], [0, 452]]), '#16243f');
cap(near, 130, 414, 26, 20, '#7b8fb5');
cap(near, 518, 422, 26, 18, '#7b8fb5');
cap(near, 692, 426, 24, 18, '#7b8fb5');
cap(near, 902, 422, 26, 20, '#7b8fb5');
cap(near, 1074, 428, 24, 16, '#7b8fb5');
cap(near, 1216, 430, 22, 16, '#7b8fb5');

/* 15 - dark shore ridge */
var shore = layer('15 Mountains Shore');
poly(shore, shoreTop.concat([[1280, 452], [0, 452]]), '#0b1730');
cap(shore, 146, 430, 22, 16, '#4e638a');
cap(shore, 468, 436, 20, 14, '#4e638a');
cap(shore, 692, 436, 20, 14, '#4e638a');
cap(shore, 910, 434, 22, 16, '#4e638a');
cap(shore, 1200, 432, 24, 16, '#4e638a');

/* 16 - misty valleys between the ranges */
var valleyMist = layer('16 Valley Mist');
ellipse(valleyMist, 300, 430, 300, 9, '#5a7d96');
ellipse(valleyMist, 900, 438, 330, 8, '#587b95');
ellipse(valleyMist, 560, 446, 420, 7, '#5d8299');
ellipse(valleyMist, 1140, 446, 200, 6, '#5a7e97');
ellipse(valleyMist, 690, 438, 390, 6, '#4e728c');
ellipse(valleyMist, 170, 441, 180, 5, '#557b94');
try { valleyMist.applyGaussianBlur(9); } catch (e) {}
valleyMist.opacity = 36;

/* ================================================================== */
/*  the fjord                                                          */
/* ================================================================== */

/* 17 - water gradient with a thin bright horizon */
var water = layer('17 Fjord Water');
var waterStops = [
  [452, '#12394d'], [466, '#0f3045'], [488, '#0c2a3e'], [520, '#0a2336'],
  [560, '#081d2f'], [610, '#071829'], [670, '#061421'], [730, '#050f1c'], [800, '#040b16']
];
for (var y = 452; y < 800; y += 4) {
  rect(water, 0, y, W, Math.min(4, 800 - y), gradColor(waterStops, y + 2));
}
rect(water, 0, 452, W, 1, '#2d5868');

function mirror(pts, baseY, k) {
  var out = [];
  for (var i = 0; i < pts.length; i++) out.push([pts[i][0], baseY + (baseY - pts[i][1]) * k]);
  out.push([W, baseY]);
  out.push([0, baseY]);
  return out;
}

/* 18 - inverted mountain silhouettes, cut by ripples */
var mref = layer('18 Mountain Reflections');
poly(mref, mirror(midTop, 452, 0.55), '#0d273c');
poly(mref, mirror(nearTop, 452, 0.60), '#091b2e');
poly(mref, mirror(shoreTop, 452, 0.68), '#06131f');
for (var i = 0; i < 24; i++) {
  var yy = 454 + hash(i * 3.3 + 7.1) * 36;
  var xx = hash(i * 1.9 + 2.2) * W;
  var ww = 30 + hash(i * 5.1 + 4.4) * 160;
  rect(mref, xx, yy, ww, 1 + (i % 2), gradColor(waterStops, yy));
}

/* 19 - aurora light smeared down the water in broken columns */
var arefl = layer('19 Aurora Reflections');
poly(arefl, [[130, 454], [650, 454], [600, 600], [220, 600]], '#1b6067');
ellipse(arefl, 400, 510, 260, 60, '#1f6f70');
ellipse(arefl, 760, 520, 190, 50, '#1a5c66');
try { arefl.applyGaussianBlur(26); } catch (e) {}
var reflCols = ['#2b8f83', '#36a892', '#45c09f', '#58dab0', '#6fe8bb', '#338c8a', '#246f78'];
for (var x = 110; x < 990; x += 18) {
  var ii = Math.floor(x / 18);
  var tt = (x - 110) / 880;
  var energy = 0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, tt * 1.12));
  var cnt = 2 + Math.floor(hash(ii * 1.7 + 0.4) * 5 * energy);
  var y0 = 456 + hash(ii * 2.3 + 5.9) * 10;
  for (var k = 0; k < cnt; k++) {
    var yy = y0 + k * (9 + hash(ii * 1.1 + k * 4.7) * 10);
    if (yy > 665) break;
    var ww = 5 + hash(ii * 3.1 + k * 2.3) * 22;
    var xx = x + (hash(ii * 7.3 + k * 5.1) - 0.5) * 12 - ww / 2;
    var hh = 1.5 + hash(ii * 1.9 + k * 3.7) * 2.5;
    var cc = reflCols[Math.floor(hash(ii * 2.7 + k * 1.3) * reflCols.length)];
    rect(arefl, xx, yy, ww, hh, cc);
  }
}
/* a brighter core lane just under the green ribbon */
for (var i = 0; i < 16; i++) {
  var xx = 150 + i * 31 + hash(i * 2.4 + 0.8) * 14;
  var yy = 458 + hash(i * 1.7 + 4.4) * 30;
  rect(arefl, xx, yy, 14 + hash(i * 3.3 + 2.6) * 26, 2,
    (i % 2 === 0 ? '#7aefc2' : '#5cd9ae'));
}
arefl.opacity = 68;

/* 20 - moon reflection column */
var mrefl = layer('20 Moon Reflection');
ellipse(mrefl, 335, 540, 64, 130, '#1c4354');
try { mrefl.applyGaussianBlur(18); } catch (e) {}
var mWidths = [94, 62, 80, 48, 68, 42, 60, 36, 52, 32, 46, 30, 40, 26, 34, 24, 30, 20, 26, 18,
  22, 16, 20, 14, 18, 12, 16, 12, 12, 10, 10, 8, 8, 6];
var mCols = ['#f5efd4', '#e9e4c9', '#d8d6bd', '#c7c9b2', '#b4b9a8', '#a0aa9f', '#8f9b97', '#7f8d8f', '#71828a'];
for (var i = 0; i < mWidths.length; i++) {
  var yy = 456 + i * 6.4;
  var ww = mWidths[i];
  var off = (i % 2 === 0) ? -3 : 3;
  var ci = Math.min(mCols.length - 1, Math.floor(i * mCols.length / mWidths.length));
  rect(mrefl, 335 - ww / 2 + off, yy, ww, 2.2, mCols[ci]);
  rect(mrefl, 335 - ww * 0.3 + off, yy + 2.4, ww * 0.6, 1.4, mCols[Math.min(mCols.length - 1, ci + 1)]);
}
for (var i = 0; i < 16; i++) {
  var yy = 460 + hash(i * 3.3 + 1.1) * 190;
  var xx = 335 + (hash(i * 7.1 + 2.2) - 0.5) * 78;
  circle(mrefl, xx, yy, 1 + hash(i * 2.1 + 3.3) * 1.4, '#d8d5bd');
}

/* 21 - thin water ripples and glints */
var ripples = layer('21 Water Ripples');
var rippleCols = ['#1c4257', '#173b50', '#2b5365', '#0e2c41', '#21495d'];
for (var i = 0; i < 80; i++) {
  var yy = 455 + hash(i * 4.3 + 2.7) * 300;
  var xx = hash(i * 1.7 + 3.9) * W;
  var ww = 14 + hash(i * 3.1 + 8.6) * 120;
  rect(ripples, xx, yy, ww, 1, rippleCols[i % rippleCols.length]);
  if (i % 5 === 0) rect(ripples, xx + 20, yy + 2, ww * 0.5, 1, '#0c283c');
}
ripples.opacity = 70;

/* ================================================================== */
/*  right headland, observatory and dock                               */
/* ================================================================== */

var headTop = [[1280, 494], [1230, 498], [1180, 506], [1130, 514], [1090, 520], [1050, 528],
  [1010, 534], [970, 540], [935, 548], [905, 557], [885, 566]];
var headBot = [[900, 574], [940, 579], [990, 585], [1050, 592], [1110, 600], [1170, 607],
  [1230, 611], [1280, 615]];
var headTopAsc = headTop.slice().reverse();

/* 22 - headland with a snow rim */
var headland = layer('22 Observatory Headland');
poly(headland, headTop.concat(headBot), '#0b1a2a');
var rim = [];
for (var i = 0; i < headTop.length; i++) rim.push([headTop[i][0], headTop[i][1] - 1]);
for (var i = headTop.length - 1; i >= 0; i--) rim.push([headTop[i][0], headTop[i][1] + 5]);
poly(headland, rim, '#223b50');
ellipse(headland, 1200, 505, 44, 4, '#2a455b');
ellipse(headland, 1100, 520, 34, 4, '#274056');
ellipse(headland, 970, 543, 26, 3, '#213b50');

/* 23 - warm window glow (blurred, sits beneath the crisp building) */
var oglow = layer('23 Observatory Glow');
circle(oglow, 1022, 513, 32, '#6a4526');
circle(oglow, 1022, 513, 20, '#a06b34');
circle(oglow, 1022, 513, 11, '#d79a4b');
try { oglow.applyGaussianBlur(8); } catch (e) {}
oglow.opacity = 65;

/* 24 - the observatory */
var obs = layer('24 Observatory');
rect(obs, 1006, 501, 58, 29, '#122e44');
rect(obs, 1002, 527, 66, 4, '#0c2132');
rect(obs, 1064, 514, 14, 16, '#102a3e');
poly(obs, [[1062, 514], [1071, 508], [1080, 514]], '#0c2030');
rect(obs, 1000, 499, 70, 4, '#2a4e68');

/* dome: half ellipse built from points, then a lit arc + slit */
var domePts = [];
for (var i = 0; i <= 26; i++) {
  var a = Math.PI + i * Math.PI / 26;
  domePts.push([1035 + Math.cos(a) * 34, 501 + Math.sin(a) * 30]);
}
poly(obs, domePts, '#1c3f5a');
var arcPts = [];
for (var i = 0; i <= 16; i++) {
  var a = Math.PI * 1.08 + i * Math.PI * 0.54 / 16;
  arcPts.push([1035 + Math.cos(a) * 34, 501 + Math.sin(a) * 30]);
}
for (var i = 16; i >= 0; i--) {
  var a = Math.PI * 1.08 + i * Math.PI * 0.54 / 16;
  arcPts.push([1035 + Math.cos(a) * 27, 501 + Math.sin(a) * 23]);
}
poly(obs, arcPts, '#3b6684');
var snowPts = [];
for (var i = 0; i <= 12; i++) {
  var a = Math.PI * 1.18 + i * Math.PI * 0.36 / 12;
  snowPts.push([1035 + Math.cos(a) * 34, 501 + Math.sin(a) * 30]);
}
for (var i = 12; i >= 0; i--) {
  var a = Math.PI * 1.18 + i * Math.PI * 0.36 / 12;
  snowPts.push([1035 + Math.cos(a) * 29, 501 + Math.sin(a) * 25]);
}
poly(obs, snowPts, '#6f90a6');
rect(obs, 1032.5, 470, 5, 31, '#06121e');
poly(obs, [[1034, 475], [1050, 457], [1054, 461], [1038, 479]], '#0b1e2f');
poly(obs, [[1035, 473], [1049, 458], [1050, 459], [1036, 474]], '#4c6f88');
rect(obs, 1034, 467, 2, 5, '#0b1e2f');

/* amber window - the single strong warm accent */
rect(obs, 1013, 504, 18, 22, '#2b1c0e');
circle(obs, 1022, 505, 8, '#ffc86c');
rect(obs, 1014, 505, 16, 20, '#ffc86c');
rect(obs, 1016, 508, 12, 14, '#ffe1a2');
rect(obs, 1021.3, 505, 1.4, 20, '#4b3318');
rect(obs, 1014, 515, 16, 1.3, '#4b3318');

/* door + step */
rect(obs, 1050, 512, 9, 18, '#071622');
rect(obs, 1048, 529, 13, 2, '#0a1a28');

/* 25 - snow path, dock, lantern and the warm light on the water */
var dock = layer('25 Dock, Path and Light');
poly(dock, [[928, 549], [960, 542], [992, 536], [1014, 531], [1014, 536], [990, 542], [958, 549], [930, 555]], '#38536b');
poly(dock, [[935, 550], [962, 544], [990, 539], [1005, 535], [1005, 537], [988, 541], [960, 547], [936, 553]], '#53708a');
rect(dock, 798, 554, 112, 5, '#0a1420');
rect(dock, 798, 554, 112, 1.5, '#30485e');
rect(dock, 798, 559, 112, 1, '#050c14');
var posts = [804, 832, 860, 888, 903];
for (var i = 0; i < posts.length; i++) rect(dock, posts[i], 559, 3, 17, '#060f19');
rect(dock, 800, 538, 2, 17, '#0a1520');
circle(dock, 801, 536, 4.5, '#8a5b2c');
circle(dock, 801, 536, 2.2, '#ffd78a');

var warmRows = [[593, 30], [600, 16], [608, 24], [617, 14], [626, 18], [636, 12], [647, 10], [658, 8], [669, 6]];
for (var i = 0; i < warmRows.length; i++) {
  var ww = warmRows[i][1];
  rect(dock, 1022 - ww / 2 + (i % 2 === 0 ? -2 : 2), warmRows[i][0], ww, 2,
    ['#d29a59', '#b17c44', '#8f6337', '#6f4c2c', '#543a23'][Math.min(4, Math.floor(i / 2))]);
}

/* ================================================================== */
/*  shore, pines, snow, birds                                          */
/* ================================================================== */

/* 26 - low mist over the water */
var lakeMist = layer('26 Lake Mist');
ellipse(lakeMist, 520, 474, 540, 7, '#527086');
ellipse(lakeMist, 280, 494, 280, 6, '#43627a');
ellipse(lakeMist, 820, 522, 300, 8, '#43627a');
ellipse(lakeMist, 420, 610, 380, 12, '#3d5d74');
ellipse(lakeMist, 880, 640, 250, 8, '#3a5a70');
ellipse(lakeMist, 640, 668, 520, 10, '#35566e');
ellipse(lakeMist, 220, 560, 220, 6, '#3c5d75');
try { lakeMist.applyGaussianBlur(10); } catch (e) {}
lakeMist.opacity = 34;

/* 27 - small pines on the headland */
var shorePines = layer('27 Shore Pines');
var shoreSpecs = [[952, 547, 32, 20], [976, 542, 38, 24], [997, 538, 30, 20], [1105, 520, 34, 22],
  [1127, 517, 42, 26], [1151, 514, 36, 24], [1175, 510, 46, 30], [1199, 506, 40, 26],
  [1224, 502, 50, 32], [1250, 499, 40, 26], [1272, 497, 46, 28]];
for (var i = 0; i < shoreSpecs.length; i++) {
  pine(shorePines, shoreSpecs[i][0], shoreSpecs[i][1], shoreSpecs[i][2], shoreSpecs[i][3], '#06141f');
}

/* the foreground snow bank's top edge (also anchors the midground pines) */
var snowTop = [[0, 700], [40, 692], [90, 686], [140, 690], [190, 700], [240, 706], [300, 700],
  [350, 690], [400, 684], [450, 690], [500, 700], [560, 706], [620, 700], [680, 692], [740, 696],
  [800, 704], [850, 710], [900, 704], [950, 694], [1000, 696], [1050, 704], [1100, 708],
  [1160, 700], [1220, 692], [1280, 696]];

/* 28 - midground pine forest, leaving lanes for moon / window reflections */
var midPines = layer('28 Pines Midground');
for (var i = 0; i < 42; i++) {
  var px = 10 + i * 30 + hash(i * 3.7 + 1.3) * 16;
  if (px > 250 && px < 430) continue;
  if (px > 995 && px < 1085) continue;
  var bh = 46 + hash(i * 7.7 + 2.2) * 105;
  var bw = bh * 0.40 + 10;
  var by = curveY(px, snowTop) + 16 + hash(i * 1.9 + 4.4) * 16;
  pine(midPines, px, by, bh, bw, (i % 3 === 0 ? '#051521' : '#04111c'));
}

/* 29 - foreground snow bank */
var snow = layer('29 Foreground Snow');
poly(snow, snowTop.concat([[W, 800], [0, 800]]), '#0c1e30');
poly(snow, snowTop.concat(offsetPts(snowTop, 14).reverse()), '#203b52');
poly(snow, snowTop.concat(offsetPts(snowTop, 5).reverse()), '#2f4e68');
poly(snow, offsetPts(snowTop, 16).concat(offsetPts(snowTop, 42).reverse()), '#173149');
poly(snow, offsetPts(snowTop, 44).concat(offsetPts(snowTop, 92).reverse()), '#11273b');
poly(snow, offsetPts(snowTop, 94).concat([[W, 800], [0, 800]]), '#0a1929');
ellipse(snow, 180, 744, 96, 9, '#24425b');
ellipse(snow, 520, 760, 120, 10, '#1f3b52');
ellipse(snow, 820, 746, 100, 8, '#223f56');
ellipse(snow, 1150, 742, 110, 9, '#244159');

/* 30 - snow glints on shore and headland */
var glints = layer('30 Snow Glints');
for (var i = 0; i < 42; i++) {
  var gx = 24 + i * 30 + hash(i * 2.2 + 0.4) * 18;
  var gy = curveY(gx, snowTop) + 2 + hash(i * 3.1 + 1.2) * 18;
  var gw = 14 + hash(i * 4.2 + 2.4) * 58;
  rect(glints, gx, gy, gw, 1.3, (i % 3 === 0 ? '#6688a3' : '#45657f'));
  if (i % 4 === 0) rect(glints, gx + 8, gy + 4, gw * 0.55, 1, '#87a7be');
}
for (var i = 0; i < 12; i++) {
  var gx = 900 + i * 31;
  var gy = curveY(gx, headTopAsc) + 2 + hash(i * 2.1 + 0.3) * 3;
  rect(glints, gx, gy, 12 + hash(i * 3.1 + 0.8) * 22, 1.2, '#5f7f99');
}

/* 31 - big framing pines, left */
var frontLeft = layer('31 Pines Front Left');
pine(frontLeft, 46, 830, 560, 190, '#03101a', '#2a4257');
pine(frontLeft, 132, 818, 450, 160, '#04131d', '#2a4257');
pine(frontLeft, 212, 812, 350, 132, '#04121c', '#273e52');
pine(frontLeft, 16, 808, 390, 140, '#030f19', '#263d51');

/* 32 - big framing pines, right */
var frontRight = layer('32 Pines Front Right');
pine(frontRight, 1238, 830, 540, 185, '#03101a', '#2a4257');
pine(frontRight, 1168, 820, 420, 155, '#04131d', '#2a4257');
pine(frontRight, 1124, 810, 300, 120, '#04121c', '#273e52');
pine(frontRight, 1274, 812, 420, 150, '#030f19', '#263d51');

/* 33 - flying birds for scale */
var birds = layer('33 Flying Birds');
function bird(l, x, y, s, hex) {
  poly(l, [[x, y], [x - s * 0.9, y - s * 0.55], [x - s * 1.9, y - s * 0.35], [x - s * 0.95, y - s * 0.05],
    [x, y + s * 0.25], [x + s * 0.95, y - s * 0.05], [x + s * 1.9, y - s * 0.35], [x + s * 0.9, y - s * 0.55]], hex);
}
bird(birds, 610, 250, 11, '#081828');
bird(birds, 640, 238, 8, '#0b1e2e');
bird(birds, 585, 262, 7, '#0c2132');
bird(birds, 560, 236, 6, '#0a1c2c');
bird(birds, 668, 258, 6, '#0a1c2c');
bird(birds, 690, 240, 5, '#102435');
bird(birds, 612, 222, 5, '#0a1c2c');

/* keep the document active, select the moon layer, fit the artboard */
doc.activeLayer = moon;
try { app.UI.fitTheArea(); } catch (e) {}
