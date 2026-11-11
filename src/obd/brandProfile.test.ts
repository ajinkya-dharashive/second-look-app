import { GENERIC_PROFILE, guessRoleFromCodes, makeOfCheck, PROFILES, profileFor, roleFromAbbreviation, roleFromAddress, roleFromDataSet } from './brandProfile';
import { moduleName, moduleTitle } from './modulesReport';
import type { ModuleFound } from './modulesScan';
import { quickCandidateIds } from './modulesScan';

describe('profileFor', () => {
  test.each([
    ['Skoda', 'vwGroup'],
    ['Volkswagen', 'vwGroup'],
    ['Audi', 'vwGroup'],
    ['Tata', 'tata'],
    ['MG', 'mg'],
    ['Maruti Suzuki', 'suzuki'],
    ['Suzuki', 'suzuki'],
    ['Toyota', 'toyota'],
    ['Honda', 'honda'],
    ['Hyundai', 'hyundai'],
    ['Kia', 'hyundai'],
  ])('%s uses the %s profile', (make, id) => expect(profileFor(make).id).toBe(id));

  test('a make we do not know, or none, uses the generic profile', () => {
    expect(profileFor('Bugatti')).toBe(GENERIC_PROFILE);
    expect(profileFor(null)).toBe(GENERIC_PROFILE);
    expect(profileFor('')).toBe(GENERIC_PROFILE);
  });

  test('every make is claimed by one profile only', () => {
    const all = PROFILES.flatMap((p) => p.makes);
    expect(new Set(all).size).toBe(all.length);
  });

  test('only the VW group has names so far, and each one was confirmed on a car', () => {
    for (const p of PROFILES) {
      if (p.id === 'vwGroup') expect(p.roles.length).toBeGreaterThan(10);
      else expect(p.roles).toEqual([]);
      for (const r of p.roles) expect(r.source).toBe('scan');
    }
  });
});

describe('roleFromDataSet', () => {
  test('finds a role whichever make the VIN gave, because the data-set name says what it is', () => {
    expect(roleFromDataSet('EV_DashBoardVDDMQBAB', 'Skoda')?.plain).toBe('Instrument cluster (dashboard)');
    expect(roleFromDataSet('EV_DashBoardVDDMQBAB', 'Honda')?.plain).toBe('Instrument cluster (dashboard)');
    expect(roleFromDataSet('EV_DashBoardVDDMQBAB', null)?.plain).toBe('Instrument cluster (dashboard)');
  });
  test('null for nothing or something unknown', () => {
    expect(roleFromDataSet(null)).toBeNull();
    expect(roleFromDataSet('SOMETHING_ELSE', 'Toyota')).toBeNull();
  });
});

describe('guessRoleFromCodes', () => {
  test('a computer whose codes are all one kind gets a rough job, marked as a guess', () => {
    expect(guessRoleFromCodes(['C1010', 'C1234'])).toBe('Chassis computer (guessed from its codes)');
    expect(guessRoleFromCodes(['B1000'])).toBe('Body computer (guessed from its codes)');
    expect(guessRoleFromCodes(['P0300', 'P0171'])).toBe('Powertrain computer (guessed from its codes)');
  });
  test('network codes say nothing, and mixed or no codes give no guess', () => {
    expect(guessRoleFromCodes(['U1008', 'C1010'])).toBe('Chassis computer (guessed from its codes)');
    expect(guessRoleFromCodes(['U1008', 'U1011'])).toBeNull();
    expect(guessRoleFromCodes(['C1010', 'B1000'])).toBeNull();
    expect(guessRoleFromCodes([])).toBeNull();
  });
});

describe('naming a computer', () => {
  const found = (requestId: string, identity: ModuleFound['identity'], sae: string[]): ModuleFound => ({
    requestId,
    responseId: requestId,
    positive: true,
    identity,
    read: { kind: 'faults', dtcs: sae.map((s) => ({ raw: '000000', sae: s, failureType: '00', status: 0x01 })) },
  });

  test('the table beats the unit’s own name, which beats a guess', () => {
    expect(moduleTitle(found('713', { name: 'ESC', partNumber: null, dataSet: 'EV_Brake1UDSContiMK100ESP' }, ['C1010']), 'Skoda')).toBe('Brakes (ABS and stability control)');
    expect(moduleTitle(found('713', { name: 'ESC', partNumber: null, dataSet: 'EV_Other' }, ['C1010']))).toBe('Brakes (ABS and stability control)');
    expect(moduleTitle(found('7AA', { name: 'XYZ-9', partNumber: null, dataSet: 'EV_Other' }, ['C1010']))).toBe('XYZ-9');
    expect(moduleTitle(found('713', undefined, ['C1010']), 'Honda')).toBe('Chassis computer (guessed from its codes)');
    expect(moduleTitle(found('713', undefined, []), 'Honda')).toBe('Car computer (name not known)');
  });

  test('the engine and gearbox keep their names on every make', () => {
    expect(moduleName('7E0', undefined, { make: 'Toyota' })).toBe('Engine computer');
    expect(moduleName('7E1', undefined, { make: 'Tata' })).toBe('Gearbox computer');
  });
});

describe('makeOfCheck', () => {
  test('reads the make from the VIN', () => {
    expect(makeOfCheck({ vin: 'TMBBJHNE1EA007565' })).toBe('Skoda');
    expect(makeOfCheck({ vin: null })).toBeNull();
    expect(makeOfCheck({ vin: 'TMBBJHNE1EA007565', vinInfo: { make: 'Honda' } })).toBe('Honda');
  });
});

describe('quickCandidateIds with a profile’s own ranges', () => {
  test('uses the ranges it is given, each once, never the answer addresses', () => {
    const ids = quickCandidateIds([[0x7e0, 0x7ef], [0x7e0, 0x7e2]]);
    expect(ids).toEqual(['7E0', '7E1', '7E2', '7E3', '7E4', '7E5', '7E6', '7E7']);
  });
});

describe('naming from the address, for a make with a fixed layout', () => {
  test.each([
    ['710', 'CAN gateway'],
    ['713', 'Brakes (ABS and stability control)'],
    ['714', 'Instrument cluster (dashboard)'],
    ['746', 'Air conditioning and heating'],
    ['74A', 'Driver door electronics'],
  ])('%s on a Skoda is %s', (id, plain) => expect(roleFromAddress(id, 'Skoda')).toBe(plain));

  test('the same address on another make, or an unknown one, is not named', () => {
    expect(roleFromAddress('713', 'Honda')).toBeNull();
    expect(roleFromAddress('713', null)).toBeNull();
    expect(roleFromAddress('7AA', 'Skoda')).toBeNull();
  });

  test('every address in the table was confirmed on a car', () => {
    for (const a of Object.values(PROFILES.find((p) => p.id === 'vwGroup')?.addresses ?? {})) expect(a.source).toBe('scan');
  });
});

describe('standard abbreviations in a computer’s own name', () => {
  test.each([
    ['BCM MQBAB H', 'Body control'],
    ['ESC', 'Brakes (ABS and stability control)'],
    ['KOMBI', 'Instrument cluster (dashboard)'],
    ['Airbag VW20', 'Airbags (SRS)'],
    ['EMS', 'Engine computer'],
    ['ipc-gen2', 'Instrument cluster (dashboard)'],
    ['PDC', 'Parking assistant'],
  ])('%s is %s', (name, plain) => expect(roleFromAbbreviation(name)).toBe(plain));

  test('only whole words count', () => {
    expect(roleFromAbbreviation('ESCAPE')).toBeNull();
    expect(roleFromAbbreviation('')).toBeNull();
    expect(roleFromAbbreviation(null)).toBeNull();
  });

  test('moduleName uses them when the table does not know the unit', () => {
    expect(moduleName('7A0', { name: 'BCM', partNumber: null, dataSet: null }, { make: 'Hyundai' })).toBe('Body control');
    expect(moduleName('7A0', { name: 'Whatever', partNumber: null, dataSet: null }, { make: 'Hyundai' })).toBe('Whatever');
  });
});
