/** The note on the screen, in plain words. */
export const NOT_CHECKED =
  'Not checked: this scan only reaches the engine and exhaust computers. The brakes (ABS), airbags, steering, doors and lights, air conditioning, dashboard, parking sensors and cruise control each keep their own list of problems, and need a different kind of request to read.';

/** The same note in the standard words, for the shared report. */
export const NOT_CHECKED_STANDARD =
  'Not checked: only the emission-related OBD-II control units (engine, transmission) were read. Other modules (ABS, SRS, body control, HVAC, instrument cluster, parking assist, ACC radar) keep their own DTC memory and need manufacturer-specific diagnostic requests.';

/** The note on the screen once the other computers were read too. */
export const NOT_CHECKED_WITH_MODULES =
  'Not checked: the maker’s own deeper tests, settings and live readings from the other computers. This report lists the problems each computer has saved.';

export const NOT_CHECKED_WITH_MODULES_STANDARD =
  'Not checked: manufacturer-specific diagnostics (coding, adaptations, live data and routines) of the other control units. Their stored DTCs were read with UDS service 0x19.';
