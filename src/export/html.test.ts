import type { FullCheckResult } from '../obd/fullScan';
import type { ModulesResult } from '../obd/modulesScan';
import { SECTIONS } from '../report/sections';
import fixture from '../report/__fixtures__/fullReport.fixture.json';
import { esc } from './escape';
import { buildHtmlReport, HTML_RENDERERS } from './html';
import { buildModulesHtml } from './modulesHtml';

const now = new Date(Date.UTC(2026, 10, 8, 10, 0, 0));
const full = (fixture as Record<string, unknown>)['twoCodes-json'] as FullCheckResult;
const empty = (fixture as Record<string, unknown>)['noCodes-json'] as FullCheckResult;

describe('buildHtmlReport', () => {
  test('is a complete, self-contained page with a disclaimer and no external references', () => {
    const html = buildHtmlReport(full, { vehicle: '2016 Honda City', now });
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('2016 Honda City');
    expect(html).toContain('not a diagnosis');
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/<(img|link|script)\b/i);
  });

  test('every section in SECTIONS appears: with a renderer, or as its text in a block', () => {
    const ctx = { vehicle: 'Car', now };
    const html = buildHtmlReport(full, ctx);
    for (const s of SECTIONS) {
      const lines = s.text(full, ctx);
      if (lines.length === 0) continue;
      if (HTML_RENDERERS[s.id]) expect(HTML_RENDERERS[s.id](full, ctx)).not.toBe('');
      else expect(html).toContain(esc(lines.join('\n')));
    }
    for (const e of [...full.stored, ...full.pending]) expect(html).toContain(esc(e.code));
  });

  test('escapes a <script> in the vehicle name', () => {
    const html = buildHtmlReport(full, { vehicle: '<script>alert(1)</script>"&', now });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&quot;&amp;');
  });

  test('escapes a hostile VIN', () => {
    const html = buildHtmlReport({ ...full, vin: '<b onload=x>' }, { vehicle: null, now });
    expect(html).not.toContain('<b onload');
    expect(html).toContain('&lt;b onload=x&gt;');
  });

  test('leaves the VIN out when asked', () => {
    const r = { ...full, vin: 'ABCDEFGH123456789' };
    expect(buildHtmlReport(r, { vehicle: null, now })).toContain('ABCDEFGH123456789');
    expect(buildHtmlReport(r, { vehicle: null, now }, { includeVin: false })).not.toContain('ABCDEFGH123456789');
  });

  test('an empty result (no codes, no live data) still renders', () => {
    const r: FullCheckResult = { ...empty, stored: [], pending: [], permanent: [], live: [], freeze: null, status: null, responders: [], batteryVolts: null };
    const html = buildHtmlReport(r, { vehicle: null, now });
    expect(html).toContain('None.');
    expect(html).toContain('None reported.');
    expect(html).toContain('</html>');
  });
});

describe('buildModulesHtml', () => {
  const base: ModulesResult = { timestamp: now.getTime(), protocol: 'ISO 15765-4 (CAN 11/500)', scannable: true, probed: 10, cancelled: false, modules: [] };

  test('lists units and codes, escaped', () => {
    const r: ModulesResult = {
      ...base,
      modules: [
        { requestId: '7E0', responseId: '7E8', positive: true, read: { kind: 'faults', dtcs: [{ raw: 'P01710A', sae: 'P0171', failureType: '0A', status: 0x09 }] } },
        { requestId: '7B0', responseId: '7B8', positive: true, read: { kind: 'refused', code: 0x11 } },
      ],
    } as ModulesResult;
    const html = buildModulesHtml(r, '<i>Car</i>', now);
    expect(html).toContain('P01710A');
    expect(html).toContain('Engine control unit (ECU)');
    expect(html).toContain('NRC 0x11');
    expect(html).not.toContain('<i>Car</i>');
  });

  test('not scannable and empty cases render', () => {
    expect(buildModulesHtml({ ...base, scannable: false }, null, now)).toContain('does not use 11-bit CAN');
    expect(buildModulesHtml(base, null, now)).toContain('0 control units responded');
  });
});
