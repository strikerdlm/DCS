# Browser verification

The built application ran in headless Chrome 158.0.8127.37 on Windows under the nested production path `/atlas/`. The browser integration suite used a 1440 × 1000 desktop viewport, a 390 × 844 narrow viewport and software WebGL2. The [interactive renderer report](renderer.md) covers geometry, camera behavior and backend-specific measurements.

| Interaction | Verified result |
| --- | --- |
| Launch and read a chapter | The first plate, local typeface, pressure and altitude load for the default 63,000-ft profile. All nine chapter buttons select their corresponding illustration. |
| Explore the pressure profile | Moving the exposure clock independently preserves that time across chapter selection. Relink restores the guided mapping. |
| Read outcomes | Unsupported early horizons and the short aviation-training profile display unavailable estimates. The 240-minute NASA plateau returns the exported group endpoints. |
| Compare thermal states | The dedicated replay visits sea level, 61,000 ft and 63,000 ft at 0, 6 and 12 presentation seconds. Both samples reach the same positive margin at 6.20864 kPa. The right sample reaches 36.875 °C halfway through the physical one-second hold and 36.75 °C at the end. Scrubbing restores the paired states and returning restores the previous tour position. [End of the pressure hold](armstrong-preview.webp) |
| Expand the right plot | The desktop explorer takes the full screen. The narrow-viewport test exercises the fallback dialog. Returning restores keyboard focus. All five profiles, study observations, quantitative gas readouts and local tracer dynamics can be inspected. [Desktop view](data-explorer.webp) · [Browser checks](../tests/explorer.browser.mjs) |
| Play the films | The production player offers the 108-second atlas, the 48-second pulmonary film and the 18-second paired Blender close-up. The film checks cover caption timing, narration, decoding and normal-speed seeking. [Atlas](film-verification.json) · [Pulmonary transit](pulmonary-film-verification.json) · [Thermal comparison](thermal-film-verification.json) |
| Enter the lung close-up | The guided local pass opens at 36,342 ft. Pinning the exposure to 63,000 ft makes local exchange unavailable. The tested ordinary, faster and wide pathways give 0, 20 and 4 model exits respectively from the prescribed 24-seed challenge. [Flow and pressure assumptions](../evidence/pulmonary-physics.md) |
| Replay serial Doppler | At the final examination the three rest conditions give 10/20, 8/20 and 6/20 cumulative detections. Rest and visit controls and relinking respond. |
| Compare group models | The two additional NASA profiles display their supported group results. The training example shows a distinct observed 1/148 comparator with its protocol and denominator. |
| Inspect tissue kinetics | The example nucleus grows on the extreme pressure ramp and dissolves by the end of the 6.5-psia profile. |
| Inspect gas physics | At the NASA plateau, the ideal fixed-content test bubble has 2.4500 times its starting volume. |
| Play and inspect | Play opens the interactive scene. Pause holds the tour position. Speed selection, label visibility and camera reset respond. The tour defaults to 2×. All six GLBs load within the production subpath. |
| Follow arterialization | The 3D chapter accepts the no-passage reference, the intracardiac route and the transpulmonary route. |
| Read sources and operate on a narrow screen | Guide, references and model methods open. Escape and Close dismiss the dialog. The narrow viewport fits the document width. |
| Use a browser without WebGL2 | 3D initialization reports the unavailable renderer. The illustrated chapters and selection controls remain usable. |

The production integration run recorded zero uncaught page errors and zero HTTP errors. Run `npm run build` and `npm run test:browser` from `animation/` to reproduce it. The narrow layout was checked in desktop Chromium emulation. Physical mobile performance, assistive-technology testing, learner comprehension and independent clinical review remain open.
