# Prompt-driven web printing brief: Oasis Photopea study

Print the complex public article at <https://www.oasiswww.com/spatial/photopea/> using DeepWeb and the Oasis VMPrint engine.

The page is deliberately dense: tables, code blocks, screenshots, embedded media, and multiple sections. The goal is a polished, multi-page PDF that shows VMPrint's vector printing, not a screenshot dump.

## What to do

1. Render the page with Oasis and print it to PDF with `deepweb_print` (or the equivalent `runPrint` worker).
2. Start with a reasonable A4 print baseline. Record the settings.
3. Inspect the first PDF: page count, text coverage, raster image count, file size, and the first pages. Make at least one meaningful revision after inspection (for example: print background, scale, wait time, media type, or page size).
4. Print the same URL with Chrome (Playwright `page.pdf` using the installed Chrome channel) for comparison.
5. Compare Oasis VMPrint with Chrome on page count, bytes, raster image count, text coverage, and visual page previews.
6. Save the final Oasis PDF, the first-attempt PDF, and the Chrome PDF into `docs/assets/`.
7. Write a concise process report in `examples/print-web-report.md`.

## Deliverables

- `docs/assets/oasis-photopea-study-print.pdf` — final Oasis VMPrint PDF
- `docs/assets/oasis-photopea-study-print-first.pdf` — first attempt
- `docs/assets/oasis-photopea-study-chrome.pdf` — Chrome print-to-PDF comparison
- `examples/print-web-report.md` — settings, commands, metrics, revision, and comparison

Do not edit README files, the video, or unrelated files. Do not mention the Oasis license author. The page is on the Oasis site, so no third-party permission is needed.
