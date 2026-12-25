/*
 * DeepWeb Alpine Twilight — a deterministic Photopea painting demo.
 *
 * Run through Photopea's URL API:
 *   https://www.photopea.com#{"script":"<this file, URL-encoded>"}
 *
 * It uses Photopea's Photoshop-compatible scripting model (SolidColor,
 * artLayers, polygon selections, fills). It is not DeepWeb.strokeBatch pressure
 * painting; that native DeepWeb API is not exposed by this plugin's Playwright
 * bridge.
 */
var doc = app.documents.add(1024, 768, 72, 'DeepWeb Alpine Twilight', NewDocumentMode.RGB, DocumentFill.WHITE)

function col(hex) {
  var c = new SolidColor()
  c.rgb.hexValue = hex
  return c
}

function layer(name) {
  var l = doc.artLayers.add()
  l.name = name
  doc.activeLayer = l
  return l
}

function rect(l, x, y, w, h, hex) {
  doc.activeLayer = l
  doc.selection.select([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], SelectionType.REPLACE, 0, true)
  doc.selection.fill(col(hex))
  doc.selection.deselect()
}

function poly(l, pts, hex) {
  doc.activeLayer = l
  doc.selection.select(pts, SelectionType.REPLACE, 0, true)
  doc.selection.fill(col(hex))
  doc.selection.deselect()
}

function circle(l, cx, cy, r, hex) {
  var pts = []
  for (var i = 0; i < 48; i++) {
    var a = i * Math.PI * 2 / 48
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  poly(l, pts, hex)
}

function pine(l, x, baseY, h, w, hex) {
  rect(l, x - w * 0.07, baseY - h * 0.22, w * 0.14, h * 0.22, '#071411')
  poly(l, [[x, baseY - h], [x + w * 0.45, baseY - h * 0.42], [x - w * 0.45, baseY - h * 0.42]], hex)
  poly(l, [[x, baseY - h * 0.72], [x + w * 0.55, baseY - h * 0.18], [x - w * 0.55, baseY - h * 0.18]], hex)
  poly(l, [[x, baseY - h * 0.45], [x + w * 0.7, baseY], [x - w * 0.7, baseY]], hex)
}

// 01 — Twilight sky bands
var sky = layer('01 Twilight Sky')
rect(sky, 0, 0, 1024, 768, '#070b1c')
rect(sky, 0, 85, 1024, 90, '#0b1029')
rect(sky, 0, 175, 1024, 90, '#14183b')
rect(sky, 0, 265, 1024, 90, '#22214f')
rect(sky, 0, 355, 1024, 70, '#342d5d')
rect(sky, 0, 425, 1024, 55, '#4a3b6a')
rect(sky, 0, 480, 1024, 45, '#6a4f76')

// 02 — Stars
var stars = layer('02 Stars')
var starColors = ['#ffffff', '#cfe2ff', '#f7e7b0', '#a9c8ff']
for (var i = 0; i < 90; i++) {
  var sx = (i * 97 + 13) % 1024
  var sy = (i * 53 + 7) % 430
  var mx = sx - 760
  var my = sy - 180
  if (mx * mx + my * my < 8100) continue
  var s = 1 + (i % 3)
  poly(stars, [[sx, sy - s], [sx + s, sy], [sx, sy + s], [sx - s, sy]], starColors[i % starColors.length])
}

// 03 — Moon and halo
var moon = layer('03 Moon')
circle(moon, 760, 180, 86, '#34345c')
circle(moon, 760, 180, 60, '#f5e6b3')
circle(moon, 742, 160, 13, '#fff3c8')
circle(moon, 784, 198, 9, '#fff3c8')

// 04 — Back mountains
var back = layer('04 Mountains Back')
poly(back, [[0, 520], [0, 360], [90, 330], [170, 370], [260, 300], [340, 340], [430, 270], [520, 350], [610, 310], [700, 360], [790, 290], [880, 350], [960, 320], [1024, 360], [1024, 520]], '#2c2b58')
poly(back, [[260, 300], [282, 333], [270, 326], [260, 340], [248, 326], [234, 333]], '#c7c9e6')
poly(back, [[430, 270], [454, 309], [440, 301], [430, 316], [416, 301], [402, 309]], '#c7c9e6')
poly(back, [[790, 290], [814, 324], [800, 316], [790, 331], [776, 316], [762, 324]], '#c7c9e6')

// 05 — Mid mountains
var mid = layer('05 Mountains Mid')
poly(mid, [[0, 540], [0, 440], [110, 400], [210, 455], [330, 380], [430, 455], [550, 390], [650, 460], [770, 410], [880, 470], [980, 420], [1024, 450], [1024, 540]], '#1d1e42')
poly(mid, [[330, 380], [356, 424], [342, 415], [330, 432], [315, 415], [300, 424]], '#9da3cc')
poly(mid, [[550, 390], [577, 433], [562, 424], [550, 441], [535, 424], [520, 433]], '#9da3cc')
poly(mid, [[880, 470], [902, 500], [890, 493], [880, 507], [867, 493], [855, 500]], '#8e96c2')

// 06 — Front mountains
var front = layer('06 Mountains Front')
poly(front, [[0, 545], [0, 490], [150, 450], [260, 505], [390, 460], [520, 525], [660, 480], [800, 530], [930, 485], [1024, 510], [1024, 575], [0, 575]], '#11152d')
poly(front, [[150, 450], [176, 490], [162, 482], [150, 499], [136, 482], [122, 490]], '#737aa5')
poly(front, [[660, 480], [686, 516], [672, 507], [660, 525], [646, 507], [632, 516]], '#737aa5')

// 07 — Lake
var lake = layer('07 Lake')
rect(lake, 0, 520, 1024, 248, '#0c2b38')
poly(lake, [[0, 520], [0, 558], [160, 540], [260, 575], [390, 550], [520, 590], [660, 555], [800, 585], [930, 555], [1024, 570], [1024, 520]], '#0e2534')
rect(lake, 0, 536, 1024, 3, '#1d3f4e')
rect(lake, 0, 558, 1024, 2, '#163a49')
rect(lake, 0, 600, 1024, 2, '#123344')
rect(lake, 0, 648, 1024, 2, '#0f2f3e')
rect(lake, 700, 530, 110, 4, '#6f6a58')
rect(lake, 716, 540, 82, 3, '#8c8465')
rect(lake, 728, 552, 60, 3, '#a99e74')
rect(lake, 738, 566, 42, 3, '#c2b37f')
rect(lake, 746, 582, 28, 2, '#9b906b')

// 08 — Cabin on the shore
var cabin = layer('08 Cabin')
rect(cabin, 560, 560, 76, 46, '#1a1b26')
poly(cabin, [[554, 560], [598, 532], [642, 560]], '#0a0a12')
rect(cabin, 578, 572, 18, 18, '#f5b34a')
rect(cabin, 610, 576, 12, 30, '#0b0b12')
rect(cabin, 552, 604, 92, 4, '#0a0a12')

// 09 — Back pines
var backPines = layer('09 Pines Back')
pine(backPines, 70, 700, 130, 62, '#071f1c')
pine(backPines, 155, 690, 100, 50, '#0a2a23')
pine(backPines, 240, 710, 150, 70, '#071f1c')
pine(backPines, 320, 700, 110, 54, '#0a2a23')
pine(backPines, 420, 705, 140, 64, '#071f1c')
pine(backPines, 520, 700, 100, 50, '#0a2a23')
pine(backPines, 660, 705, 130, 60, '#071f1c')
pine(backPines, 760, 700, 110, 54, '#0a2a23')
pine(backPines, 860, 710, 150, 70, '#071f1c')
pine(backPines, 950, 700, 120, 58, '#0a2a23')

// 10 — Front pines
var frontPines = layer('10 Pines Front')
pine(frontPines, 100, 768, 230, 120, '#051612')
pine(frontPines, 210, 768, 180, 100, '#071f1c')
pine(frontPines, 860, 768, 210, 110, '#051612')
pine(frontPines, 960, 768, 180, 96, '#071f1c')

// 11 — Snow bank
var snow = layer('11 Snow Bank')
poly(snow, [[0, 700], [180, 680], [340, 720], [520, 690], [700, 720], [860, 690], [1024, 710], [1024, 768], [0, 768]], '#1b2a3b')
poly(snow, [[0, 735], [180, 718], [340, 748], [520, 730], [700, 752], [860, 730], [1024, 744], [1024, 768], [0, 768]], '#2c3e55')

// 12 — Foreground snow glints
var glints = layer('12 Snow Glints')
rect(glints, 30, 746, 180, 2, '#7f93b0')
rect(glints, 250, 754, 150, 2, '#7f93b0')
rect(glints, 640, 746, 160, 2, '#7f93b0')
rect(glints, 850, 756, 120, 2, '#7f93b0')

// Keep the document active and fit the artboard for the screenshot/export.
doc.activeLayer = moon
try { app.UI.fitTheArea() } catch (e) {}
