# COMMON CYCLE

TECHNICAL NOTES

### 01 REALIZATION

The work is realized using HTML, CSS and JavaScript, with Canvas for visual rendering and AudioWorklet for audio synthesis.

The visual and auditory states are evaluated directly from elapsed time.

### 02 TIME

The mathematical definition uses continuous SI seconds elapsed from the specified time origin.

The browser implementation approximates this time using POSIX-based system time and a monotonic clock.

The accuracy of the observed time depends on the host system and its time synchronization.

### 03 PRECISION

Integer time arithmetic is performed using BigInt to preserve phase precision over the duration of the composition.

Floating-point conversion is performed after modular reduction.

### 04 SAMPLING

The continuous audio function is evaluated at discrete sample times determined by the audio sample rate.

The visual function is evaluated at rendering times determined by the browser and display.

Neither sampling process modifies the mathematical definition of the work.

### 05 SYNCHRONIZATION

Visual rendering and audio synthesis use a common logical time reference.

Differences between the system clock and the audio clock are monitored and corrected. Short gain transitions are applied during audio resynchronization.

A discrepancy exceeding 2 ms triggers a new audio anchor. Corrections use a 20 ms fade on each side. An armed context starts preparing 2 seconds before the origin in the foreground or 120 seconds before it in a hidden tab. Browser suspension can still delay observation. Physical synchronization depends on the two output devices.

### 06 OBSERVATION

Audio activation, muting, volume adjustment and display settings affect only the conditions of observation.

Browser suspension, background processing restrictions and hardware limitations may interrupt observation but do not alter the defined progression of the composition.

The state is recalculated from the current logical time when observation resumes.

### 07 TECHNICAL LIMITATIONS

POSIX time omits leap seconds. Audio and display hardware add independent latency. Suspending a browser can interrupt playback and delay the start. Output timestamps and timer precision depend on the browser. No physical latency calibration is assumed.
