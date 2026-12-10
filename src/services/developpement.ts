import { lireVersion } from './version';

/**
 * Le build autorise-t-il les outils de développement ? Vrai en développement, sur le canal EAS « preview », ou quand
 * l'aperçu est demandé (`EXPO_PUBLIC_APERCU=1`).
 *
 * Ce test était dupliqué à plusieurs endroits (suppression immédiate de compte, écran de mise à jour). Il est
 * centralisé ici pour qu'un nouvel outil ne puisse pas l'oublier : ces fonctions ne doivent **jamais** être actives
 * sur un build de production. Un binaire du canal « production » (celui des stores) les ferme toujours, même si
 * `EXPO_PUBLIC_APERCU` avait été posé par erreur au build (refus Apple 2.5.19 du 9 décembre 2026, fonctions cachées).
 */
export function modeDeveloppement(): boolean {
  if (__DEV__) return true;
  let canal: string | null = null;
  try {
    canal = lireVersion().canal;
  } catch {
    canal = null;
  }
  if (canal === 'production') return false;
  if (process.env.EXPO_PUBLIC_APERCU === '1') return true;
  return canal === 'preview';
}
