/* One parts list for the whole site. The parts tables and the build cost on every
   page read from here.

   price:    US dollars paid or listed in Nov 2026, before tax.
   approx:   true when the price is an estimate (shown with a ~).
   borrowed: true for equipment we borrow. Not counted in the total. */
window.Parts = (() => {
  const DEVICE = [
    { name: 'ESP32-S3 dev board', note: 'The brain, runs every step', price: 15, approx: true },
    { name: 'Freenove ESP32-S3 camera board', note: 'The eyes, runs the AI', price: 17.96 },
    { name: 'ELEGOO 28BYJ-48 stepper + ULN2003 driver (5-pack)', note: 'Moves the magnet sled', price: 12.74 },
    { name: '10 x 5 mm neodymium magnets (20-pack)', note: 'Pulls the beads', price: 8.99 },
    { name: 'WS2812 LED ring', note: 'Even light for the camera', price: 8, approx: true },
    { name: 'Polyimide heater film 12V 7W (6-pack)', note: 'Holds the chip at 37 °C', price: 8.99 },
    { name: '10k NTC bead thermistors', note: 'Measures chip temperature', price: 7, approx: true },
    { name: 'Logic-level MOSFETs', note: 'Switch the heater and pump', price: 8, approx: true },
    { name: '12V 2A power supply', note: 'Powers everything', price: 11.26 },
    { name: 'Panel power jack', note: 'Power input on the box', price: 7, approx: true },
    { name: '12V to 5V converter (LM2596)', note: '5V for the boards and motor', price: 9, approx: true },
    { name: 'Jumper wires', note: 'Connections', price: 7, approx: true },
    { name: 'LEDs + resistor kit', note: 'Status light, thermistor divider', price: 10, approx: true },
    { name: 'M3 screws kit', note: 'Assembly', price: 10, approx: true },
    { name: '12 mm push button', note: 'Start / confirm', price: 8, approx: true },
    { name: 'Kamoer NKP 12V peristaltic pump', note: 'Adds wash buffer', price: 9.48 },
    { name: '1N4007 diodes', note: 'Protect the MOSFET from pump spikes', price: 4.15 },
    { name: 'Silicone tubing 3 mm ID x 5 mm OD', note: 'Liquid lines', price: 5.99 },
    { name: 'Tools: multimeter, wire strippers, sandpaper, zip ties, mounting tape, electrical tape', note: 'Tools', price: 50, approx: true },
    { name: 'PLA filament (printed parts)', note: 'Box, deck, rail, sled, gear, post, arm', price: 8, approx: true },
    { name: 'Potentiostat + electrodes', note: 'Final electrochemical reading', price: null, borrowed: true },
  ];

  /* Lab reagents for the assay. Listed so the build is complete, but not counted
     in the device cost. */
  const ASSAY = [
    { name: 'Magnetic capture beads', note: 'Coated to grab extracellular vesicles', price: null },
    { name: 'Detection antibody with enzyme label', note: 'The second half of the sandwich', price: null },
    { name: 'Enzyme substrate', note: 'Turns the label into an electrochemical signal', price: null },
    { name: 'Wash buffer', note: 'Used for every wash step', price: null },
    { name: 'Reference EVs', note: 'Known standard used to validate the assay. No human samples.', price: null },
  ];

  /* Print files expected in /print_files as <file>.stl and <file>.gcode.
     Only files that are really there get a download link. */
  const PRINT_FILES = [
    { file: 'tray', label: 'Tray' },
    { file: 'deck', label: 'Deck' },
    { file: 'rail_block', label: 'Rail block' },
    { file: 'magnet_sled', label: 'Magnet sled' },
    { file: 'pinion', label: 'Pinion' },
    { file: 'camera_post', label: 'Camera post' },
    { file: 'camera_arm', label: 'Camera arm' },
  ];

  const counted = () => DEVICE.filter(p => !p.borrowed);
  const total = () => counted().some(p => p.price == null) ? null : counted().reduce((s, p) => s + p.price, 0);
  const priceText = p => p.borrowed ? 'Borrowed' : p.price == null ? 'TBD' : (p.approx ? '~$' : '$') + (Number.isInteger(p.price) ? p.price : p.price.toFixed(2));
  return { DEVICE, ASSAY, PRINT_FILES, total, priceText, PRINTED_PARTS: PRINT_FILES.length };
})();
