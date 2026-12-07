import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import { suivre } from '../analytics';
import {
  CLE_PROPOSITION_STORE,
  comparerVersions,
  doitProposer,
  moduleStore,
  noterProposition,
  ouvrirAppStore,
  useMiseAJourStore,
  verifierStore,
  versionAppStore,
  type ModuleStore,
} from '../miseAJourStore';

jest.mock('../analytics', () => ({ suivre: jest.fn() }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '3.2.0' }));
// Aucun mock d'`expo-modules-core` (il casserait expo-file-system) : le hook reçoit le module par `chargerModule`.
const optionnel = jest.fn((): ModuleStore | null => null);
const suivi = suivre as jest.Mock;

function faux(res: Awaited<ReturnType<ModuleStore['checkForUpdate']>>): ModuleStore & { startUpdate: jest.Mock } {
  return { checkForUpdate: jest.fn(async () => res), startUpdate: jest.fn(async () => true), addListener: jest.fn(() => ({ remove: jest.fn() })) };
}

/** Réponse de la recherche iTunes : version par pays (clé '' = sans pays). */
function itunes(parPays: Record<string, string | null>) {
  return jest.fn(async (url: string) => {
    const pays = /country=(\w+)/.exec(url)?.[1] ?? '';
    const v = parPays[pays];
    return { ok: true, json: async () => ({ resultCount: v ? 1 : 0, results: v ? [{ version: v }] : [] }) };
  });
}

const os = Platform.OS;
function plateforme(p: 'android' | 'ios') {
  Object.defineProperty(Platform, 'OS', { value: p, configurable: true });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  optionnel.mockReset();
  optionnel.mockReturnValue(null);
  suivi.mockClear();
});
afterAll(() => Object.defineProperty(Platform, 'OS', { value: os, configurable: true }));

describe('comparerVersions', () => {
  it('compare numériquement, segment par segment', () => {
    expect(comparerVersions('3.3.0', '3.2.0')).toBeGreaterThan(0);
    expect(comparerVersions('3.10.0', '3.9.9')).toBeGreaterThan(0);
    expect(comparerVersions('3.2', '3.2.0')).toBe(0);
    expect(comparerVersions('3.1.1', '3.2.0')).toBeLessThan(0);
  });
});

describe('moduleStore', () => {
  it('renvoie null quand le binaire n’embarque pas le module (binaires jusqu’à la 3.2.0), sans lever', () => {
    expect(moduleStore()).toBeNull();
  });
});

describe('versionAppStore', () => {
  it('cherche d’abord dans le pays de l’appareil, puis sans pays', async () => {
    const r = itunes({ cm: '3.3.0' });
    expect(await versionAppStore(r, 'CM')).toBe('3.3.0');
    expect(r).toHaveBeenCalledTimes(1);
    expect(r.mock.calls[0][0]).toContain('id=6744586289&country=cm');

    const r2 = itunes({ '': '3.4.0' });
    expect(await versionAppStore(r2, 'SN')).toBe('3.4.0');
    expect(r2).toHaveBeenCalledTimes(2);
  });

  it('null si rien n’est trouvé ou si le réseau échoue', async () => {
    expect(await versionAppStore(itunes({}), null)).toBeNull();
    expect(await versionAppStore(jest.fn(async () => { throw new Error('hors ligne'); }), 'CM')).toBeNull();
    expect(await versionAppStore(jest.fn(async () => ({ ok: false, json: async () => ({}) })), 'CM')).toBeNull();
  });
});

describe('verifierStore', () => {
  it('Android : rien sans module natif', async () => {
    expect(await verifierStore({ plateforme: 'android', module: null, versionInstallee: '3.2.0' })).toEqual({ disponible: false, versionStore: null });
  });

  it('Android : version disponible selon Google Play, sauf mise à jour déjà en cours ou erreur', async () => {
    expect(await verifierStore({ plateforme: 'android', module: faux({ updateAvailable: true, storeVersion: '80' }), versionInstallee: '3.2.0' })).toEqual({ disponible: true, versionStore: '80' });
    expect((await verifierStore({ plateforme: 'android', module: faux({ updateAvailable: true, updateInProgress: true }), versionInstallee: '3.2.0' })).disponible).toBe(false);
    const casse = faux({ updateAvailable: true });
    casse.checkForUpdate = jest.fn(async () => { throw new Error('Play absent'); });
    expect((await verifierStore({ plateforme: 'android', module: casse, versionInstallee: '3.2.0' })).disponible).toBe(false);
  });

  it('iOS : compare la version installée à celle de l’App Store, sans module natif', async () => {
    expect(await verifierStore({ plateforme: 'ios', module: null, versionInstallee: '3.2.0', rechercher: itunes({ cm: '3.3.0' }), pays: 'CM' })).toEqual({ disponible: true, versionStore: '3.3.0' });
    expect((await verifierStore({ plateforme: 'ios', module: null, versionInstallee: '3.2.0', rechercher: itunes({ cm: '3.2.0' }), pays: 'CM' })).disponible).toBe(false);
    expect((await verifierStore({ plateforme: 'ios', module: null, versionInstallee: '3.3.0', rechercher: itunes({ cm: '3.2.0' }), pays: 'CM' })).disponible).toBe(false);
    expect((await verifierStore({ plateforme: 'ios', module: null, versionInstallee: null, rechercher: itunes({ cm: '3.3.0' }), pays: 'CM' })).disponible).toBe(false);
  });

  it('web : jamais', async () => {
    expect((await verifierStore({ plateforme: 'web', module: null, versionInstallee: '3.2.0' })).disponible).toBe(false);
  });
});

describe('cadence', () => {
  it('une même version n’est reproposée qu’après 3 jours ; une nouvelle version tout de suite', async () => {
    const t0 = new Date('2026-12-07T10:00:00Z');
    expect(await doitProposer('3.3.0', t0)).toBe(true);
    await noterProposition('3.3.0', t0);
    expect(JSON.parse((await AsyncStorage.getItem(CLE_PROPOSITION_STORE)) ?? '{}')).toEqual({ version: '3.3.0', le: t0.toISOString() });
    expect(await doitProposer('3.3.0', new Date('2026-12-09T10:00:00Z'))).toBe(false);
    expect(await doitProposer('3.3.0', new Date('2026-12-10T10:00:00Z'))).toBe(true);
    expect(await doitProposer('3.4.0', new Date('2026-12-07T11:00:00Z'))).toBe(true);
  });

  it('un stockage illisible ne bloque pas la proposition', async () => {
    await AsyncStorage.setItem(CLE_PROPOSITION_STORE, 'pas du json');
    expect(await doitProposer('3.3.0')).toBe(true);
  });
});

describe('ouvrirAppStore', () => {
  it('feuille Apple par le module, sinon lien vers l’App Store', async () => {
    const ouvrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    const m = faux({ updateAvailable: true });
    await ouvrirAppStore(m);
    expect(m.startUpdate).toHaveBeenCalled();
    expect(ouvrir).not.toHaveBeenCalled();

    await ouvrirAppStore(null);
    expect(ouvrir).toHaveBeenCalledWith('itms-apps://apps.apple.com/app/id6744586289');

    m.startUpdate.mockRejectedValueOnce(new Error('AppStoreID absent'));
    ouvrir.mockRejectedValueOnce(new Error('pas d’App Store'));
    await ouvrirAppStore(m);
    expect(ouvrir).toHaveBeenLastCalledWith('https://apps.apple.com/app/id6744586289');
    ouvrir.mockRestore();
  });
});

describe('useMiseAJourStore', () => {
  it('Android : ouvre la feuille Google Play (flexible par défaut) une fois, et note la proposition', async () => {
    plateforme('android');
    const m = faux({ updateAvailable: true, storeVersion: '80' });
    optionnel.mockReturnValue(m);
    const { result } = await renderHook(() => useMiseAJourStore({ bloque: false, activee: true, chargerModule: optionnel }));
    await waitFor(() => expect(m.startUpdate).toHaveBeenCalledWith(undefined));
    expect(result.current.visible).toBe(false);
    expect(suivi).toHaveBeenCalledWith('maj_store_proposee', { plateforme: 'android', version_store: '80' });
    await waitFor(async () => expect(await doitProposer('80')).toBe(false));
    expect(m.addListener).toHaveBeenCalledWith('updateCancelled', expect.any(Function));
  });

  it('Android : attend que rien ne bloque l’écran (feuille OTA, reprise de compte)', async () => {
    plateforme('android');
    const m = faux({ updateAvailable: true, storeVersion: '80' });
    optionnel.mockReturnValue(m);
    const { rerender } = await renderHook(({ bloque }: { bloque: boolean }) => useMiseAJourStore({ bloque, activee: true, chargerModule: optionnel }), { initialProps: { bloque: true } });
    await waitFor(() => expect(m.checkForUpdate).toHaveBeenCalled());
    expect(m.startUpdate).not.toHaveBeenCalled();
    await rerender({ bloque: false });
    await waitFor(() => expect(m.startUpdate).toHaveBeenCalledTimes(1));
  });

  it('Android : rien sans module natif ni quand c’est désactivé', async () => {
    plateforme('android');
    const { result } = await renderHook(() => useMiseAJourStore({ bloque: false, activee: true, chargerModule: optionnel }));
    expect(result.current.visible).toBe(false);
    const m = faux({ updateAvailable: true, storeVersion: '80' });
    optionnel.mockReturnValue(m);
    await renderHook(() => useMiseAJourStore({ bloque: false, activee: false, chargerModule: optionnel }));
    expect(m.checkForUpdate).not.toHaveBeenCalled();
  });

  it('iOS : affiche la feuille, « Plus tard » la ferme et compte le report une seule fois', async () => {
    plateforme('ios');
    const fetchAvant = global.fetch;
    global.fetch = itunes({ '': '3.3.0', fr: '3.3.0' }) as unknown as typeof fetch;
    try {
      const { result } = await renderHook(() => useMiseAJourStore({ bloque: false, activee: true, chargerModule: optionnel }));
      await waitFor(() => expect(result.current.visible).toBe(true));
      expect(result.current.versionStore).toBe('3.3.0');
      await act(async () => {
        result.current.plusTard();
        result.current.plusTard();
      });
      expect(result.current.visible).toBe(false);
      expect(suivi.mock.calls.filter(([nom]) => nom === 'maj_store_reportee')).toHaveLength(1);
    } finally {
      global.fetch = fetchAvant;
    }
  });

  it('iOS : « Mettre à jour » ouvre l’App Store', async () => {
    plateforme('ios');
    const fetchAvant = global.fetch;
    global.fetch = itunes({ '': '3.3.0' }) as unknown as typeof fetch;
    const ouvrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    try {
      const { result } = await renderHook(() => useMiseAJourStore({ bloque: false, activee: true, chargerModule: optionnel }));
      await waitFor(() => expect(result.current.visible).toBe(true));
      await act(async () => {
        await result.current.mettreAJour();
      });
      expect(result.current.visible).toBe(false);
      expect(ouvrir).toHaveBeenCalledWith('itms-apps://apps.apple.com/app/id6744586289');
      expect(suivi).toHaveBeenCalledWith('maj_store_acceptee', { plateforme: 'ios' });
    } finally {
      global.fetch = fetchAvant;
      ouvrir.mockRestore();
    }
  });
});
