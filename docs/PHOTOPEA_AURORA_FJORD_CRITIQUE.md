# Aurora over DeepWeb Fjord — self-critique and iteration notes

## Brief -> plan
- 1280x800 RGB, Photopea URL-script only: `app.documents.add`, `artLayers.add`,
  `SolidColor`, `selection.select`, `selection.fill` (plus layer opacity and
  Gaussian blur for atmosphere). No imported images, no Math.random().
- 33 numbered art layers + the white `Background` layer = 34 total.
- Composition: deep-indigo -> teal sky; dense star field with a few warm stars;
  a pale moon (335,140) with a 12-band blurred halo; violet, teal and green
  nested aurora ribbons sweeping up to the right; four overlapping mountain
  ranges with snow caps; valley mist; fjord water with mountain, aurora and
  moon reflections; a right-hand headland with a domed observatory, amber
  window and dock; snow path; shore pines, lake mist, midground forest, large
  framing pines left/right; foreground snow bank with glints; seven birds.
- Deterministic: all scatter comes from a fixed sin-hash, no clock/random.

## First-render critique (pixel evidence, 1280x800 PNG)
- Strengths: the diagonal aurora is the brightest thing in the frame (aurora
  zone mean luminance 87.2, p90 195.9), the moon is a clean cream disc with a
  soft halo, the four ridge silhouettes and snow caps read, and the moon
  reflection column is strong (mean 94.8). Palette fractions: aurora green
  13.1%, icy blue 14.3%, violet 8.9%, pale moon cream 2.0%, amber 0.04%.
- Weaknesses: the lower half was too quiet. Aurora reflection zone mean
  luminance 51.9 vs plain water 36.2 (only +15.7). Foreground snow top band
  mean 25.9 (p90 46.8) — barely snow. The observatory dome blended into the
  ridge (dome sample ~#071420). Valley/lake mist was too subtle. So the
  aurora dominated the frame but the "light in the water" story and the warm
  accent were weak at thumbnail size.

## Revision (iteration 2, same layer structure)
- Aurora reflections: opacity 55 -> 68, brighter reflected palette, more
  dashes per column, an extra bright core lane under the main green ribbon.
- Foreground snow: main field lifted from #0a1826 to #0c1e30 with a 0-14 px
  #203b52 band, a 0-5 px #2f4e68 rim, lighter drifts and 42 brighter glints
  (colors #45657f/#6688a3/#87a7be).
- Observatory: brighter body, dome (#1c3f5a), lit arc (#3b6684), a small
  snow cap arc (#6f90a6), bigger window (18x22), glow 55 -> 65 and wider;
  warm water glints extended to 9 rows.
- Mist: valley 28 -> 36 (two extra bands), lake 26 -> 34 (two extra bands).
- Stars: 190 -> 250 faint stars, slightly brighter faint palette.

## After revision (pixel evidence)
- Aurora reflection zone mean 60.9 (p90 70.7) vs plain water 42.1 (+18.8).
- Snow top band mean 32.2 (p90 71.7); lower band 30.1.
- Overall mean luminance 53.7 -> 56.0; unique colors 32,124 -> 35,522.
- Moon reflection 94.8 (unchanged, still the strongest warm-free glint lane).
- 320x200 thumbnail luminance map still reads: moon upper-left, diagonal
  aurora, ridges, vertical moon reflection, dark framing pines.

## Remaining limits / deliberate choices
- Foreground pines/snow stay dark for silhouette; the amber window (+ glow,
  lantern, warm water dashes) is the only strong warm accent.
- Water reflections are stylised horizontal dashes, not a physical simulation.
- The editor screenshot is the 1280x800 viewport after `app.UI.fitTheArea()`;
  Photopea fits height here, so the screenshot clips the artboard sides (the
  same behaviour as the Alpine Twilight editor shot). The exported PNG is the
  full 1280x800 artwork.
