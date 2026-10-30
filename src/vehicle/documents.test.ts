import { addDocPhoto, cleanDocs, docPhotos, MAX_DOC_PHOTOS, removeDocPhoto, removeVehicleDocs, vehicleDocPhotos } from './documents';

describe('document photos', () => {
  test('adds up to the limit and ignores repeats', () => {
    let docs = {};
    for (const n of ['a', 'b', 'c', 'd', 'e']) docs = addDocPhoto(docs, 'v1', 'rc', n);
    expect(docPhotos(docs, 'v1', 'rc')).toHaveLength(MAX_DOC_PHOTOS);
    expect(addDocPhoto(docs, 'v1', 'rc', 'a')).toBe(docs);
  });

  test('keeps vehicles and kinds apart and does not change the input', () => {
    const base = addDocPhoto({}, 'v1', 'rc', 'a');
    const next = addDocPhoto(base, 'v2', 'puc', 'b');
    expect(docPhotos(next, 'v1', 'rc')).toEqual(['a']);
    expect(docPhotos(next, 'v2', 'puc')).toEqual(['b']);
    expect(docPhotos(next, 'v1', 'puc')).toEqual([]);
    expect(base).toEqual({ v1: { rc: ['a'] } });
  });

  test('removing the last photo tidies up empty entries', () => {
    let docs = addDocPhoto(addDocPhoto({}, 'v1', 'rc', 'a'), 'v1', 'puc', 'b');
    docs = removeDocPhoto(docs, 'v1', 'rc', 'a');
    expect(docs).toEqual({ v1: { puc: ['b'] } });
    expect(removeDocPhoto(docs, 'v1', 'puc', 'b')).toEqual({});
  });

  test('lists and drops a vehicle\'s photos', () => {
    const docs = addDocPhoto(addDocPhoto(addDocPhoto({}, 'v1', 'rc', 'a'), 'v1', 'puc', 'b'), 'v2', 'rc', 'c');
    expect(vehicleDocPhotos(docs, 'v1').sort()).toEqual(['a', 'b']);
    expect(removeVehicleDocs(docs, 'v1')).toEqual({ v2: { rc: ['c'] } });
  });
});

describe('cleanDocs', () => {
  test('survives junk', () => {
    expect(cleanDocs(null)).toEqual({});
    expect(cleanDocs([1])).toEqual({});
    expect(cleanDocs({ v1: 'x', v2: { rc: 'no', bogus: ['z'], puc: ['a', 5, '', 'b'] } })).toEqual({ v2: { puc: ['a', 'b'] } });
  });
  test('caps the photos per paper', () => {
    expect(cleanDocs({ v1: { rc: ['1', '2', '3', '4', '5', '6'] } }).v1?.rc).toHaveLength(MAX_DOC_PHOTOS);
  });
});
