# COMMON CYCLE

## Overview

A finite audiovisual composition for thirty-one rings by slvgallo. The performance begins on 2027-01-01 at 00:00:00 UTC.

## Score

The [score](documents/SCORE.pdf) defines both sound and position as functions of elapsed SI time.

## Implementation

[CommonCycle](CommonCycle/) contains the shared phase functions, logical clock, Canvas renderer and mono AudioWorklet. The parent page and the English information panel share one editorial fragment.

## Documentation

- [Score](documents/SCORE.pdf)
- [Mathematical properties](documents/MATHEMATICAL-PROPERTIES.pdf)
- [Technical notes](documents/TECHNICAL-NOTES.pdf)
- [Validation summary](documents/VALIDATION.txt)

The [editable manuscripts](../../scripts/common-cycle/publications/) and [PDF generator](../../scripts/common-cycle/render-pdfs.py) are kept with the reproduction tools. The generator uses Pandoc, Chromium, Helvetica, STIX Two Math and Python with pypdf. Set PANDOC and CHROME to their executable paths and run the generator from the repository.

## Validation

The [detailed record](../../scripts/common-cycle/validation-record.txt) identifies the tested revision and runtime hashes. The [reproduction scripts](../../scripts/common-cycle/) cover the processor, numerical integrals, browser comparisons and clock observations.

## Usage

From the portfolio root, run `npm run build` and `npm run serve`. Open `http://127.0.0.1:8080/works/2612-3.html`. The standalone entry is `/works/2612-3/CommonCycle/`. Audio requires HTTPS or localhost and a listener gesture.

## Version

Implementation v1.0.0. Release tag: `common-cycle-v1.0.0`.

## License

© 2026 slvgallo. Source code, including the work-specific reproduction scripts, is available under the [MIT License](LICENSE-MIT.txt), including for commercial use. The composition, score, documentation and original visual design are licensed under [Creative Commons Attribution-NonCommercial 4.0 International](https://creativecommons.org/licenses/by-nc/4.0/). In description.html, the implementation markup is MIT-licensed and the editorial prose is CC BY-NC 4.0. Commercial use of the protected artistic or editorial content requires separate permission. See the [scope notice](LICENSE.txt) for the treatment of mathematical facts, shared code, logos and other works.
