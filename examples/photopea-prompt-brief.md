# Prompt-driven painting brief: Aurora over DeepWeb Fjord

Create a finished 1280×800 digital painting in Photopea, using Photopea's scripting/layer API through DeepWeb. Do not use a pre-existing painting, a copied composition, a photo, or a diffusion model. Design a new scene from this brief.

## Scene

A cold, luminous Arctic fjord at night.

- A deep indigo-to-teal sky with **layered aurora ribbons** sweeping diagonally across the upper half. Use several overlapping ribbons with different greens, teals, and violet edges so the aurora feels luminous rather than like a single flat stripe.
- A dense **star field** of varied sizes, with a few brighter blue-white and warm stars.
- A large pale **moon** with a soft halo, positioned to balance the aurora.
- **Four overlapping mountain ranges** receding into the distance. Add snow caps and misty valleys between them.
- A dark **fjord/lake** in the lower half with reflections of the moon, aurora, and mountain silhouettes.
- A small **observatory** on the shore: a domed building with a warm amber window and a narrow path or dock. The warm light should be the only strong warm accent in an otherwise cool palette.
- A foreground **pine forest** in silhouette, with a few larger pines framing the left and right edges.
- **Mist bands**, **snow banks**, and a few **flying birds** for depth and scale.

## Style and constraints

- 1280×800, RGB.
- At least 16 named layers, with the composition built from polygon selections, fills, and simple shapes. No imported images.
- Use a deliberate palette: deep navy/indigo, teal, aurora green, icy blue, violet, pale moon cream, and one warm amber accent.
- Make the scene read clearly at thumbnail size: strong silhouette shapes, layered depth, and a visible aurora/lake reflection.
- Avoid text and signatures. Avoid a single flat background; build depth with overlapping shapes and atmospheric bands.
- Use deterministic code, not random values that change between runs.
- Keep the final Photopea document clean: sensible layer names, a visible Background layer, and a fitted artboard for the screenshot.

## Verification

After rendering:

- Confirm the document has at least 16 layers and the expected named layers.
- Confirm the screenshot/export is not blank and includes the key palette colors.
- Review the composition from the screenshot; make at least one meaningful revision after the first render (for example: strengthen the aurora ribbons, improve the moon reflection, add mist, or rebalance the foreground).
- Export the final painting as a PNG into the workspace and report its size and SHA-256.
