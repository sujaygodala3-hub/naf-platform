/* One parts list for the whole site. The build guide table, the build cost in the
   hero and on the build guide all read from here.

   price: a number in US dollars, or null while we don't have the receipt yet.
   The total shows "TBD" until every device part has a price. */
window.Parts = (() => {
  const DEVICE = [
    { name: '3D printed parts (7), PLA', note: 'Tray, deck, rail block, magnet sled, pinion, camera post and camera arm', price: null },
    { name: 'OpenMV AI camera', note: 'Runs the vision model on the camera itself and sends short status messages', price: null },
    { name: 'LED ring', note: 'Lights the chip the same way every run, so the camera sees a consistent scene', price: null },
    { name: 'ESP32 development board', note: 'Runs the assay protocol one step at a time', price: null },
    { name: 'Small stepper motor and driver', note: 'Turns the pinion that moves the magnet sled along its rack', price: null },
    { name: 'Magnet for the sled', note: 'Pulls the magnetic beads into a pellet under the chip', price: null },
    { name: 'Heater and temperature sensor', note: 'Hold the chip at 37 °C', price: null },
    { name: 'Potentiostat', note: 'Reads the electrochemical signal from the chip electrodes', price: null },
    { name: 'Microfluidic cartridge with electrodes', note: 'Sits in the pocket on the deck, under the camera', price: null },
    { name: 'Wires, screws and a USB power supply', note: 'Everything that holds it together and powers it', price: null },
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

  const total = () => DEVICE.some(p => p.price == null) ? null : DEVICE.reduce((s, p) => s + p.price, 0);
  return { DEVICE, ASSAY, PRINT_FILES, total, PRINTED_PARTS: PRINT_FILES.length };
})();
