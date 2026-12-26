# Prompt-driven web print study: Photopea with Oasis VMPrint

Target: <https://www.oasiswww.com/spatial/photopea/> (run 2026-12-26, Node 24.11.1, PyMuPDF 1.26.5, system Chrome via `playwright-core`).

| Artifact | Role | Pages | Bytes |
| --- | --- | ---: | ---: |
| [oasis-photopea-study-print-first.pdf](../docs/assets/oasis-photopea-study-print-first.pdf) | first Oasis VMPrint attempt | 14 | 1,901,484 |
| [oasis-photopea-study-print.pdf](../docs/assets/oasis-photopea-study-print.pdf) | final Oasis VMPrint PDF (revised) | 6 | 4,254,897 |
| [oasis-photopea-study-chrome.pdf](../docs/assets/oasis-photopea-study-chrome.pdf) | Chrome print-to-PDF, default scale 1.0 | 9 | 3,997,870 |
| [oasis-photopea-study-chrome-scale08.pdf](../docs/assets/oasis-photopea-study-chrome-scale08.pdf) | Chrome print-to-PDF, same scale 0.8 | 6 | 3,996,020 |

All three are A4 (Oasis 595.3 × 841.9 pt, Chrome 595.9 × 842.9 pt) and were produced in this session.

## Settings and commands

Oasis used the installed DeepWeb worker: `runPrint` from `lib/print.js`, cwd = repository root, `config = { printTimeoutMs: 180000 }`.

```js
import { runPrint } from './lib/print.js'

const request = {
  url: 'https://www.oasiswww.com/spatial/photopea/',
  format: 'pdf',
  outputPath: 'docs/assets/oasis-photopea-study-print-first.pdf',
  viewport: { width: 1280, height: 800 },
  allowPrivateNetwork: false,
  waitMs: 5000,
  timeoutMs: 60000,
  options: { paperFormat: 'A4', mediaType: 'print', printBackground: true, scale: 1 },
}
const result = await runPrint({ request, cwd: process.cwd(), config: { printTimeoutMs: 180000 } })
```

The final request changes only these fields:

```js
// Scroll the document in 500 px steps on each waitForScript poll, until the bottom.
waitScript: "(() => { const h = document.documentElement.scrollHeight; const y = (window.__printScrollY || 0) + 500; window.__printScrollY = y; window.scrollTo(0, Math.min(y, h)); return y >= h; })()",
waitMs: 4000,
options: { paperFormat: 'A4', mediaType: 'print', printBackground: true, scale: 0.8 },
```

Chrome (system channel, headless, default scale 1.0):

```js
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 })
await page.waitForTimeout(3000)
await page.pdf({ path, format: 'A4', printBackground: true, preferCSSPageSize: false })
await browser.close()
```

The controlled comparison repeats the same Chrome call with `scale: 0.8`.

Metrics were read with PyMuPDF: `page.get_text()` for characters, `page.get_image_info()` for raster placements, `page.get_images()` for unique images, `len(page.get_drawings())` for vector drawing objects, and 50-dpi page previews for page fill / ink density.

## First attempt and what inspection showed

- **14 pages, 1,901,484 B, 2 raster placements, 14,089 vector drawing objects, 15,446 text chars, 97.1 % word-type coverage of Chrome.**
- **Bad pagination.** Five pages end early (content ends at 54 %, 65 %, 45 %, 74 % and 46 % of page height on pages 4, 8, 9, 12 and 14); their preview ink density is only 2.4–10.7 %. Tall tables and figure blocks push the following content onto a fresh page.
- **Clipped table cells.** Long cells are cut at the right edge, e.g. `Chrome + Playwright` extracts as `Chro…`; 27 distinct Chrome word types are absent.
- **All 18 article figures are missing.** The PDF embeds only two 1920×800 video posters. Every `<img>` on the page uses `loading="lazy"`; a probe showed 0/18 loaded after 5 s at scrollY 0, and 16/18 after a scripted scroll. The first attempt therefore prints alt text and empty frames, not the screenshots.

The first attempt is kept as `oasis-photopea-study-print-first.pdf`.

## Revision

Two changes, both driven by the inspection:

1. **Scroll through the page before printing** with a `waitScript` predicate (500 px per poll until `scrollHeight`), then wait 4 s, so the 18 `loading="lazy"` figures load before VMPrint paginates. This is the substantive fix: raster placements go 2 → 20 and the embedded images now match Chrome's.
2. **Scale 1 → 0.8** to tighten pagination and give table columns more room.

Result: **6 pages, 4,254,897 B, 20 raster placements (19 unique images, all 19 pixel-identical to Chrome's embedded images), 13,211 vector drawing objects, 14,894 text chars, 98.3 % word-type coverage of Chrome (16 types still missing).** Content now ends at 91 %, 95 %, 96 %, 85 %, 91 % and 64 % of each page's height. The remaining gap is clipped long table cells (e.g. `40k text`, `200k context`, `unviable` are absent) plus hyphenation differences; the lower char count than the first attempt is the alt text that is no longer displayed.

Other options tried and not kept: `shrinkToFit: true` (10 pages), `layoutWidth: 'viewport'` + shrink (5 pages, much smaller type), `mediaType: 'screen'` (14 pages).

## Comparison

The first Chrome run used Chrome's default scale 1.0, while the final Oasis run used scale 0.8. That is not a controlled page-count comparison. The controlled comparison repeats Chrome at scale 0.8:

| Metric | Oasis first | Oasis final | Chrome default (1.0) | Chrome same scale (0.8) |
| --- | ---: | ---: | ---: | ---: |
| Pages | 14 | 6 | 9 | 6 |
| Bytes | 1,901,484 | 4,254,897 | 3,997,870 | 3,996,020 |
| Raster placements | 2 | 20 | 29 | 30 |
| Unique embedded images | 2 | 19 | 19 | 19 |
| Vector drawing objects | 14,089 | 13,211 | 547 | 558 |
| Extracted text chars | 15,446 | 14,894 | 15,350 | 15,372 |
| Word-type coverage vs Chrome | 97.1 % | 98.3 % | 100 % | 100 % |
| Last-page fill | — | 63.8 % | — | 8.4 % |
| PDF producer | Oasis Browser / VMPrint PDF Context | Oasis Browser / VMPrint PDF Context | Skia/PDF m159 | Skia/PDF m159 |
| Title metadata | none | none | page title set | page title set |

- **At equal scale, page count ties:** both produce 6 pages. The earlier “6 vs 9” result was a scale difference, not a VMPrint page-count advantage.
- **The controlled pagination difference is real:** Chrome's page 6 contains only the footer navigation (202 chars, 0 images, 8.4 % page fill), while Oasis's page 6 contains the closing content (2,180 chars, 4 images, 63.8 % page fill). Chrome leaves a nearly empty last page; VMPrint distributes the content more evenly.
- **Chrome still wins on text fidelity:** it extracts 15,372 chars (100 % word-type coverage) vs Oasis's 14,894 (98.3 %). VMPrint clips some long table-cell strings at the column edge and needs the scroll workaround for lazy images.
- **VMPrint is more vector-heavy:** 13,211 vector drawing objects vs 558, and 20 raster placements vs 30 for the same 19 unique images. This supports the vector-output claim, not a universal “prints better than Chrome” claim.
- **File size:** Chrome is slightly smaller at equal scale (4.00 MB vs 4.25 MB).

Conclusion: at equal settings, VMPrint is better on **pagination/fill and vector structure**, while Chrome is better on **text completeness and file size**. The demo should claim only the controlled differences.
