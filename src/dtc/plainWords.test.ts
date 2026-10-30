import { leftoverJargon, plainWords, shorten } from './plainWords';

describe('plainWords', () => {
  test('replaces common abbreviations with everyday words', () => {
    expect(plainWords('The ECM sets the MIL when the EGR valve sticks.')).toBe(
      'The engine computer sets the check engine light when the exhaust recirculation valve sticks.',
    );
  });
  test('handles the longer phrase before the shorter one', () => {
    expect(plainWords('An NTC thermistor reads the temperature.')).toBe('An temperature-sensing part reads the temperature.');
    expect(plainWords('The CAN bus and the LIN line.')).toBe('The data network and the data network line.');
  });
  test('a bare NTC reads naturally with its article', () => {
    expect(plainWords('As with every NTC sensor, low voltage means hot. It is usually an NTC in the tray.')).toBe(
      'As with every temperature sensor, low voltage means hot. It is usually a temperature-sensing part in the tray.',
    );
  });
  test('only whole words are replaced', () => {
    expect(plainWords('EVAPORATION and ABSOLUTE stay as they are')).toBe('EVAPORATION and ABSOLUTE stay as they are');
    expect(plainWords('You can go')).toBe('You can go');
  });
  test('brand shorthand is spelled out', () => {
    expect(plainWords('GM and VW and FCA')).toBe('General Motors and Volkswagen and Fiat Chrysler');
  });
  test('does not say the same computer twice', () => {
    expect(plainWords('Lost link with ECM/PCM "A"')).toBe('Lost link with engine computer "A"');
  });
  test('spells out the data bus', () => {
    expect(plainWords('stopped on the vehicle data bus')).toBe('stopped on the data network');
  });
  test('tidies spacing', () => {
    expect(plainWords('the   ECM  ')).toBe('the engine computer');
  });
});

describe('leftoverJargon', () => {
  test('nothing left after the glossary for common text', () => {
    expect(leftoverJargon(plainWords('The ECM and the TCM talk over CAN.'))).toEqual([]);
  });
  test('reports abbreviations the glossary does not know', () => {
    expect(leftoverJargon('The IMRC and the AFCM disagree.').sort()).toEqual(['AFCM', 'IMRC']);
  });
  test('ignores trouble codes and names a driver knows', () => {
    expect(leftoverJargon('See P0420 and U0100 on a V6 TDI with CNG.')).toEqual([]);
  });
});

describe('shorten', () => {
  test('keeps whole sentences within the limit', () => {
    expect(shorten('One short. Two short. Three is quite a bit longer than the rest.', 30)).toBe('One short. Two short.');
  });
  test('always keeps the first sentence even when it is long', () => {
    const long = 'A'.repeat(50) + '. Second.';
    expect(shorten(long, 20)).toBe('A'.repeat(50) + '.');
  });
  test('text with no full stop is returned whole', () => {
    expect(shorten('no full stop here', 100)).toBe('no full stop here');
  });
});
