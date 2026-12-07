import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import { getLocales } from 'expo-localization';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { ID_APP_STORE } from '@/config/magasins';

import { suivre } from './analytics';

/**
 * Proposition de mise à jour **de la version du store** (demande de Benny, 7 décembre 2026). À ne pas confondre avec
 * `miseAJour.ts`, qui gère les mises à jour OTA (le code JS, sans passer par le store).
 *
 * - Android : feuille native de Google Play (« in-app updates », mode flexible). L'élève accepte, le téléchargement se
 *   fait en fond, puis l'app redémarre sur la nouvelle version. C'est Google Play qui affiche tout.
 * - iOS : Apple n'a pas d'équivalent. On compare la version installée à celle de l'App Store (API de recherche
 *   iTunes, en JavaScript) et on affiche notre feuille « Mise à jour disponible » ; « Mettre à jour » ouvre la fiche.
 *
 * Module natif : `expo-in-app-updates`, chargé par `requireOptionalNativeModule` et **jamais importé** (son point
 * d'entrée appelle `requireNativeModule` au chargement, ce qui planterait au démarrage un binaire qui ne l'embarque pas,
 * voir AGENTS.md §17). Sans le module (binaires jusqu'à la 3.2.0) : rien sur Android, et sur iOS la vérification marche
 * quand même, la fiche s'ouvre alors par un lien.
 *
 * Cadence : une même version du store est proposée au plus une fois tous les `DELAI_RELANCE_JOURS` jours.
 */

export const CLE_PROPOSITION_STORE = 'miseAJourStore.proposition';
export const DELAI_RELANCE_JOURS = 3;
const JOUR_MS = 24 * 60 * 60 * 1000;

export type PlateformeStore = 'android' | 'ios';

export type ResultatStore = {
  /** Une version plus récente existe sur le store. */
  disponible: boolean;
  /** Version proposée : versionCode sur Android, numéro de version (3.3.0) sur iOS. */
  versionStore: string | null;
};

const AUCUNE: ResultatStore = { disponible: false, versionStore: null };

/** API du module natif `ExpoInAppUpdates` (expo-in-app-updates 0.12). */
export type ModuleStore = {
  checkForUpdate: () => Promise<{ updateAvailable: boolean; updateInProgress?: boolean; storeVersion?: string | null }>;
  startUpdate: (typeMiseAJour?: number) => Promise<boolean>;
  addListener?: (evenement: string, ecouteur: (e: unknown) => void) => { remove: () => void };
};

/** Module natif s'il est compilé dans le binaire, sinon null (jamais d'exception). */
export function moduleStore(): ModuleStore | null {
  try {
    const module = requireOptionalNativeModule<ModuleStore>('ExpoInAppUpdates');
    return typeof module?.checkForUpdate === 'function' && typeof module.startUpdate === 'function' ? module : null;
  } catch {
    return null;
  }
}

/** Compare deux versions numériques (3.10.0 > 3.9.2). Renvoie un nombre positif si `a` est plus récente. */
export function comparerVersions(a: string, b: string): number {
  const pa = a.split('.').map((x) => parseInt(x, 10) || 0);
  const pb = b.split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

type Recherche = (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/**
 * Version publiée sur l'App Store. La recherche iTunes ne répond que dans les pays où l'app est en vente : on essaie
 * d'abord le pays de l'appareil (Cameroun, Côte d'Ivoire…), puis la recherche par défaut. Null si rien n'est trouvé.
 */
export async function versionAppStore(rechercher: Recherche = fetch, pays: string | null = paysAppareil()): Promise<string | null> {
  const essais = [pays ? pays.toLowerCase() : null, null].filter((p, i, t) => t.indexOf(p) === i);
  for (const p of essais) {
    try {
      const url = `https://itunes.apple.com/lookup?id=${ID_APP_STORE}${p ? `&country=${p}` : ''}&_=${Date.now()}`;
      const rep = await rechercher(url);
      if (!rep.ok) continue;
      const corps = (await rep.json()) as { results?: { version?: unknown }[] } | null;
      const version = corps?.results?.[0]?.version;
      if (typeof version === 'string' && version) return version;
    } catch {
      // Pas de réseau ou réponse illisible : essai suivant.
    }
  }
  return null;
}

function paysAppareil(): string | null {
  try {
    return getLocales()[0]?.regionCode ?? null;
  } catch {
    return null;
  }
}

/** Le store a-t-il une version plus récente que celle installée ? Ne lève jamais. */
export async function verifierStore(p: {
  plateforme: string;
  module: ModuleStore | null;
  versionInstallee: string | null;
  rechercher?: Recherche;
  pays?: string | null;
}): Promise<ResultatStore> {
  try {
    if (p.plateforme === 'android') {
      if (!p.module) return AUCUNE;
      const res = await p.module.checkForUpdate();
      // Une mise à jour déjà en cours se termine seule : rien à reproposer.
      if (!res.updateAvailable || res.updateInProgress) return AUCUNE;
      return { disponible: true, versionStore: res.storeVersion ?? null };
    }
    if (p.plateforme === 'ios') {
      if (!p.versionInstallee) return AUCUNE;
      const store = await versionAppStore(p.rechercher, p.pays === undefined ? paysAppareil() : p.pays);
      if (!store || comparerVersions(store, p.versionInstallee) <= 0) return AUCUNE;
      return { disponible: true, versionStore: store };
    }
  } catch {
    // Vérification impossible (pas de réseau, Play Store absent) : silencieux, on réessaiera.
  }
  return AUCUNE;
}

type Proposition = { version: string; le: string };

/** Faut-il proposer cette version maintenant ? Non si elle a déjà été proposée il y a moins de `DELAI_RELANCE_JOURS` jours. */
export async function doitProposer(version: string | null, maintenant: Date = new Date()): Promise<boolean> {
  try {
    const brut = await AsyncStorage.getItem(CLE_PROPOSITION_STORE);
    const e = brut ? (JSON.parse(brut) as Partial<Proposition>) : null;
    if (!e || typeof e.le !== 'string' || e.version !== (version ?? '')) return true;
    return (maintenant.getTime() - new Date(e.le).getTime()) / JOUR_MS >= DELAI_RELANCE_JOURS;
  } catch {
    return true;
  }
}

export async function noterProposition(version: string | null, maintenant: Date = new Date()): Promise<void> {
  try {
    await AsyncStorage.setItem(CLE_PROPOSITION_STORE, JSON.stringify({ version: version ?? '', le: maintenant.toISOString() }));
  } catch {
    // Stockage indisponible : au pire, la proposition reviendra plus tôt.
  }
}

/** Ouvre la fiche App Store : feuille Apple si le module est là, sinon lien vers l'app App Store, sinon le site. */
export async function ouvrirAppStore(module: ModuleStore | null): Promise<void> {
  if (module) {
    try {
      if (await module.startUpdate()) return;
    } catch {
      // Feuille impossible (AppStoreID absent, simulateur) : lien.
    }
  }
  try {
    await Linking.openURL(`itms-apps://apps.apple.com/app/id${ID_APP_STORE}`);
  } catch {
    await Linking.openURL(`https://apps.apple.com/app/id${ID_APP_STORE}`).catch(() => undefined);
  }
}

/** Vérification possible : application installée depuis un store, hors développement et hors web. */
export function miseAJourStoreActivee(): boolean {
  return !__DEV__ && (Platform.OS === 'android' || Platform.OS === 'ios');
}

/**
 * Vérifie au démarrage et à chaque retour au premier plan. Quand `bloque` est vrai (feuille OTA ouverte, reprise d'un
 * compte invité), la proposition attend. Sur Android, la feuille Google Play s'ouvre seule ; sur iOS, `visible`
 * passe à vrai et l'appelant affiche la feuille.
 */
export function useMiseAJourStore({
  bloque,
  activee = miseAJourStoreActivee(),
  chargerModule = moduleStore,
}: {
  bloque: boolean;
  activee?: boolean;
  /** Accès au module natif (remplaçable en test). */
  chargerModule?: () => ModuleStore | null;
}) {
  const [trouvee, setTrouvee] = useState<ResultatStore>(AUCUNE);
  // Feuille iOS fermée (« Mettre à jour » ou « Plus tard ») : plus rien jusqu'à la prochaine ouverture de l'app.
  const [fermee, setFermee] = useState(false);
  const fermeeRef = useRef(false);
  const occupe = useRef(false);
  const proposee = useRef<string | null>(null);
  const plateforme: PlateformeStore = Platform.OS === 'ios' ? 'ios' : 'android';

  const verifier = useCallback(async () => {
    if (!activee || occupe.current) return;
    occupe.current = true;
    try {
      const res = await verifierStore({ plateforme: Platform.OS, module: chargerModule(), versionInstallee: Application.nativeApplicationVersion });
      if (res.disponible && (await doitProposer(res.versionStore))) setTrouvee(res);
    } finally {
      occupe.current = false;
    }
  }, [activee, chargerModule]);

  useEffect(() => {
    if (!activee) return;
    verifier();
    const abo = AppState.addEventListener('change', (s) => {
      if (s === 'active') verifier();
    });
    return () => abo.remove();
  }, [activee, verifier]);

  // Android : suivi de la réponse donnée dans la feuille Google Play.
  useEffect(() => {
    if (!activee || Platform.OS !== 'android') return;
    const module = chargerModule();
    if (typeof module?.addListener !== 'function') return;
    const abos = [
      module.addListener('updateDownloaded', () => suivre('maj_store_acceptee', { plateforme: 'android' })),
      module.addListener('updateCancelled', () => suivre('maj_store_reportee', { plateforme: 'android' })),
    ];
    return () => abos.forEach((a) => a.remove());
  }, [activee, chargerModule]);

  // Présentation, une seule fois par version et par ouverture, quand rien d'autre n'occupe l'écran.
  useEffect(() => {
    if (!trouvee.disponible || bloque) return;
    const cle = trouvee.versionStore ?? '';
    if (proposee.current === cle) return;
    proposee.current = cle;
    void noterProposition(trouvee.versionStore);
    suivre('maj_store_proposee', { plateforme, version_store: cle });
    // iOS : la feuille s'affiche d'elle-même (`visible` ci-dessous).
    if (plateforme === 'ios') return;
    // Sans argument : flexible, sauf si la version a la priorité 4 ou 5 dans la Play Console (alors immédiate).
    chargerModule()
      ?.startUpdate(undefined)
      .catch(() => undefined);
  }, [trouvee, bloque, plateforme, chargerModule]);

  const mettreAJour = useCallback(async () => {
    fermeeRef.current = true;
    setFermee(true);
    suivre('maj_store_acceptee', { plateforme: 'ios' });
    await ouvrirAppStore(chargerModule());
  }, [chargerModule]);

  // La feuille appelle aussi `plusTard` en se fermant : on ne compte le report qu'une fois.
  const plusTard = useCallback(() => {
    if (fermeeRef.current) return;
    fermeeRef.current = true;
    setFermee(true);
    suivre('maj_store_reportee', { plateforme: 'ios' });
  }, []);

  const visible = plateforme === 'ios' && trouvee.disponible && !fermee && !bloque;

  return { visible, versionStore: trouvee.versionStore, mettreAJour, plusTard, verifier };
}
