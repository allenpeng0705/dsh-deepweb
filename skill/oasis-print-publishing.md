# Oasis print and publishing

Load `oasis-browser` first. Use this skill for **VMPrint PDF, PNG, SDL, and HTML output** and for checking print artifacts.

## Pick the right path

- **Live page PDF:** `oasis_browser action="pdf" path=".oasis/exports/page.pdf" options={...}`.
- **One-shot capture:** `oasis_print url=... format=pdf path=... options={...}`.
- **Markdown source:** `oasis_markdown_pdf markdown=... title=... path=... options={...}` converts generated Markdown to a review-ready PDF with safe HTML (raw HTML disabled) and print-friendly CSS.
- **Raster screenshot:** `oasis_browser action="screenshot"` or `oasis_print ... format=png`.
- **Structured inspection:** `oasis_print ... format=sdl` or `format=sdl-json`.

Use the live browser path when the page state must stay intact. Use `oasis_print` for a fresh capture, a timeline deck, or a quick artifact.
Use `oasis_markdown_pdf` for chat deliverables, specs, notes, and reports whose source is Markdown; keep the concise answer in chat and attach the PDF.

## PDF options

```text
oasis_print url=https://example.com format=pdf path=report.pdf options={paperFormat:"A4", mediaType:"screen"}
```

- `paperFormat`: `LETTER`, `LEGAL`, `TABLOID`, `A3`, `A4`, or `A5`.
- `mediaType`: `print` (default; print CSS and pagination) or `screen` (on-screen styling).
- `layoutMode`: `paged` or `continuous` (one full-height sheet).
- `layoutWidth`: `paper`, `viewport`, or a CSS-pixel number.
- `scale`: 0.1–2.0.
- `landscape`, `margins`, `marginTop/Right/Bottom/Left`, `pageRanges`, `printBackground`, `shrinkToFit`, `title`, `compress`.

`report`-style defaults use print CSS; if the requirement is “what I see on screen,” pass `mediaType:"screen"`. For a tall app, `layoutMode:"continuous"` avoids pagination.

## Timeline decks

`options.frames` (1–120), `options.intervalMs`, and `options.startMs` produce a multi-frame PDF via `renderPdfTimeline`. Use explicit frame counts for animated CSS decks; headless animation timing is not real-time.

## PNG and SDL

```text
oasis_browser action=screenshot path=.oasis/exports/full.png options={fullDocument:true, scale:0.5}
oasis_browser action=screenshot handle=@e7 revision=<revision> path=.oasis/exports/button.png options={padding:12}
oasis_print url=https://example.com format=sdl-json
```

For an element crop, use a fresh handle + revision. For full-document PNG, set `fullDocument:true`.

## Paths and verification

- Outputs must stay inside the session workspace unless `allowOutsideWorkspace` is configured.
- Binary formats without `path` go to `.oasis/exports/`.
- Check the file exists, is non-empty, and starts with the expected signature (`%PDF-` for PDF, PNG signature for PNG). For visual acceptance, inspect the rendered PDF/PNG; do not assume success from the tool result alone.
- SDL and SDL JSON output redact password/OTP-like values. PDFs and screenshots can still contain visible sensitive data; review them before sharing.

## Limits

- No exposed header/footer templates, encryption, PDF/A, tagged accessibility, bookmarks, or signatures.
- Oasis is pre-alpha; print fidelity is not universal Chrome parity.
- The CLI/SDK is proprietary pre-alpha software; review its license before redistribution.
