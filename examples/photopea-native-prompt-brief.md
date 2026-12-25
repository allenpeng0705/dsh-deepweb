# Native DeepWeb painting brief: Aurora over the Fjord

Create a finished 1024×768 digital painting in Photopea using **DeepWeb native CDP**—not a Photopea URL script, not a prebuilt image, and not a diffusion model.

## Scene

A cold Arctic fjord at night.

- Deep indigo-to-teal sky with broad, luminous **aurora ribbons** in teal and green.
- A dense star field, including a few brighter blue-white stars.
- A large pale cream moon with a soft halo.
- Three or four overlapping **mountain silhouettes** with a few snow highlights.
- A dark fjord/lake with reflected moon, aurora, and mountain colors.
- Silhouetted pines in the foreground, with larger framing pines at the edges.
- A small warm amber window or lantern on the shore—the only strong warm accent.
- A few small birds and subtle mist bands if practical.

## Method

Use the installed `deepweb_native` tool to load Photopea and operate its UI through native `DeepWeb.*` methods:

- `DeepWeb.clickHandle`, `DeepWeb.typeIntoHandle`, `DeepWeb.fillForm`, `DeepWeb.pressKey`
- `DeepWeb.stroke` / `DeepWeb.strokeBatch` for the actual brush marks
- `DeepWeb.captureViewportImage` with a grid for placement feedback
- native export through Photopea's UI and `DeepWeb.listDownloads`

Do **not** pass a Photopea URL script or use `page.evaluate`/Playwright for painting. The point is to prove that DeepWeb native CDP can drive the canvas.

## Acceptance

- A new 1024×768 document created in Photopea through native UI actions.
- At least six distinct color phases and a substantial number of native pen strokes.
- Visible aurora, moon, mountains, water, pines, and one warm accent.
- A screenshot of the finished Photopea document and a final PNG export in the workspace.
- Report the session, export path, dimensions, file size, and any native methods used.
