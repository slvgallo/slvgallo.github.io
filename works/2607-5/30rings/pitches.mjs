// Copied from the original POLYRHYTHMETER; keep the source instrument unchanged.
export const PALETTE = [
    '#2868D7','#E05A47','#2D9D78','#8B5BD6',
    '#E0A323','#27A7B8','#D4558C','#6673D8',
    '#E2762E','#46A35C','#9B6CC1','#D5B33F',
    '#277FB5','#C84C4C','#4F988D','#7C65B8',
    '#B66A2C','#3186C4','#B34F85','#73923B',
    '#BC4EBC','#57A33E'
  ];
export const PITCH_SETS = {
    octaves: {
      group:'Open / Structural', label:'Octaves', degrees:[0]
    },
    openFifths: {
      group:'Open / Structural', label:'Open Fifths', degrees:[0,7]
    },
    quartal: {
      group:'Open / Structural', label:'Quartal', degrees:[0,5,10]
    },
    suspended2: {
      group:'Open / Structural', label:'Suspended 2nd', degrees:[0,2,7]
    },
    suspended4: {
      group:'Open / Structural', label:'Suspended 4th', degrees:[0,5,7]
    },

    majorTriad: {
      group:'Chords', label:'Major Triad', degrees:[0,4,7]
    },
    minorTriad: {
      group:'Chords', label:'Minor Triad', degrees:[0,3,7]
    },
    diminishedTriad: {
      group:'Chords', label:'Diminished Triad', degrees:[0,3,6]
    },
    augmentedTriad: {
      group:'Chords', label:'Augmented Triad', degrees:[0,4,8]
    },
    majorSeventh: {
      group:'Chords', label:'Major Seventh', degrees:[0,4,7,11]
    },
    dominantSeventh: {
      group:'Chords', label:'Dominant Seventh', degrees:[0,4,7,10]
    },
    minorSeventh: {
      group:'Chords', label:'Minor Seventh', degrees:[0,3,7,10]
    },
    minorMajorSeventh: {
      group:'Chords', label:'Minor-Major Seventh', degrees:[0,3,7,11]
    },
    add9: {
      group:'Chords', label:'Add9', degrees:[0,2,4,7]
    },

    ionian: {
      group:'Modes / Scales', label:'Major / Ionian', degrees:[0,2,4,5,7,9,11]
    },
    dorian: {
      group:'Modes / Scales', label:'Dorian', degrees:[0,2,3,5,7,9,10]
    },
    phrygian: {
      group:'Modes / Scales', label:'Phrygian', degrees:[0,1,3,5,7,8,10]
    },
    lydian: {
      group:'Modes / Scales', label:'Lydian', degrees:[0,2,4,6,7,9,11]
    },
    mixolydian: {
      group:'Modes / Scales', label:'Mixolydian', degrees:[0,2,4,5,7,9,10]
    },
    aeolian: {
      group:'Modes / Scales', label:'Natural Minor / Aeolian', degrees:[0,2,3,5,7,8,10]
    },
    locrian: {
      group:'Modes / Scales', label:'Locrian', degrees:[0,1,3,5,6,8,10]
    },
    harmonicMinor: {
      group:'Modes / Scales', label:'Harmonic Minor', degrees:[0,2,3,5,7,8,11]
    },
    melodicMinor: {
      group:'Modes / Scales', label:'Melodic Minor / Jazz', degrees:[0,2,3,5,7,9,11]
    },

    majorPentatonic: {
      group:'Pentatonic / Minimal', label:'Major Pentatonic', degrees:[0,2,4,7,9]
    },
    minorPentatonic: {
      group:'Pentatonic / Minimal', label:'Minor Pentatonic', degrees:[0,3,5,7,10]
    },
    suspendedPentatonic: {
      group:'Pentatonic / Minimal', label:'Suspended Pentatonic', degrees:[0,2,5,7,10]
    },
    majorPentachord: {
      group:'Pentatonic / Minimal', label:'Major Pentachord', degrees:[0,2,4,5,7]
    },
    minorPentachord: {
      group:'Pentatonic / Minimal', label:'Minor Pentachord', degrees:[0,2,3,5,7]
    },
    minorBlues: {
      group:'Pentatonic / Minimal', label:'Minor Blues', degrees:[0,3,5,6,7,10]
    },

    wholeTone: {
      group:'Symmetric / Experimental', label:'Whole-Tone', degrees:[0,2,4,6,8,10]
    },
    augmentedScale: {
      group:'Symmetric / Experimental', label:'Augmented Scale', degrees:[0,3,4,7,8,11]
    },
    diminishedWholeHalf: {
      group:'Symmetric / Experimental', label:'Diminished / Whole–Half', degrees:[0,2,3,5,6,8,9,11]
    },
    diminishedHalfWhole: {
      group:'Symmetric / Experimental', label:'Diminished / Half–Whole', degrees:[0,1,3,4,6,7,9,10]
    },
    chromatic: {
      group:'Symmetric / Experimental', label:'Chromatic', degrees:[0,1,2,3,4,5,6,7,8,9,10,11]
    }
  };
