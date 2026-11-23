# [PROJECT NAME]

**A Microfluidic Electrochemical Platform for Non-Invasive Early Breast Cancer Detection via Nipple Aspirate Fluid Biomarker Profiling**

A low-cost, 3D printed device that runs a breast-duct extracellular vesicle (EV) assay by itself. A small AI camera above the chip watches each step, and the device only moves on once it has seen the step work. Sense, decide, act.

> Research prototype. Not a medical device and not a diagnosis. No human samples have been tested. Testing uses reference EVs and spiked buffer only, and any human-sample work would need IRB/SRC approval first.

Team: Sujay Godala and Varun Balam.

## How it works

- **Assay:** magnetic bead capture, an enzyme-labeled sandwich assay, and an electrochemical readout. We validate with reference EVs at normal volume before scaling down to nipple aspirate fluid volumes.
- **Hardware:** a printed electronics tray, a top deck with a cartridge pocket, a magnet sled on rails driven by a small stepper motor (rack and pinion), a camera post and arm holding an OpenMV camera and LED ring, a heater and temperature sensor holding 37 °C, and a potentiostat. An ESP32 runs the protocol.
- **Loop:** the camera reports bubbles, fluid position and whether the beads are pelleted. The ESP32 runs prime, load, capture, pellet, wash ×3, enzyme label, wash, substrate and measure, and moves on only when the camera confirms each step. If a step keeps failing, the run is flagged unreliable instead of giving a number.
- **Models:** a vision model on the camera (trained in Edge Impulse on photos of our own chip) and a signal model that checks each potentiostat curve for noise or electrode fouling and converts good curves to a reading with a calibration curve.

## The website

| Path | What it is |
| --- | --- |
| `index.html` | Project page |
| `build.html` | Build guide: parts and prices, print files, assembly, wiring |
| `dashboard.html` · `dashboard.js` | Live dashboard over Web Serial (Chrome or Edge), plus a simulated run |
| `parts.js` | The one parts list. Fill in `price` values here and every page updates |
| `site.css` · `site.js` | Shared styles, header, footer and accessibility settings |
| `images/` | `preview.png`, `what_goes_where.png`, `assembly_steps.png`, `how_it_connects.png`, `wiring_diagram.png` |
| `print_files/` | `tray`, `deck`, `rail_block`, `magnet_sled`, `pinion`, `camera_post`, `camera_arm` as `.stl` and `.gcode` |

Plain HTML, CSS and JavaScript. No build step, no API keys.

- **Images** that aren't in `images/` yet show a labeled placeholder until they are added.
- **Print files** are only linked when the file is actually in `print_files/`, so the names must match the list above exactly (for example `print_files/magnet_sled.stl`). The .gcode files are sliced for an Elegoo Neptune 4 Pro with PLA. For other printers, slice the .stl yourself.
- **Results** live in the `JOURNEY` list near the bottom of `index.html`. Only mark a stage `done` with numbers you have measured.
- **Accessibility:** high contrast, larger text and calm mode (no motion) from the Accessibility button, saved per browser. The site also follows the system reduced-motion setting.

## Dashboard message format

The ESP32 prints one JSON object per line over USB (115200 baud by default):

```json
{"t": 12.4, "step": "wash_1", "temp": 37.1, "cam": {"bubble": 0.02, "beads": "pelleted", "fluid": "filled", "conf": 0.93}}
{"t": 410.0, "step": "measure", "curve": [[-0.2, 0.11], [-0.19, 0.12]]}
{"t": 420.0, "step": "done", "result": {"value": 0.0, "unit": "a.u.", "quality": "ok", "conf": 0.88}}
```

Step names: `prime`, `load`, `capture`, `pellet`, `wash_1`, `wash_2`, `wash_3`, `label`, `wash_4`, `substrate`, `measure`, `done`. Optional fields: `event` (a line of text for the run log) and `retry` (the try number). A result is shown as a reading only when `quality` is `ok`.

Runs are saved in the browser (localStorage) and each can be downloaded as CSV. Simulated runs are labeled as simulated on screen and in the CSV.

## Run it locally

Any static file server works, for example:

```bash
npx serve .
```

Web Serial needs `localhost` or `https`.

## Deploy

Static site on Vercel: import the repository with no framework preset and no build command.
