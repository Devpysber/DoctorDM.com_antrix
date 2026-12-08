import { describe, expect, it, vi } from 'vitest';
import {
  cidFromMapsUri,
  nameSimilarity,
  pickMatch,
  pinCodes,
  searchQuery,
  textSearch,
  TEXT_SEARCH_FIELDS,
  type BranchToResolve,
} from './places';

const branch: BranchToResolve = {
  branchId: 'b1',
  institutionName: 'Sunrise Dental Clinic',
  addressLine: '12 MG Road, Fort',
  cityName: 'Mumbai',
  postalCode: '400001',
  latitude: null,
  longitude: null,
  cids: ['1234567890123'],
};

describe('place matching', () => {
  it('reads the CID from a Google Maps URL', () => {
    expect(cidFromMapsUri('https://maps.google.com/?cid=1234567890123')).toBe('1234567890123');
    expect(cidFromMapsUri('https://maps.google.com/?q=x&cid=987654321&g=1')).toBe('987654321');
    expect(cidFromMapsUri('https://maps.google.com/?q=x')).toBeUndefined();
  });

  it('finds PIN codes, with or without the space', () => {
    expect(pinCodes('Fort, Mumbai, Maharashtra 400 001, India')).toEqual(['400001']);
    expect(pinCodes('Andheri West, Mumbai 400058')).toEqual(['400058']);
  });

  it('ignores generic words when comparing names', () => {
    expect(nameSimilarity('Sunrise Dental Clinic', 'Sunrise Dental Care')).toBe(1);
    expect(nameSimilarity('City Hospital', 'Apollo Hospital')).toBe(0);
  });

  it('prefers the candidate with our CID', () => {
    const r = pickMatch(branch, [
      { id: 'A', name: 'Sunrise Dental', address: 'Mumbai 400001' },
      {
        id: 'B',
        name: 'Different name',
        address: 'x',
        googleMapsUri: 'https://maps.google.com/?cid=1234567890123',
      },
    ]);
    expect(r).toEqual({ matched: true, placeId: 'B', how: 'cid' });
  });

  it('matches on PIN code and name', () => {
    const r = pickMatch({ ...branch, cids: [] }, [
      {
        id: 'A',
        name: 'Sunrise Dental Clinic & Implant Centre',
        address: 'MG Road, Fort, Mumbai, Maharashtra 400001, India',
      },
    ]);
    expect(r).toEqual({ matched: true, placeId: 'A', how: 'name-and-pin' });
  });

  it('refuses a same-name place in another PIN code', () => {
    const r = pickMatch({ ...branch, cids: [] }, [
      { id: 'A', name: 'Sunrise Dental Clinic', address: 'Pune, Maharashtra 411001, India' },
    ]);
    expect(r).toEqual({ matched: false, reason: 'NO_CONFIDENT_MATCH' });
  });

  it('refuses a tie rather than guessing', () => {
    const r = pickMatch({ ...branch, cids: [] }, [
      { id: 'A', name: 'Sunrise Dental', address: 'Mumbai 400001' },
      { id: 'B', name: 'Sunrise Dental', address: 'Mumbai 400001' },
    ]);
    expect(r.matched).toBe(false);
  });

  it('reports no results', () => {
    expect(pickMatch(branch, [])).toEqual({ matched: false, reason: 'NO_RESULTS' });
  });
});

describe('textSearch', () => {
  it('asks only for the fields needed to match, biased to India', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          places: [
            { id: 'P1', displayName: { text: 'Sunrise' }, formattedAddress: 'Mumbai 400001' },
          ],
        }),
      ),
    );
    const got = await textSearch({ ...branch, latitude: 18.9, longitude: 72.8 }, 'KEY', fetchFn);
    expect(got).toEqual([
      { id: 'P1', name: 'Sunrise', address: 'Mumbai 400001', googleMapsUri: undefined },
    ]);
    const [, init] = fetchFn.mock.calls[0]!;
    expect(init.headers['X-Goog-FieldMask']).toBe(TEXT_SEARCH_FIELDS);
    expect(init.headers['X-Goog-Api-Key']).toBe('KEY');
    const body = JSON.parse(init.body);
    expect(body.textQuery).toBe(searchQuery(branch));
    expect(body.regionCode).toBe('in');
    expect(body.locationBias.circle.center).toEqual({ latitude: 18.9, longitude: 72.8 });
  });

  it('throws on an HTTP error', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('denied', { status: 403 }));
    await expect(textSearch(branch, 'KEY', fetchFn)).rejects.toThrow(/403/);
  });
});
