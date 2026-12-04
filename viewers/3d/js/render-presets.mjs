// Shared fallback looks. Work-specific approved values live in each viewer.json.
export const savedLook = Object.freeze({
  background: '#ebebeb', floor: false, 'contact-shadow': true,
  'geometry-mode': 'original', 'override-color': false, 'model-color': '#b8bec8',
  'light-anchor': 'model', 'ambient-intensity': '0.6', 'ambient-color': '#ffffff',
  'key-intensity': '1.0', 'key-color': '#ffffff', 'rim-intensity': '0.25',
  'rim-color': '#ebebff', 'light-azimuth': '37', 'light-elevation': '50',
});
export const studioLook = Object.freeze({
  ...savedLook, background: '#ffffff', 'contact-shadow': false,
  'geometry-mode': 'solid', 'override-color': true, 'model-color': '#eeeeeb',
  'ambient-intensity': '2.3', 'key-intensity': '0.7', 'rim-intensity': '0.4',
  'rim-color': '#ffffff', 'light-azimuth': '-35', 'light-elevation': '75',
});

// Add an entry here to expose another shared Look automatically.
export const lookPresets = {
  saved: { label: 'Standard', profile: 'saved', settings: savedLook },
  studio: { label: 'Soft studio', profile: 'studio', settings: studioLook },
};
