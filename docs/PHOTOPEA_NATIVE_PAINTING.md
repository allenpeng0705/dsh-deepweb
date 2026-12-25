# Native Oasis Photopea painting: Aurora over the Fjord

![Aurora over the Fjord — native Oasis painting](assets/photopea-native-painting.png)

This is the **native Oasis painting** proof. A DSH subagent acted as the painter: it used the installed `oasis_native` tool to control Oasis, and Oasis loaded Photopea, read its UI through SDL, clicked/typed/filled controls, and dispatched pen pointer events with `Oasis.strokeBatch`. The artwork was produced from a blank Photopea document using only `oasis_native` and native `Oasis.*` CDP calls—no Photopea URL script, no `page.evaluate`, no Playwright painting, and no imported image.

The actual paint is brush output from **`Oasis.strokeBatch`**: 38 batches, 583 strokes, 8,092 pointer samples, 32 foreground colors, and 5 layers.

## What is in the painting

- Deep indigo-to-teal sky gradient and horizon glow
- Teal/green aurora glow, bright cores, violet veil, and 52 hanging rays
- 100 faint stars, 16 bright stars, 5 sparkles, and a haloed cream moon
- Three mountain ranges with 57 snow highlights
- Water gradient, 64 teal reflection dashes, 24 moon-reflection dashes, mist
- 6 framing pines + 8 smaller headland pines with 40 rim-light strokes
- A cabin silhouette with an amber glow/window—221 amber pixels, the only strong warm accent
- 6 birds and 34 water ripples

Final pixel statistics: 1024×768 RGB, 52,882 unique colors, mean luminance 49.06.

## Native path used

`oasis_native` actions: `launch`, `observe`, `find`, `capture`, `call`, `close`.

Native `Oasis.*` methods used: `Oasis.observeSpatialScene`, `Oasis.findInScene`, `Oasis.captureViewportImage`, `Oasis.clickPoint`, `Oasis.clickHandle`, `Oasis.typeIntoHandle`, `Oasis.fillForm`, `Oasis.pressKey`, `Oasis.strokeBatch`, `Oasis.listDownloads`.

The session was `photopea-native-paint`, viewport 1600×1000. The document was created with File → New… and native `Oasis.fillForm`, then five layers were created through the Layers panel. Brush size/hardness, stylus pressure, foreground colors, and opacity were all changed through native UI controls. The final PNG was exported with Photopea's File → Export as → PNG → Save flow and collected with `Oasis.listDownloads`.

## Artifacts

- Final export: [photopea-native-painting.png](assets/photopea-native-painting.png)
- Final editor screenshot: [photopea-native-painting-editor.png](assets/photopea-native-painting-editor.png)
- Native 10×10 grid crop: [photopea-native-paint-grid.png](assets/photopea-native-paint-grid.png)
- Prompt brief: [photopea-native-prompt-brief.md](../examples/photopea-native-prompt-brief.md)
- Full method/stroke report: [photopea-native-painting-report.md](../examples/photopea-native-painting-report.md)

## Notes and limitations

- The model used programmatic pixel/layer checks rather than a vision model; the image is provided for human visual review.
- Photopea's color picker commits with Enter after focusing a non-input part of the dialog; modifier key chords did not register, so the agent used menu clicks and plain-key shortcuts.
- The editor screenshot and grid capture retain a small brush-cursor crosshair at the last brush point; the exported PNG is clean.
- This is the **native Oasis stroke** mode, unlike the earlier [Alpine Twilight](PHOTOPEA.md#painting-demo-oasis-alpine-twilight) and [prompt-driven Aurora Fjord](PHOTOPEA_PROMPT_DEMO.md) demos, which used Photopea's URL scripting API.
- The official [Oasis Photopea study](https://www.oasiswww.com/spatial/photopea/) documents the larger 6-layer, 286-stroke native pen workflow and grid-crop technique.
