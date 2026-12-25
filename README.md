# Bay 27: Mei Lin, ML-0027

**Live: [mei-lin-service-bay.netlify.app](https://mei-lin-service-bay.netlify.app/)**, by [mechybara](https://x.com/mechybara)

An interactive exploded view of the Mechydyne ML-0027, drawn from the original art. You take her apart one part at a time, look inside, and put her back together. How gently you do it changes what she says.

For adults. A static site: no server, no accounts, no tracking.

## Run it

Node 22.12 or newer, and a browser with WebGL 2.

```bash
npm install
npm run dev        # http://127.0.0.1:5173
```

```bash
npm run build      # type check, then dist/
npm run preview    # the built site, http://127.0.0.1:4173
```

`dist/` uses relative paths, so it works from any folder of any static host. It has to be served over HTTP; opening `index.html` from disk does not work.

## Using it

| | Mouse | Touch | Keyboard |
|---|---|---|---|
| Take a part off | drag it outward | drag it outward | choose its mark in the order of service, Enter |
| Put it back | drag it home and let it click | same | same mark again |
| Turn the table | drag beside her | one finger beside her | arrow keys |
| Come closer | wheel | pinch | `+` and `-` |
| Face front again | double click, or "face front" | double tap, or "face front" | `0` or Home |
| See everything at once | "whole view" | "whole view" | Tab to "whole view", Enter |
| Read a part's diagnostics | point at it | tap its name at the bottom of the screen | Tab to its mark |
| Close the readings | Esc | tap beside her, or the name again | Esc |

On touch screens the first tap on a mark only chooses the part. "take it off" and "put it back" then do the work.

**Order of service.** Each group opens when the one before it is off. "reassemble" turns the order around, starting with the panel.

1. sneakers and socks
2. crop top and plaid skirt
3. forearm and shin shells
4. shoulder and hip covers
5. abdominal panel

**Your hands.** Below 560 px/s she calls it gentle, above 1250 px/s hard. Thrown at her too fast, a part goes past its seat. A run of gentle, correct returns raises her warmth, and with it what she says. One rough part breaks the run, but it can be made good again. The numbers are at the top of `src/service/service.ts`; everything she says is in `src/service/voice.ts`.

Sound is synthesised in the browser and off until you turn it on. It pauses while the tab is hidden. With "reduce motion" set in the system, sway stops, breathing nearly does, and the camera cuts instead of travelling.

## How the picture works

She is not a 3D model. What you see is the source art, cut into layers and laid over shallow relief:

- **Body and head** are two relief meshes (depth and normals estimated from the art) carrying the original pixels. At rest the camera reproduces the front plate; when the table turns, the relief gives the parallax.
- **Nine openings** are cut into the body with a stencil. Behind each lies the inside from the art, with its own depth, real walls and a rim.
- **Fifteen parts** start as the pixels she wears in the front plate and morph into the floating versions from the art as they come away.
- **Light** comes from normals: a key light, two rims, lamps inside the openings, and the shadows that parts throw on her. After that come depth of field on the bay, bloom, vignette and grain.
- **Life**: breathing, a slight sway of the head, hair that lags behind it, blinking, eyes that follow your hand, a smile that comes with warmth.

The art only shows her from the front, so the table stops at about 27° to either side.

```
index.html           the door: age gate, loaded before anything of her is
src/main.ts          opens the door, then loads the app
src/app.ts           ties hands, stage and words together
src/service/         order of the work, dragging, where parts float, readings, voice
src/stage/           three.js: figure, shaders, bay, camera, post-processing
src/ui/              hairlines, order list, readings, her line, sound, styles
public/assets/       the packed art the site loads (3.1 MB)
public/card.jpg      the picture shown where a link to the site is shared; the page itself never loads it
art/source/          the art it was made from
tools/art/           how one became the other
tests/               rules, end-to-end tests, screenshots
```

## The art

`public/assets/` is generated. Change it through `tools/art/`, not by hand. The scripts run in a workspace folder that holds the plates as `src/front.png`, `feet.png`, `outfit.png`, `limbs.png`, `joints.png` and `port.png` (from `art/source/mei-front.webp` and `open-1-…` to `open-5-…`). They need Python with PyTorch, OpenCV, SciPy and pymatting. What they make on the way comes to about 3 GB and is not in the repository. The order is:

| Step | Scripts |
|---|---|
| Mattes, depth, 2x upscale, flow between plates, part masks | `run_matte` `run_depth` `sr_run` `run_flow` `sam_open` `sam_wear` |
| Outlines of the openings, close-up depth and normals | `openings` `run_depth_crops` `run_normals` |
| Bring every open plate onto the front plate | `register` `register2` `register3` `feetfix` |
| Bare body, worn layers, openings, relief, head and hair | `compose` `clean` `openings2` `fuse` `head_split` `layers_geo` `socks` |
| Fine fitting | `tee_solve` `tee_fix` `strap_fix` `thigh_fix` `hair_fit` `skirt_fix` |
| Pack | `pack.py <folder>` |
| Check | `closed_check.py <folder> <report folder>`, `seam_check.py <part>` |

`closed_check.py` puts the closed figure together again from the packed files and compares it with the front plate. On a scale where 1 is the difference between black and white:

| Region | Mean error | 95th percentile |
|---|---|---|
| Whole figure | 0.009 | 0.027 |
| Face | 0.005 | 0.010 |
| Hair | 0.010 | 0.037 |
| Crop top | 0.007 | 0.020 |
| Waist | 0.005 | 0.012 |
| Skirt | 0.011 | 0.035 |
| Thighs / shins | 0.004 / 0.005 | 0.008 / 0.012 |
| Right / left arm | 0.014 / 0.008 | 0.059 / 0.024 |
| Feet | 0.017 | 0.046 |

## Tests

```bash
npm test               # build, rules, the whole service in Chrome, then the other engines, about 8 minutes
npm run test:rules     # the order of the work, what she says, when sharpness gives way; no browser, one second
npm run test:engines   # a short visit in Chrome, WebKit and Firefox
npm run card           # the picture links to the site carry, into public/card.jpg (build first)
npm run shots          # six screenshots into tests/out/ (build first), about 4 minutes
```

The browser tests need Google Chrome. Set `CHROME=/path/to/chrome` if it is not found, and `GPU=1` to use the graphics card instead of software rendering. WebKit, the engine behind Safari and the browsers on an iPhone, and Firefox are skipped until you install them with `npx playwright install --with-deps webkit firefox`.

They drive the built site with a mouse, with fingers and from the keyboard: every part off and back on, wrong order and wrong direction refused, words and controls that must not collide on nine screens, two of them with a notch, letters that stay where she typed them, hairlines that end on what they point at from every side and pass behind whatever hangs in front of them, no console errors, no request to anywhere else, nothing stored. In every engine the graphics context is taken away once, as phones do to a tab in the background, to see that she comes back. `?probe` in the address exposes the hooks they use; it does nothing else.

## Privacy

The gate says the page stores nothing and sends nothing. The built page carries a content security policy that holds it to that: scripts, fonts, images and requests only from its own origin. Fonts are bundled. No part of her is loaded before the answer at the door, and none after a no. The links to X and GitHub open in a new tab, and nothing is fetched from either until they are clicked.

## Known rough spots

- Her sneakers and socks have the highest matching error of any region, mostly in soft shadow edges.
- Zoomed in on a desktop, floating parts drift under the text columns. They are dimmed there and lose their labels.
- It has only run on software rendering so far, in Chrome, WebKit and Firefox on Linux. When pictures take too long it lowers the resolution, then drops anti-aliasing, and gives the resolution back if that bought no speed. Real graphics cards and phones have not been measured.
- On a phone with a notch held sideways, the lamp on the left shines behind the last letters of two titles in the order of service.

## Licence

MIT, see `LICENSE`. The two bundled fonts, Martian Mono and Averia Serif Libre, keep their own licence, the SIL Open Font License.
