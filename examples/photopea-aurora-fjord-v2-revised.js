/*
 * DeepWeb — Aurora Fjord Nocturne (v2, revised)
 * A fresh, prompt-driven interpretation of the Arctic fjord painting brief,
 * authored independently for the DeepWeb Photopea demo. It does not reuse
 * the composition of the earlier Aurora Fjord script.
 *
 * REVISION after the first Photopea render: the sky came out almost white.
 * Root cause: the `scaled()` helper returned closures, and Photopea mis-
 * evaluated those function values (whole-layer fills). Nested bands are now
 * scaled numerically inside ribbonPts() with a plain numeric k factor.
 * On top of that fix this pass keeps the aurora local: the ribbons taper out
 * toward the right edge, the airglow band is shorter and softer, the bright
 * hem is dimmer, fewer curtain rays are drawn, the night sky is a deep
 * indigo/navy, and the water, reflections and banks have deeper contrast.
 *
 * Scene: a high vantage looking straight down a widening fjord at night.
 * A pale moon hangs just right of centre above the far water; layered
 * violet, teal and green aurora ribbons sweep diagonally down from the
 * upper-left across the sky. Four ranges of snow-capped mountains recede
 * toward the horizon. The fjord's V-shaped water mirrors the moon, the
 * aurora and the far ranges; its dark banks carry snow rims, pine woods,
 * a small domed observatory with one amber window, a dock with a tiny
 * lantern, and large pines framing both bottom corners.
 *
 * Run through Photopea's URL scripting API (Photoshop-compatible):
 *   https://www.photopea.com#<encodeURIComponent(JSON.stringify({script}))>
 * Only app.documents.add / artLayers.add / SolidColor / selection.select /
 * selection.fill and Gaussian blur are used. No imported images, no
 * Math.random(): every mark comes from fixed coordinates or the fixed
 * hash() below. No async/await. Each // STAGE / // END STAGE block is
 * self-contained and safe to truncate at.
 */

var W = 1280;
var H = 800;
var HORIZON = 432;
var doc = app.documents.add(W, H, 72, 'DeepWeb Aurora Fjord Nocturne', NewDocumentMode.RGB, DocumentFill.WHITE);

/* ================================================================== */
/*  helpers                                                           */
/* ================================================================== */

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

function clamp(v, a, b) {
  return v < a ? a : (v > b ? b : v);
}

function poly(l, pts, hex) {
  var q = [];
  for (var i = 0; i < pts.length; i++) {
    q.push([
      Math.round(clamp(pts[i][0], 0, W)),
      Math.round(clamp(pts[i][1], 0, H))
    ]);
  }
  /* a degenerate selection (zero area) can make Photopea fill the whole layer */
  var area = 0;
  for (var i = 0; i < q.length; i++) {
    var a = q[i];
    var b = q[(i + 1) % q.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  if (q.length < 3 || area === 0) return;
  doc.activeLayer = l;
  doc.selection.select(q, SelectionType.REPLACE, 0, true);
  doc.selection.fill(col(hex));
  doc.selection.deselect();
}

function rect(l, x, y, w, h, hex) {
  poly(l, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], hex);
}

function ellipse(l, cx, cy, rx, ry, hex, n) {
  if (n === undefined) n = 40;
  var pts = [];
  for (var i = 0; i < n; i++) {
    var a = i * Math.PI * 2 / n;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  poly(l, pts, hex);
}

function circle(l, cx, cy, r, hex) {
  ellipse(l, cx, cy, r, r, hex, 44);
}

function dot(l, cx, cy, r, hex) {
  var n = r < 1.6 ? 8 : 12;
  var pts = [];
  for (var i = 0; i < n; i++) {
    var a = i * Math.PI * 2 / n;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  poly(l, pts, hex);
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
  var v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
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

/* smooth vertical curve through x-sorted [x, y] control points */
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

/* Catmull-Rom sampling of a polyline of [x, y] points */
function crSample(pts, per) {
  var out = [];
  var n = pts.length;
  for (var i = 0; i < n - 1; i++) {
    var p0 = pts[Math.max(0, i - 1)];
    var p1 = pts[i];
    var p2 = pts[i + 1];
    var p3 = pts[Math.min(n - 1, i + 2)];
    for (var j = 0; j < per; j++) {
      var t = j / per;
      var t2 = t * t;
      var t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
      ]);
    }
  }
  out.push(pts[n - 1]);
  return out;
}

/* x of a y-ascending shoreline at height y */
function edgeX(pts, y) {
  if (y <= pts[0][1]) return pts[0][0];
  for (var i = 0; i < pts.length - 1; i++) {
    if (y <= pts[i + 1][1]) {
      var t = (y - pts[i][1]) / (pts[i + 1][1] - pts[i][1]);
      return pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t;
    }
  }
  return pts[pts.length - 1][0];
}

/* [left, right] x-extent of the fjord water at height y */
function spanAt(y) {
  return [edgeX(leftEdge, y), edgeX(rightEdge, y)];
}

/* a curved ribbon polygon: top edge (y - topW) and lower edge (y + botW).
   topW / botW may be numbers or functions of t (0..1 across x0..x1).
   k is a plain numeric width multiplier (no closures: Photopea mis-handles
   function values returned from helper functions, so bands are scaled here). */
function ribbonPts(pts, topW, botW, x0, x1, step, k) {
  if (k === undefined) k = 1;
  var top = [];
  var bot = [];
  var total = pts[pts.length - 1][0] - pts[0][0];
  for (var x = x0; x <= x1; x += step) {
    var t = (x - pts[0][0]) / total;
    var y = curveY(x, pts);
    var w1 = ((typeof topW === 'number') ? topW : topW(t)) * k;
    var w2 = ((typeof botW === 'number') ? botW : botW(t)) * k;
    top.push([x, y - w1]);
    bot.push([x, y + w2]);
  }
  var tl = (x1 - pts[0][0]) / total;
  var yl = curveY(x1, pts);
  var wl1 = ((typeof topW === 'number') ? topW : topW(tl)) * k;
  var wl2 = ((typeof botW === 'number') ? botW : botW(tl)) * k;
  top.push([x1, yl - wl1]);
  bot.push([x1, yl + wl2]);
  bot.reverse();
  return top.concat(bot);
}

function band(l, pts, topW, botW, x0, x1, hex, step, k) {
  poly(l, ribbonPts(pts, topW, botW, x0, x1, step, k), hex);
}

/* nested, numerically scaled ribbons = a glowing cross-section for the aurora */
function layeredBand(l, pts, topW, botW, x0, x1, cols, scales, step) {
  for (var i = 0; i < cols.length; i++) {
    band(l, pts, topW, botW, x0, x1, cols[i], step, scales[i]);
  }
}

/* mirror a skyline about baseY, squeezed by k */
function mirrorPts(pts, baseY, k) {
  var out = [];
  for (var i = 0; i < pts.length; i++) out.push([pts[i][0], baseY + (baseY - pts[i][1]) * k]);
  return out;
}

/* snow cap + shadow facet hanging from one summit */
function peak(l, x, y, w, h, snowHex, shadeHex) {
  poly(l, [[x, y], [x + w * 0.55, y + h], [x + w * 0.18, y + h * 0.74], [x + w * 0.30, y + h * 0.50]], shadeHex);
  poly(l, [[x, y], [x + w * 0.16, y + h * 0.34], [x + w * 0.34, y + h * 0.50], [x + w * 0.22, y + h * 0.66],
    [x + w * 0.44, y + h * 0.86], [x + w * 0.08, y + h * 0.72], [x - w * 0.10, y + h * 0.90],
    [x - w * 0.26, y + h * 0.62], [x - w * 0.42, y + h * 0.50], [x - w * 0.20, y + h * 0.30]], snowHex);
}

/* curved strip following an ellipse arc: for the dome's lit rim */
function arcBand(l, cx, cy, rx, ry, a0, a1, w, hex) {
  var n = 14;
  var pts = [];
  for (var i = 0; i <= n; i++) {
    var a = a0 + (a1 - a0) * i / n;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  for (var i = n; i >= 0; i--) {
    var a2 = a0 + (a1 - a0) * i / n;
    pts.push([cx + Math.cos(a2) * (rx - w), cy + Math.sin(a2) * (ry - w)]);
  }
  poly(l, pts, hex);
}

/* a horizontal rim strip following a skyline, `thick` pixels deep */
function rim(l, top, thick, hex) {
  var pts = top.slice();
  for (var i = top.length - 1; i >= 0; i--) pts.push([top[i][0], top[i][1] + thick]);
  poly(l, pts, hex);
}

/* tiered, jagged conifer silhouette (w = full base width) */
function pine(l, x, baseY, h, w, hex, snowHex, seed) {
  var tiers = 5 + Math.floor(h / 150);
  rect(l, x - w * 0.035, baseY - h * 0.18, w * 0.07, h * 0.18, hex);
  for (var k = 0; k < tiers; k++) {
    var f = k / (tiers - 1);
    var top = baseY - h + f * h * 0.76;
    var th = h * (0.30 - 0.08 * f);
    var hw = w * (0.10 + 0.40 * f) * (0.92 + 0.16 * hash(seed * 1.7 + k * 3.1));
    var mid = top + th * 0.50;
    var low = top + th * 0.78;
    poly(l, [
      [x, top],
      [x + hw * 0.40, mid], [x + hw * 0.25, mid + th * 0.03],
      [x + hw * 0.74, low], [x + hw * 0.55, low + th * 0.02],
      [x + hw, top + th],
      [x + hw * 0.42, top + th * 0.90], [x + hw * 0.16, top + th * 0.98],
      [x, top + th * 0.92],
      [x - hw * 0.16, top + th * 0.98], [x - hw * 0.42, top + th * 0.90],
      [x - hw, top + th],
      [x - hw * 0.55, low + th * 0.02], [x - hw * 0.74, low],
      [x - hw * 0.25, mid + th * 0.03], [x - hw * 0.40, mid]
    ], hex);
    if (snowHex && k < 2) {
      poly(l, [
        [x - hw * 0.06, top + th * 0.12],
        [x - hw * 0.38, mid + th * 0.05],
        [x - hw * 0.20, mid + th * 0.16],
        [x - hw * 0.30, low],
        [x - hw * 0.06, top + th * 0.42]
      ], snowHex);
    }
  }
}

/* two-winged gull silhouette, s = half span */
function bird(l, x, y, s, hex) {
  poly(l, [[x, y + s * 0.22], [x - s * 0.35, y - s * 0.10], [x - s * 0.95, y - s * 0.42],
    [x - s * 1.55, y - s * 0.38], [x - s * 0.85, y - s * 0.14], [x - s * 0.28, y + s * 0.14]], hex);
  poly(l, [[x, y + s * 0.22], [x + s * 0.35, y - s * 0.10], [x + s * 0.95, y - s * 0.42],
    [x + s * 1.55, y - s * 0.38], [x + s * 0.85, y - s * 0.14], [x + s * 0.28, y + s * 0.14]], hex);
  dot(l, x, y + s * 0.12, s * 0.17, hex);
}

/* ================================================================== */
/*  shared scene geometry / palette constants (safe for any stage)    */
/* ================================================================== */

var skyStops = [
  [0, '#02051b'], [40, '#04091f'], [90, '#061028'], [140, '#081832'], [195, '#0a213d'],
  [250, '#0c2a46'], [300, '#0d334e'], [345, '#0e3b55'], [385, '#10455b'], [410, '#114d60'],
  [432, '#125467']
];

var waterStops = [
  [432, '#1a4a5a'], [452, '#153d50'], [480, '#103246'], [520, '#0c283b'], [570, '#091f30'],
  [630, '#071827'], [700, '#05121d'], [760, '#040d17'], [800, '#03080f']
];

var MOON_X = 832;
var MOON_Y = 82;
var MOON_R = 54;

/* aurora centre lines (x-sorted), sweeping from upper-left down to the right */
var g1 = [[-20, 76], [140, 118], [300, 168], [440, 208], [560, 220], [680, 204],
  [800, 218], [930, 252], [1060, 288], [1180, 303], [1300, 298]];
var t1 = [[-20, 215], [150, 262], [320, 308], [480, 342], [630, 354], [790, 348],
  [950, 366], [1090, 392], [1220, 410], [1300, 410]];
var v1 = [[-20, 36], [120, 70], [280, 112], [440, 154], [600, 174], [760, 180],
  [900, 186], [1040, 206], [1180, 216], [1300, 216]];

/* taper the ribbons out toward the right edge so the aurora stays localized */
function taper(t, a) {
  if (t <= a) return 1;
  var u = (t - a) / (1 - a);
  return 1 - 0.85 * u * u;
}
function gTop(t) { return (16 + 10 * Math.sin(Math.PI * t)) * taper(t, 0.74); }
function gBot(t) { return (32 + 24 * Math.sin(Math.PI * t)) * taper(t, 0.74); }
function tTop(t) { return (12 + 9 * Math.sin(Math.PI * t)) * taper(t, 0.70); }
function tBot(t) { return (24 + 20 * Math.sin(Math.PI * t)) * taper(t, 0.70); }
function vTop(t) { return (12 + 8 * Math.sin(Math.PI * t)) * taper(t, 0.78); }
function vBot(t) { return (20 + 16 * Math.sin(Math.PI * t)) * taper(t, 0.78); }

/* four mountain ranges, all closing down onto the horizon line */
var farTop = [[0, 388], [36, 372], [72, 352], [102, 368], [130, 356], [162, 376], [196, 382],
  [232, 362], [262, 342], [292, 364], [322, 378], [352, 364], [386, 384], [420, 366],
  [454, 388], [490, 374], [526, 392], [562, 378], [600, 398], [640, 384], [676, 402],
  [712, 394], [748, 404], [786, 392], [824, 404], [860, 382], [896, 396], [932, 374],
  [966, 392], [1000, 358], [1034, 376], [1068, 344], [1100, 364], [1132, 352],
  [1164, 374], [1198, 360], [1232, 382], [1262, 366], [1280, 372]];

var midFarTop = [[0, 404], [40, 392], [78, 378], [110, 396], [146, 382], [182, 404],
  [220, 390], [256, 408], [296, 392], [332, 410], [368, 396], [404, 412], [442, 398],
  [480, 416], [518, 400], [556, 418], [594, 406], [632, 420], [670, 408], [706, 424],
  [744, 412], [782, 426], [820, 414], [858, 426], [896, 408], [934, 422], [972, 400],
  [1010, 416], [1048, 392], [1086, 410], [1124, 396], [1162, 414], [1200, 398],
  [1238, 416], [1272, 404], [1280, 406]];

/* third range: two side massifs, leaving the fjord's centre open */
var nearLeftTop = [[0, 432], [22, 418], [44, 402], [64, 412], [86, 382], [106, 398],
  [130, 372], [152, 392], [176, 406], [198, 384], [222, 408], [246, 394], [270, 414],
  [296, 400], [320, 416], [344, 404], [368, 420], [392, 406], [416, 422], [440, 412],
  [464, 426], [488, 416], [512, 430], [536, 426], [560, 432], [610, 432]];

var nearRightTop = [[690, 432], [730, 420], [758, 426], [784, 404], [808, 416], [832, 390],
  [856, 406], [880, 378], [902, 396], [926, 382], [950, 402], [974, 388], [996, 410],
  [1020, 398], [1044, 414], [1068, 400], [1092, 416], [1116, 402], [1140, 420],
  [1164, 408], [1188, 424], [1212, 410], [1236, 426], [1260, 414], [1280, 424], [1280, 432]];

/* fjord shoreline: from the narrow tip at the horizon out to the bottom edge */
var leftEdgeCtl = [[652, 432], [612, 446], [570, 462], [526, 482], [482, 506], [440, 534],
  [402, 566], [368, 602], [338, 642], [316, 686], [306, 726], [310, 760], [330, 786], [356, 800]];
var rightEdgeCtl = [[748, 432], [788, 446], [830, 462], [874, 482], [918, 506], [960, 534],
  [998, 566], [1032, 602], [1062, 642], [1084, 686], [1094, 726], [1090, 760], [1070, 786], [1044, 800]];
var leftEdge = crSample(leftEdgeCtl, 6);
var rightEdge = crSample(rightEdgeCtl, 6);

/* fourth range: the dark shore ridges that also form the fjord's banks */
var leftBankTop = [[0, 500], [26, 486], [54, 494], [80, 472], [106, 484], [132, 462],
  [156, 476], [182, 454], [206, 468], [232, 448], [256, 462], [282, 446], [306, 462],
  [332, 448], [356, 464], [382, 450], [406, 466], [432, 454], [458, 470], [484, 458],
  [510, 474], [534, 462], [558, 458], [582, 450], [604, 444], [624, 436], [640, 432], [652, 432]];

var rightBankTop = [[748, 432], [766, 432], [786, 438], [808, 442], [830, 450], [852, 444],
  [876, 456], [902, 450], [926, 462], [952, 454], [976, 466], [1002, 458], [1028, 472],
  [1054, 462], [1080, 474], [1106, 468], [1132, 480], [1158, 472], [1184, 484], [1210, 476],
  [1236, 490], [1260, 480], [1280, 492]];

/* foreground snow slopes in the bottom corners */
var snowLeftTop = [[0, 628], [36, 618], [78, 626], [118, 646], [158, 676], [196, 708],
  [232, 738], [268, 766], [300, 784], [328, 794], [356, 800]];
var snowRightTop = [[1044, 800], [1066, 784], [1084, 762], [1096, 738], [1102, 712],
  [1100, 690], [1094, 668], [1092, 648], [1108, 632], [1134, 622], [1164, 620], [1196, 628],
  [1226, 636], [1254, 630], [1280, 636]];

/* ================================================================== */
/*  STAGE 01 - night sky gradient + horizon airglow                   */
/* ================================================================== */

// STAGE: 01 — Night sky gradient and horizon airglow
var sky = layer('01 Night Sky');
for (var y1 = 0; y1 < HORIZON; y1 += 6) {
  rect(sky, 0, y1, W, Math.min(6, HORIZON - y1), gradColor(skyStops, y1 + 3));
}

var airglow = layer('02 Horizon Airglow');
ellipse(airglow, 640, 438, 560, 34, '#1b5a66');
ellipse(airglow, 240, 436, 330, 22, '#1d4c68');
ellipse(airglow, 1040, 436, 300, 22, '#1b5267');
try { airglow.applyGaussianBlur(22); } catch (e) {}
airglow.opacity = 56;
// END STAGE: 01

// STAGE: 02 — Dense star field, bright stars and sparkles
var stars = layer('03 Star Field');
var starCols = ['#4a5f8f', '#5c76a6', '#6f8cbc', '#86a2ce', '#9ab3d8', '#5a70a0'];
for (var i = 0; i < 320; i++) {
  var sx = 6 + hash(i * 2.17 + 0.31) * (W - 12);
  var sy = 4 + hash(i * 1.73 + 5.07) * 404;
  var dmx = sx - MOON_X;
  var dmy = sy - MOON_Y;
  if (dmx * dmx + dmy * dmy < 92 * 92) continue;
  dot(stars, sx, sy, 0.7 + hash(i * 4.71 + 2.53) * 1.0, starCols[i % starCols.length]);
}

var bright = layer('04 Bright Stars');
var bCols = ['#e9f3ff', '#c8dcff', '#f9fbff', '#b0c9ff', '#dff2ff', '#fff3dd'];
for (var i = 0; i < 46; i++) {
  var sx = 12 + hash(i * 7.13 + 1.77) * (W - 24);
  var sy = 8 + hash(i * 5.47 + 8.31) * 386;
  var dmx = sx - MOON_X;
  var dmy = sy - MOON_Y;
  if (dmx * dmx + dmy * dmy < 108 * 108) continue;
  var sr = 1.15 + hash(i * 3.37 + 6.29) * 1.7;
  diamond(bright, sx, sy, sr * 2.3, '#22395c');
  dot(bright, sx, sy, sr, bCols[i % bCols.length]);
}

var sparkles = layer('05 Star Sparkles');
var sparkList = [[110, 52, 9], [300, 34, 6], [470, 80, 7], [690, 28, 6], [560, 120, 5],
  [935, 40, 7], [1150, 62, 8], [70, 200, 5], [1210, 170, 6], [420, 150, 5], [760, 330, 5],
  [1080, 240, 4], [205, 300, 4], [580, 352, 4], [1240, 330, 4], [900, 355, 4],
  [350, 250, 5], [1010, 110, 4]];
for (var i = 0; i < sparkList.length; i++) {
  sparkle(sparkles, sparkList[i][0], sparkList[i][1], sparkList[i][2], '#eaf4ff');
}
var warmStars = [[150, 110, 2.3], [610, 60, 2.0], [900, 150, 1.9], [1150, 270, 2.2],
  [260, 250, 1.8], [760, 60, 1.6], [980, 340, 1.8]];
for (var i = 0; i < warmStars.length; i++) {
  diamond(sparkles, warmStars[i][0], warmStars[i][1], warmStars[i][2], '#ffe4ae');
}
// END STAGE: 02

// STAGE: 03 — Aurora airglow, violet veil and teal ribbon
var aglow = layer('06 Aurora Airglow');
band(aglow, g1, 52, 82, 0, 1140, '#17615f', 22);
band(aglow, t1, 40, 60, 0, 1100, '#14545f', 22);
band(aglow, v1, 36, 54, 0, 1160, '#2a2568', 22);
try { aglow.applyGaussianBlur(32); } catch (e) {}
aglow.opacity = 40;

var violet = layer('07 Aurora Violet Veil');
layeredBand(violet, v1, vTop, vBot, 0, W,
  ['#221d58', '#2d2770', '#3b3388', '#4d42a3', '#6354c0', '#8070dc', '#9484dd'],
  [1.25, 1.0, 0.78, 0.56, 0.36, 0.2, 0.08], 16);
try { violet.applyGaussianBlur(3); } catch (e) {}
violet.opacity = 84;

var teal = layer('08 Aurora Teal Ribbon');
layeredBand(teal, t1, tTop, tBot, 0, W,
  ['#0a3f50', '#0d5364', '#116a76', '#16858a', '#22a6a2', '#42b9b3', '#86ddd7'],
  [1.22, 1.02, 0.82, 0.62, 0.42, 0.24, 0.1], 16);
try { teal.applyGaussianBlur(2.2); } catch (e) {}
teal.opacity = 90;
// END STAGE: 03

// STAGE: 04 — Green ribbon, bright hem core and hanging curtain rays
var green = layer('09 Aurora Green Ribbon');
layeredBand(green, g1, gTop, gBot, 0, W,
  ['#0b4a4e', '#0f625c', '#157c69', '#1d9979', '#29b58b', '#46d3a2', '#6fe2b5', '#a5f3cf', '#c9fbe3'],
  [1.3, 1.08, 0.88, 0.68, 0.5, 0.34, 0.2, 0.1, 0.035], 14);
try { green.applyGaussianBlur(2.2); } catch (e) {}
green.opacity = 92;

var core = layer('10 Aurora Bright Core');
var gHem = [[10, 150, 34], [180, 300, 38], [330, 440, 44], [470, 560, 40], [590, 690, 34],
  [720, 840, 32], [870, 980, 36], [1000, 1060, 30]];
for (var i = 0; i < gHem.length; i++) {
  band(core, g1, -gHem[i][2], gHem[i][2] + 3, gHem[i][0], gHem[i][1],
    (i % 2 === 0 ? '#e0ffef' : '#b6ffdd'), 12);
}
var tHem = [[70, 220, 30], [320, 470, 34], [540, 660, 36], [720, 860, 32], [950, 1060, 26]];
for (var i = 0; i < tHem.length; i++) {
  band(core, t1, -tHem[i][2], tHem[i][2] + 2.6, tHem[i][0], tHem[i][1],
    (i % 2 === 0 ? '#b8fff7' : '#8ff2ea'), 12);
}
band(core, v1, -24, 26, 520, 600, '#a798f5', 14);
band(core, v1, -26, 28, 900, 980, '#a798f5', 14);
try { core.applyGaussianBlur(0.8); } catch (e) {}
core.opacity = 100;

var rays = layer('11 Aurora Curtain Rays');
var rayCols = ['#1e8d7c', '#26a187', '#2fb594', '#3bc9a0', '#1a7c74', '#4dd6ab'];
for (var i = 0; i < 56; i++) {
  var rx = 14 + i * 17;
  var tt = rx / W;
  var by = curveY(rx, g1) + 22 + hash(i * 1.31 + 0.7) * 16;
  var energy = 0.4 + 0.6 * Math.sin(Math.PI * clamp(tt * 1.04, 0, 1));
  var rlen = (12 + hash(i * 4.7 + 2.1) * 52) * energy;
  var rw = 3 + hash(i * 2.3 + 5.3) * 6;
  poly(rays, [[rx - rw / 2, by], [rx + rw / 2, by], [rx + rw * 0.22, by + rlen], [rx - rw * 0.26, by + rlen]],
    rayCols[i % rayCols.length]);
}
var trayCols = ['#155e6c', '#1b7783', '#238d93', '#2ba3a1', '#166b79'];
for (var i = 0; i < 30; i++) {
  var rx = 40 + i * 30;
  var by = curveY(rx, t1) + 16 + hash(i * 2.11 + 4.3) * 14;
  var rlen = 8 + hash(i * 3.9 + 1.7) * 26;
  var rw = 2.5 + hash(i * 1.7 + 6.1) * 4.5;
  poly(rays, [[rx - rw / 2, by], [rx + rw / 2, by], [rx + rw * 0.2, by + rlen], [rx - rw * 0.2, by + rlen]],
    trayCols[i % trayCols.length]);
}
try { rays.applyGaussianBlur(1.3); } catch (e) {}
rays.opacity = 58;
// END STAGE: 04

// STAGE: 05 — Moon halo, lunar disc and a drifting wisp
var halo = layer('12 Moon Halo');
for (var i = 0; i < 16; i++) {
  var rr = 158 - i * 6.1;
  circle(halo, MOON_X, MOON_Y, rr, mix('#040a20', '#6f96a8', Math.pow(i / 15, 1.7)));
}
try { halo.applyGaussianBlur(5); } catch (e) {}
halo.opacity = 86;

var moon = layer('13 Moon');
circle(moon, MOON_X, MOON_Y, MOON_R, '#c7c7b0');
circle(moon, MOON_X - 1.5, MOON_Y - 2, MOON_R - 2, '#d9d5ba');
circle(moon, MOON_X - 4, MOON_Y - 5, MOON_R - 7, '#e5e0c5');
circle(moon, MOON_X - 8, MOON_Y - 9, MOON_R - 14, '#efead0');
circle(moon, MOON_X - 13, MOON_Y - 14, 30, '#f6f1d9');
arcBand(moon, MOON_X, MOON_Y, MOON_R - 1, MOON_R - 1, Math.PI * 1.02, Math.PI * 1.38, 2.6, '#fbf7e4');
ellipse(moon, MOON_X + 15, MOON_Y + 8, 14, 10, '#d2cfb6');
ellipse(moon, MOON_X - 4, MOON_Y + 22, 10, 7, '#d6d2b9');
ellipse(moon, MOON_X + 22, MOON_Y - 12, 7, 9, '#d8d4bb');
ellipse(moon, MOON_X - 19, MOON_Y + 6, 7, 5, '#dcd8bf');
ellipse(moon, MOON_X + 4, MOON_Y - 22, 6, 4, '#dedac0');
ellipse(moon, MOON_X + 24, MOON_Y + 20, 6, 4, '#d7d3ba');
ellipse(moon, MOON_X - 26, MOON_Y - 8, 5, 4, '#dbd7be');
circle(moon, MOON_X + 19, MOON_Y + 3, 3.6, '#c4c4ae');
circle(moon, MOON_X + 19, MOON_Y + 3, 2.4, '#e9e5cb');
circle(moon, MOON_X - 6, MOON_Y + 14, 2.6, '#c9c8b1');
circle(moon, MOON_X - 6, MOON_Y + 14, 1.6, '#ede9d0');
circle(moon, MOON_X + 6, MOON_Y - 6, 2.2, '#fcf8e4');
circle(moon, MOON_X - 14, MOON_Y - 20, 2.0, '#fbf7e3');
circle(moon, MOON_X + 30, MOON_Y - 4, 1.8, '#e8e4ca');
circle(moon, MOON_X - 30, MOON_Y + 20, 1.8, '#e8e4ca');
circle(moon, MOON_X + 8, MOON_Y + 32, 1.6, '#e3dfc6');

var wisp = layer('14 Moon Cloud Wisp');
ellipse(wisp, MOON_X - 34, MOON_Y + 38, 110, 9, '#2c4c64');
ellipse(wisp, MOON_X + 60, MOON_Y + 48, 80, 6, '#2a4a63');
ellipse(wisp, MOON_X - 96, MOON_Y + 26, 60, 5, '#2a4a62');
try { wisp.applyGaussianBlur(9); } catch (e) {}
wisp.opacity = 40;
// END STAGE: 05

// STAGE: 06 — Far and mid-far mountain ranges with snowcaps
var far = layer('15 Mountains Far');
poly(far, farTop.concat([[W, HORIZON], [0, HORIZON]]), '#3b5278');
peak(far, 72, 352, 40, 40, '#a9bcda', '#32476b');
peak(far, 130, 356, 32, 32, '#a4b8d6', '#32476b');
peak(far, 262, 342, 46, 46, '#aec1de', '#32476b');
peak(far, 386, 384, 28, 26, '#9db2d3', '#32476b');
peak(far, 454, 388, 24, 22, '#9db2d3', '#32476b');
peak(far, 562, 378, 28, 26, '#a4b8d6', '#32476b');
peak(far, 712, 394, 22, 20, '#9db2d3', '#32476b');
peak(far, 824, 404, 20, 18, '#9db2d3', '#32476b');
peak(far, 932, 374, 34, 34, '#a4b8d6', '#32476b');
peak(far, 1000, 358, 42, 42, '#aec1de', '#32476b');
peak(far, 1068, 344, 48, 46, '#aec1de', '#32476b');
peak(far, 1132, 352, 38, 36, '#a9bcda', '#32476b');
peak(far, 1232, 382, 30, 28, '#a4b8d6', '#32476b');

var midfar = layer('16 Mountains Mid-Far');
poly(midfar, midFarTop.concat([[W, HORIZON], [0, HORIZON]]), '#2a3d64');
peak(midfar, 78, 378, 28, 28, '#8ea3c8', '#223356');
peak(midfar, 146, 382, 26, 24, '#8ea3c8', '#223356');
peak(midfar, 256, 408, 20, 18, '#8398be', '#223356');
peak(midfar, 368, 396, 22, 20, '#8ea3c8', '#223356');
peak(midfar, 480, 416, 18, 16, '#8398be', '#223356');
peak(midfar, 594, 406, 22, 18, '#8ea3c8', '#223356');
peak(midfar, 670, 408, 20, 16, '#8398be', '#223356');
peak(midfar, 820, 414, 20, 14, '#8398be', '#223356');
peak(midfar, 896, 408, 24, 18, '#8ea3c8', '#223356');
peak(midfar, 972, 400, 26, 22, '#8ea3c8', '#223356');
peak(midfar, 1048, 392, 32, 28, '#93a8cb', '#223356');
peak(midfar, 1124, 396, 28, 24, '#8ea3c8', '#223356');
peak(midfar, 1200, 398, 28, 24, '#8ea3c8', '#223356');
peak(midfar, 1272, 404, 22, 18, '#8398be', '#223356');
// END STAGE: 06

// STAGE: 07 — Near massifs, valley mist and the fjord water
var near = layer('17 Mountains Near');
poly(near, nearLeftTop.concat([[610, HORIZON], [0, HORIZON]]), '#182b4a');
poly(near, nearRightTop.concat([[W, HORIZON], [690, HORIZON]]), '#182b4a');
peak(near, 86, 382, 24, 26, '#7288b0', '#11203a');
peak(near, 130, 372, 28, 28, '#748ab2', '#11203a');
peak(near, 198, 384, 22, 22, '#6e84ac', '#11203a');
peak(near, 246, 394, 20, 20, '#6e84ac', '#11203a');
peak(near, 296, 400, 20, 18, '#6a80a8', '#11203a');
peak(near, 344, 404, 18, 16, '#6a80a8', '#11203a');
peak(near, 416, 422, 14, 12, '#60779f', '#11203a');
peak(near, 464, 426, 12, 10, '#60779f', '#11203a');
peak(near, 784, 404, 20, 18, '#6e84ac', '#11203a');
peak(near, 832, 390, 24, 24, '#7288b0', '#11203a');
peak(near, 880, 378, 24, 24, '#748ab2', '#11203a');
peak(near, 926, 382, 22, 20, '#7086ae', '#11203a');
peak(near, 974, 388, 22, 20, '#6e84ac', '#11203a');
peak(near, 1020, 398, 20, 18, '#6a80a8', '#11203a');
peak(near, 1068, 400, 18, 16, '#6a80a8', '#11203a');
peak(near, 1116, 402, 18, 16, '#6a80a8', '#11203a');
peak(near, 1164, 408, 16, 14, '#647aa2', '#11203a');
peak(near, 1212, 410, 18, 14, '#647aa2', '#11203a');
peak(near, 1260, 414, 16, 14, '#60779f', '#11203a');

var vm = layer('18 Valley Mist');
ellipse(vm, 640, 422, 420, 8, '#7b9ab1');
ellipse(vm, 300, 422, 300, 8, '#7694ab');
ellipse(vm, 980, 422, 280, 8, '#7896ad');
ellipse(vm, 560, 418, 200, 6, '#8caac0');
ellipse(vm, 800, 420, 180, 6, '#8aa8bf');
try { vm.applyGaussianBlur(11); } catch (e) {}
vm.opacity = 34;

var water = layer('19 Fjord Water');
for (var yy = HORIZON; yy < H; yy += 4) {
  rect(water, 0, yy, W, Math.min(4, H - yy), gradColor(waterStops, yy + 2));
}
rect(water, 0, HORIZON, W, 1.2, '#3d7082');
// END STAGE: 07

// STAGE: 08 — Mountain, aurora and moon reflections, then ripples
var mref = layer('20 Mountain Reflections');
poly(mref, mirrorPts(farTop, HORIZON, 0.55).concat([[W, HORIZON], [0, HORIZON]]), '#0e2a3d');
poly(mref, mirrorPts(midFarTop, HORIZON, 0.62).concat([[W, HORIZON], [0, HORIZON]]), '#0b2233');
for (var i = 0; i < 30; i++) {
  var ry = HORIZON + 3 + hash(i * 3.17 + 2.2) * 44;
  var rx0 = 20 + hash(i * 1.7 + 0.4) * (W - 120);
  var rw = 30 + hash(i * 4.4 + 1.3) * 120;
  rect(mref, rx0, ry, rw, 1.4, gradColor(waterStops, ry));
}
try { mref.applyGaussianBlur(1.2); } catch (e) {}
mref.opacity = 58;

var rglow = layer('21 Aurora Reflection Glow');
ellipse(rglow, 650, 612, 300, 88, '#16545a');
ellipse(rglow, 760, 668, 210, 58, '#175063');
ellipse(rglow, 520, 556, 150, 40, '#18605c');
ellipse(rglow, 430, 650, 120, 42, '#154a5a');
ellipse(rglow, MOON_X, 566, 28, 100, '#6f8f96');
try { rglow.applyGaussianBlur(26); } catch (e) {}
rglow.opacity = 52;

var aglints = layer('22 Aurora Reflection Glints');
var gref = ['#1f7f76', '#279687', '#32ad99', '#45c5ab', '#5edcbc', '#1a6e73', '#2a858f'];
for (var yy = HORIZON + 8; yy < 792; yy += 5.5) {
  var sp = spanAt(yy);
  var ww = sp[1] - sp[0];
  var depth = (yy - HORIZON) / (H - HORIZON);
  var energy = Math.sin(Math.PI * Math.min(1, depth * 1.2 + 0.04));
  var cnt = 2 + Math.floor(hash(yy * 0.37) * 4 * energy);
  for (var k = 0; k < cnt; k++) {
    var u = hash(yy * 1.91 + k * 7.37);
    var gx = sp[0] + ww * (0.1 + 0.8 * u);
    var gw = (10 + hash(yy * 0.73 + k * 3.13) * 56) * (0.4 + 0.6 * energy);
    var gh = 1.2 + hash(yy * 0.29 + k * 2.71) * 1.8;
    var gy = yy + (hash(yy * 0.53 + k * 4.1) - 0.5) * 4;
    rect(aglints, gx, gy, gw, gh, gref[Math.floor(hash(yy * 2.19 + k * 1.53) * gref.length)]);
  }
}
for (var i = 0; i < 34; i++) {
  var gy = 466 + i * 8.6;
  var sp = spanAt(gy);
  var cx = 660 + (hash(i * 2.31 + 0.9) - 0.5) * 220;
  var gw = 14 + hash(i * 3.71 + 1.3) * 44;
  if (sp[1] - sp[0] < gw + 16) continue;
  var gx = Math.max(sp[0] + 8, Math.min(sp[1] - gw - 8, cx - gw / 2));
  rect(aglints, gx, gy, gw, 1.6, (i % 2 === 0 ? '#7df0c4' : '#63dcb7'));
}
aglints.opacity = 78;

var mrefl = layer('23 Moon Reflection');
var mcols = ['#f6f0d7', '#eee8ce', '#e0dcc2', '#c8cbb6', '#aeb6a9', '#95a39f', '#7d9094', '#6c818a'];
for (var i = 0; i < 50; i++) {
  var f = i / 49;
  var my = 462 + f * 278;
  var sp = spanAt(my);
  var half = Math.min(MOON_X - sp[0], sp[1] - MOON_X) - 5;
  if (half <= 3) continue;
  var mw = Math.min(10 + 50 * Math.sin(Math.PI * Math.pow(f, 0.7)), half * 2);
  var jit = (i % 2 === 0 ? -1 : 1) * (1 + hash(i * 3.1 + 0.7) * 3);
  var ci = Math.min(mcols.length - 1, Math.floor(f * mcols.length));
  rect(mrefl, MOON_X - mw / 2 + jit, my, mw, 2.4, mcols[ci]);
  rect(mrefl, MOON_X - mw * 0.26 + jit * 0.5, my + 2.5, mw * 0.52, 1.5, mcols[Math.max(0, ci - 1)]);
}
for (var i = 0; i < 18; i++) {
  var my = 470 + hash(i * 3.3 + 1.1) * 240;
  var sp = spanAt(my);
  var mx = MOON_X + (hash(i * 7.1 + 2.2) - 0.5) * 70;
  if (mx < sp[0] + 4 || mx > sp[1] - 4) continue;
  circle(mrefl, mx, my, 1 + hash(i * 2.1 + 3.3) * 1.3, '#dedcc4');
}
mrefl.opacity = 92;

var ripples = layer('24 Water Ripples');
var rcols = ['#1b4056', '#17394e', '#2a5266', '#0f2c40', '#234a5f'];
for (var i = 0; i < 96; i++) {
  var yy = HORIZON + 5 + hash(i * 4.31 + 2.71) * 350;
  var sp = spanAt(yy);
  var ww = 16 + hash(i * 3.11 + 8.61) * 110;
  var room = sp[1] - sp[0] - ww - 14;
  if (room < 0) continue;
  var xx = sp[0] + 8 + hash(i * 1.73 + 3.91) * room;
  rect(ripples, xx, yy, ww, 1.1, rcols[i % rcols.length]);
  if (i % 4 === 0) rect(ripples, xx + 18, yy + 2.2, ww * 0.55, 1, '#0b2538');
}
for (var yy = HORIZON + 8; yy < 790; yy += 13) {
  var sp = spanAt(yy);
  rect(ripples, sp[0] + 2, yy, 10 + hash(yy * 0.7) * 26, 1.1, '#2f5d70');
  rect(ripples, sp[1] - 10 - hash(yy * 0.9) * 26, yy + 3, 12 + hash(yy * 1.1) * 24, 1.1, '#2a566a');
}
ripples.opacity = 70;
// END STAGE: 08

// STAGE: 09 — Shore ridges, snow rims and low lake mist
var banks = layer('25 Shore Ridges');
poly(banks, leftBankTop.concat(leftEdge.slice(1)).concat([[0, H]]), '#06131f');
poly(banks, rightBankTop.concat([[W, H]]).concat(rightEdge.slice(0, rightEdge.length - 1).reverse()), '#06131f');

/* soft darker/lighter band just under each skyline */
rim(banks, leftBankTop.slice(0, leftBankTop.length - 3), 20, '#0c1f31');
rim(banks, rightBankTop.slice(3), 20, '#0c1f31');

/* snow caps along the ridge skyline */
rim(banks, leftBankTop.slice(0, leftBankTop.length - 1), 6, '#31536f');
rim(banks, leftBankTop.slice(0, leftBankTop.length - 2), 2.5, '#6388a8');
rim(banks, rightBankTop.slice(1), 6, '#31536f');
rim(banks, rightBankTop.slice(2), 2.5, '#6388a8');

/* snow gullies running down from the ridge */
for (var i = 0; i < 16; i++) {
  var gx = 30 + i * 34 + hash(i * 2.1 + 0.4) * 20;
  if (gx > 560) break;
  var gy = curveY(gx, leftBankTop) + 2;
  var gl = 16 + hash(i * 4.2 + 1.7) * 34;
  var gw = 3 + hash(i * 1.3 + 5.1) * 7;
  poly(banks, [[gx - gw / 2, gy], [gx + gw / 2, gy], [gx + gw * 0.15 - 4, gy + gl], [gx - gw * 0.4 - 5, gy + gl]], '#1b3852');
}
for (var i = 0; i < 14; i++) {
  var gx = 800 + i * 34 + hash(i * 1.9 + 2.7) * 18;
  if (gx > 1260) break;
  var gy = curveY(gx, rightBankTop) + 2;
  var gl = 16 + hash(i * 3.8 + 1.1) * 34;
  var gw = 3 + hash(i * 1.7 + 4.3) * 7;
  poly(banks, [[gx - gw / 2, gy], [gx + gw / 2, gy], [gx + gw * 0.15 + 4, gy + gl], [gx - gw * 0.4 + 5, gy + gl]], '#1b3852');
}

/* bright snow strip hugging the waterline */
var stripL = [];
for (var i = 0; i < leftEdge.length; i += 2) stripL.push([leftEdge[i][0] - 2, leftEdge[i][1]]);
for (var i = leftEdge.length - 1; i >= 0; i -= 2) stripL.push([leftEdge[i][0] - 9, leftEdge[i][1] + 1]);
poly(banks, stripL, '#365a78');
var stripR = [];
for (var i = 0; i < rightEdge.length; i += 2) stripR.push([rightEdge[i][0] + 2, rightEdge[i][1]]);
for (var i = rightEdge.length - 1; i >= 0; i -= 2) stripR.push([rightEdge[i][0] + 9, rightEdge[i][1] + 1]);
poly(banks, stripR, '#365a78');

var snowrim = layer('26 Shore Snow');
/* snow drifts and patches resting on the dark ridges */
var drifts = [[90, 486, 34, 4], [190, 470, 40, 4], [300, 466, 36, 4], [420, 470, 32, 4],
  [530, 474, 26, 3], [170, 512, 46, 5], [260, 500, 38, 4], [370, 494, 34, 4],
  [880, 470, 34, 4], [980, 476, 38, 4], [1080, 482, 34, 4], [1190, 490, 36, 4],
  [930, 506, 44, 5], [1030, 500, 40, 4], [1140, 512, 36, 4], [1250, 510, 30, 4]];
for (var i = 0; i < drifts.length; i++) {
  ellipse(snowrim, drifts[i][0], drifts[i][1], drifts[i][2], drifts[i][3], (i % 2 === 0 ? '#3d617f' : '#345674'));
}
/* crisp bright flecks along the ridge line */
for (var i = 0; i < 20; i++) {
  var gx = 26 + i * 28 + hash(i * 2.3 + 0.6) * 16;
  if (gx > 590) break;
  var gy = curveY(gx, leftBankTop) + 1.2;
  rect(snowrim, gx, gy, 10 + hash(i * 3.7 + 1.4) * 22, 1.2, '#7da3c0');
}
for (var i = 0; i < 18; i++) {
  var gx = 800 + i * 26 + hash(i * 1.7 + 2.2) * 14;
  if (gx > 1260) break;
  var gy = curveY(gx, rightBankTop) + 1.2;
  rect(snowrim, gx, gy, 10 + hash(i * 2.9 + 3.3) * 22, 1.2, '#7da3c0');
}

var lm = layer('27 Lake Mist');
ellipse(lm, 700, 446, 140, 6, '#6f91a5');
ellipse(lm, 500, 492, 120, 6, '#5b8098');
ellipse(lm, 940, 512, 150, 7, '#5a7f98');
ellipse(lm, 610, 556, 210, 8, '#4f748c');
ellipse(lm, 800, 602, 200, 8, '#476b83');
ellipse(lm, 540, 660, 180, 9, '#3e6078');
ellipse(lm, 760, 720, 240, 9, '#35566e');
ellipse(lm, 420, 588, 110, 5, '#53788f');
try { lm.applyGaussianBlur(11); } catch (e) {}
lm.opacity = 24;
// END STAGE: 09

// STAGE: 10 — Observatory, amber window glow and dock
var oglow = layer('28 Observatory Glow');
circle(oglow, 318, 548, 38, '#5c3a1c');
circle(oglow, 318, 548, 23, '#8d5a2a');
circle(oglow, 318, 548, 11, '#d09045');
ellipse(oglow, 331, 706, 24, 44, '#5a3c20');
ellipse(oglow, 521, 634, 16, 36, '#4b321c');
try { oglow.applyGaussianBlur(10); } catch (e) {}
oglow.opacity = 62;

var obs = layer('29 Observatory');
/* snow platform */
ellipse(obs, 334, 561, 56, 7, '#2c4b66');
ellipse(obs, 332, 559, 44, 5, '#4d7190');
/* main block, snowy ledge, base shadow */
rect(obs, 300, 536, 64, 24, '#12283c');
rect(obs, 296, 532, 72, 4, '#3a5d79');
rect(obs, 300, 558, 64, 3, '#0a1c2c');
/* annex */
rect(obs, 362, 546, 20, 14, '#0e2235');
rect(obs, 360, 544, 24, 3, '#2d4c66');
/* dome: half ellipse, lit rim, snow arc */
var dome = [];
for (var i = 0; i <= 30; i++) {
  var a = Math.PI + i * Math.PI / 30;
  dome.push([332 + Math.cos(a) * 33, 536 + Math.sin(a) * 30]);
}
poly(obs, dome, '#1c3d58');
arcBand(obs, 332, 536, 31, 28, Math.PI * 1.06, Math.PI * 1.52, 4, '#3f6784');
arcBand(obs, 332, 536, 33, 30, Math.PI * 1.18, Math.PI * 1.44, 2.5, '#7396ae');
/* dome slit and telescope tube */
rect(obs, 329, 502, 6, 22, '#0a1c2c');
poly(obs, [[330, 508], [355, 494], [358, 499], [333, 513]], '#0c2032');
poly(obs, [[330, 508], [355, 494], [356, 496], [331, 510]], '#4b7089');
/* the single warm amber window */
circle(obs, 318, 548, 8, '#ffca6e');
rect(obs, 310, 548, 16, 12, '#ffca6e');
circle(obs, 318, 548, 5, '#ffe4a6');
rect(obs, 312, 548, 12, 9, '#ffe4a6');
rect(obs, 317.2, 540, 1.6, 20, '#3a2812');
rect(obs, 310, 550, 16, 1.4, '#3a2812');
rect(obs, 308, 559, 20, 2, '#7d9db2');
/* door */
rect(obs, 342, 546, 8, 14, '#07141f');
rect(obs, 341, 559, 10, 2, '#0a1a29');

var dock = layer('30 Dock and Path');
/* snowy footpath from the door down the bank */
poly(dock, [[344, 560], [354, 560], [402, 592], [396, 600], [382, 600], [340, 568]], '#3b5e7c');
poly(dock, [[346, 562], [352, 562], [394, 594], [388, 597], [342, 567]], '#5f84a2');
/* dock platform and posts */
poly(dock, [[396, 602], [520, 596], [524, 604], [398, 611]], '#0b1d2b');
poly(dock, [[398, 602], [520, 596], [521, 599], [399, 605]], '#34556d');
var postX = [410, 438, 468, 498, 516];
for (var i = 0; i < postX.length; i++) rect(dock, postX[i], 605, 3, 20, '#061320');
/* lantern post and lamp */
rect(dock, 520, 566, 2.4, 32, '#071522');
circle(dock, 521, 564, 5, '#7d5127');
circle(dock, 521, 564, 2.6, '#ffd58a');
/* lantern reflection */
var lrefl = [[614, 18], [621, 12], [629, 16], [638, 9], [648, 12], [659, 7], [670, 8]];
for (var i = 0; i < lrefl.length; i++) {
  rect(dock, 521 - lrefl[i][1] / 2 + (i % 2 === 0 ? -1.5 : 1.5), lrefl[i][0], lrefl[i][1], 2,
    ['#d29a59', '#b17c44', '#8f6337', '#6f4c2c', '#543a23'][Math.min(4, Math.floor(i / 2))]);
}
/* warm window reflection on the water below the bank */
var wrefl = [[694, 20], [700, 16], [707, 22], [714, 12], [722, 18], [730, 10], [739, 14], [748, 8], [758, 10], [768, 6]];
for (var i = 0; i < wrefl.length; i++) {
  rect(dock, 331 - wrefl[i][1] / 2 + (i % 2 === 0 ? -2 : 2), wrefl[i][0], wrefl[i][1], 2.2,
    ['#e8b06a', '#c68b4c', '#a06f3d', '#7d5831', '#5d4227'][Math.min(4, Math.floor(i / 2))]);
}
// END STAGE: 10

// STAGE: 11 — Shore pines, foreground snow and glints
var shorePines = layer('31 Shore Pines');
for (var i = 0; i < 24; i++) {
  var px = 14 + i * 26 + hash(i * 3.7 + 1.3) * 14;
  if (px > 270 && px < 430) continue;
  if (px > 560) break;
  var by = curveY(px, leftBankTop) + 5;
  var ph = 26 + hash(i * 7.7 + 2.2) * 44;
  pine(shorePines, px, by, ph, ph * 0.44 + 5, '#06141f', '#33506a', i + 1);
}
for (var i = 0; i < 22; i++) {
  var px = 800 + i * 23 + hash(i * 2.3 + 5.1) * 14;
  if (px > 1270) break;
  var by = curveY(px, rightBankTop) + 5;
  var ph = 24 + hash(i * 6.1 + 3.3) * 48;
  pine(shorePines, px, by, ph, ph * 0.44 + 5, '#06141f', '#33506a', i + 31);
}

var snow = layer('32 Foreground Snow');
poly(snow, snowLeftTop.concat([[0, H]]), '#2a4c6b');
poly(snow, snowRightTop.concat([[W, H]]), '#2a4c6b');
rim(snow, snowLeftTop, 16, '#3c6080');
rim(snow, snowLeftTop, 4, '#6e94b2');
rim(snow, snowRightTop.slice().reverse(), 16, '#3c6080');
rim(snow, snowRightTop.slice().reverse(), 4, '#6e94b2');
/* deeper snow falls away into shadow toward the bottom edge */
poly(snow, [[0, 720], [60, 706], [120, 720], [176, 752], [230, 790], [256, 800], [0, 800]], '#12293f');
poly(snow, [[1280, 708], [1230, 700], [1180, 716], [1140, 746], [1110, 780], [1098, 800], [1280, 800]], '#12293f');
ellipse(snow, 84, 700, 50, 7, '#355a78');
ellipse(snow, 150, 750, 42, 7, '#30526f');
ellipse(snow, 250, 790, 44, 6, '#30526f');
ellipse(snow, 302, 770, 30, 5, '#355a78');
ellipse(snow, 1230, 690, 46, 7, '#355a78');
ellipse(snow, 1176, 730, 40, 7, '#30526f');
ellipse(snow, 1090, 760, 30, 6, '#30526f');
ellipse(snow, 1140, 670, 34, 5, '#355a78');

var glints = layer('33 Snow Glints');
for (var i = 0; i < snowLeftTop.length - 1; i++) {
  var p = snowLeftTop[i];
  var q = snowLeftTop[i + 1];
  for (var k = 0; k < 3; k++) {
    var t = (k + 0.5) / 3;
    var gx = p[0] + (q[0] - p[0]) * t;
    var gy = p[1] + (q[1] - p[1]) * t + 4 + hash(i * 3.3 + k * 1.7) * 12;
    rect(glints, gx, gy, 10 + hash(i * 1.9 + k * 2.3) * 22, 1.3, (k % 2 === 0 ? '#7ba1be' : '#547b9a'));
  }
}
for (var i = 0; i < snowRightTop.length - 1; i++) {
  var p = snowRightTop[i];
  var q = snowRightTop[i + 1];
  for (var k = 0; k < 3; k++) {
    var t = (k + 0.5) / 3;
    var gx = p[0] + (q[0] - p[0]) * t;
    var gy = p[1] + (q[1] - p[1]) * t + 4 + hash(i * 2.7 + k * 1.3) * 12;
    rect(glints, gx, gy, 10 + hash(i * 2.1 + k * 2.9) * 22, 1.3, (k % 2 === 0 ? '#7ba1be' : '#547b9a'));
  }
}
for (var i = 0; i < 22; i++) {
  var gx = 20 + hash(i * 1.9 + 0.3) * 290;
  var gy = curveY(gx, snowLeftTop) + 12 + hash(i * 2.7 + 1.1) * 50;
  rect(glints, gx, gy, 8 + hash(i * 3.3 + 0.7) * 20, 1.2, (i % 2 === 0 ? '#86abc7' : '#5b82a1'));
}
for (var i = 0; i < 16; i++) {
  var gx = 1070 + hash(i * 2.3 + 0.9) * 190;
  var gy = curveY(gx, snowRightTop) + 12 + hash(i * 3.1 + 1.7) * 50;
  rect(glints, gx, gy, 8 + hash(i * 1.7 + 0.5) * 20, 1.2, (i % 2 === 0 ? '#86abc7' : '#5b82a1'));
}
// END STAGE: 11

// STAGE: 12 — Framing pines, flying birds and final view
var frontLeft = layer('34 Pines Front Left');
pine(frontLeft, 30, 824, 550, 170, '#031019', '#3f5d75', 101);
pine(frontLeft, 104, 812, 400, 128, '#04131e', '#3f5d75', 102);
pine(frontLeft, 170, 808, 250, 80, '#04121c', '#3b5870', 103);
pine(frontLeft, 2, 806, 360, 120, '#030f18', '#3a566e', 104);

var frontRight = layer('35 Pines Front Right');
pine(frontRight, 1268, 826, 540, 168, '#031019', '#3f5d75', 201);
pine(frontRight, 1210, 814, 400, 126, '#04131e', '#3f5d75', 202);
pine(frontRight, 1162, 808, 250, 76, '#04121c', '#3b5870', 203);
pine(frontRight, 1278, 812, 360, 110, '#030f18', '#3a566e', 204);

var birds = layer('36 Flying Birds');
bird(birds, 604, 262, 10, '#06121e');
bird(birds, 634, 248, 8, '#0a1c2c');
bird(birds, 580, 276, 7, '#0a1c2c');
bird(birds, 556, 248, 6, '#0b1e2e');
bird(birds, 664, 270, 6, '#0b1e2e');
bird(birds, 686, 250, 5, '#102435');
bird(birds, 610, 236, 5, '#0b1e2e');
// END STAGE: 12

/* harmless cleanup: leave a sensible active layer and fit the artboard */
doc.activeLayer = moon;
try { app.UI.fitTheArea(); } catch (e) {}
