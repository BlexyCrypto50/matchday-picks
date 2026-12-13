# design direction

matchday picks should feel like a product a design team shipped, not a hackathon template. these notes came from studying four sites made by working ui/ux designers (ap collective hub, cooldock, vansita, humblytics). we borrowed principles, not anyone's brand.

## principles we took

- **one ink, one accent.** a warm off-white canvas, near-black ink, and a single accent colour. every site we studied gets its polish from restraint, not from palettes.
- **type does the heavy lifting.** a heavy, tightly tracked grotesk for headlines, a light italic serif for one accent word, and monospaced tabular numbers wherever a score or a count appears.
- **an inset hero frame.** the hero sits in a rounded card inset from the page edge, with a floating pill nav on top. it reads as "designed in figma" straight away.
- **the product is the hero.** instead of an illustration, the hero shows a real match card with the crowd's numbers, the way humblytics and cooldock lead with their own ui.
- **honest data labels.** anything that isn't live chain data says "example data". live data gets a small pulsing "live on testnet" pill.
- **pills and quiet borders.** black pill for the main action, ghost pill for the second. cards use hairline borders and soft radii, never heavy shadows.
- **one dark moment.** a single dark rounded section (how it works) breaks the light page, then a giant wordmark closes it.

## matchday picks specifics

| token | value |
| --- | --- |
| canvas | `#f6f5f1` |
| ink | `#111110` |
| muted | `#6b6a66` |
| line | `#e4e2dc` |
| accent (pitch green) | `#1f9d55` |
| display | inter tight 800, tracking -0.04em |
| accent word | instrument serif italic |
| numbers | jetbrains mono, tabular |
| radius | 28px frames, 18px cards, 999px pills |

- the hero texture is a mowed-pitch stripe pattern with a light dither, drawn in css so it stays crisp and costs nothing to load.
- the "crowd says" meter is a segmented bar split home / draw / away.
- motion is a short fade-up on scroll and number tickers, both switched off under `prefers-reduced-motion`.
- all interface copy is lowercase. team names keep their normal capitals.
