let mockCanal: string | null = null;
jest.mock('../version', () => ({ lireVersion: () => ({ version: '3.2.0', build: '25', canal: mockCanal, miseAJour: null, publiee: null }) }));

import { modeDeveloppement } from '../developpement';

// Refus Apple 2.5.19 (9 décembre 2026) : aucun outil de développement dans un binaire des stores.
describe('modeDeveloppement hors __DEV__', () => {
  const devOrigine = (global as { __DEV__?: boolean }).__DEV__;
  const apercuOrigine = process.env.EXPO_PUBLIC_APERCU;
  beforeEach(() => {
    (global as { __DEV__?: boolean }).__DEV__ = false;
    delete process.env.EXPO_PUBLIC_APERCU;
  });
  afterAll(() => {
    (global as { __DEV__?: boolean }).__DEV__ = devOrigine;
    if (apercuOrigine === undefined) delete process.env.EXPO_PUBLIC_APERCU;
    else process.env.EXPO_PUBLIC_APERCU = apercuOrigine;
  });

  it('canal production : fermé, même si EXPO_PUBLIC_APERCU vaut 1', () => {
    mockCanal = 'production';
    process.env.EXPO_PUBLIC_APERCU = '1';
    expect(modeDeveloppement()).toBe(false);
  });

  it('canal production sans aperçu : fermé', () => {
    mockCanal = 'production';
    expect(modeDeveloppement()).toBe(false);
  });

  it('canal preview : ouvert', () => {
    mockCanal = 'preview';
    expect(modeDeveloppement()).toBe(true);
  });

  it('sans canal, aperçu demandé : ouvert', () => {
    mockCanal = null;
    process.env.EXPO_PUBLIC_APERCU = '1';
    expect(modeDeveloppement()).toBe(true);
  });

  it('sans canal ni aperçu : fermé', () => {
    mockCanal = null;
    expect(modeDeveloppement()).toBe(false);
  });
});
