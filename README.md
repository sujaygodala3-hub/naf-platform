# A Microfluidic Electrochemical Platform for Non-Invasive Early Breast Cancer Detection via Nipple Aspirate Fluid Biomarker Profiling

A 3D printed benchtop machine that automates the slow, repetitive parts of a magnetic bead immunoassay. It holds the chip at 37 °C, moves a magnet under it on a rack and pinion sled, adds wash buffer with a small pump, and checks every step with a camera AI before it moves on. You add the sample and reagents with a pipette and press the button when it asks. The final reading uses a potentiostat.

> Research prototype. Not a diagnostic device. No patient samples.

Team: Sujay Godala, Varun Balam and Advay Pradeep.

## The physical AI loop

The camera sees the chip, the AI on the camera board labels the stage, and it sends a line like `CHK well_filled 0.91` to the ESP32. The ESP32 decides: continue, wait, or ask the user. The six stages are `empty_pocket`, `chip_dry`, `well_filled`, `bubble`, `beads_spread` and `beads_pelleted`.

The current model was trained on computer-drawn practice images. Practice images (computer-drawn). Real-device accuracy: pending.

## The website

| Path | What it is |
| --- | --- |
| `index.html` | Project page, with a Latest progress block |
| `hardware.html` | What the machine is and how to build it: how it works, every part, liquid handling, inside the box, wiring, iterations, status, and the seven build steps (`#build`) |
| `ai.html` | The six stages, practice results, model card, next step, model downloads |
| `dashboard.html` · `dashboard.js` | Control panel over Web Serial (Chrome or Edge), with a simulator |
| `firmware.html` | The five Arduino programs as zips, and how to upload them |
| `build.html` | Redirect to `hardware.html#build` (the build guide was merged into Hardware) |
| `parts.js` | The one parts list and the real print colors. Every parts table and the build cost read from here |
| `site.css` · `site.js` | Shared styles, header, footer, accessibility settings, full-size image viewer |
| `images/` | Renders and diagrams, compressed to JPEG at 1600 px |
| `downloads/` | Firmware zips and `downloads/model/` (model, labels, training script) |
| `print_files/` | `.stl` and `.gcode` files, linked only once they are added |

Plain HTML, CSS and JavaScript. No build step, no API keys, no analytics.

## Control panel protocol

The machine (`machine.ino` on the ESP32-S3) talks at 115200 baud, one line at a time. The panel sends `start`, `y`, `stop`, `home`, `under` and `status`. The machine's lines start with a word that says what they are: `READY`, `STEP`, `ASK`, `WAIT`, `CHECK`, `TEMP`, `MAGNET`, `DONE`, `ERROR`. Anything else goes to the run log.

The camera board serves `http://<camera-ip>/capture` (one JPEG) and `http://<camera-ip>/ai` (JSON). Browsers block an https page from loading those, so on the deployed site the panel shows an "Open camera" button. Opened from `http://localhost`, it shows the live frame and the AI bars inside the panel.

Runs can be downloaded as `.txt` or `.csv` (time, type, message, temperature), and the last 10 are kept in this browser.

## Run it locally

Any static file server works, for example:

```bash
npx serve .
```

Web Serial needs `localhost` or `https`.

## Deploy

Static site on Vercel, no framework preset and no build command:

```bash
npx vercel deploy --prod
```
