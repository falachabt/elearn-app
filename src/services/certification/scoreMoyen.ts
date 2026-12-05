import { chargerPageStats } from './stats';

/**
 * Score moyen actuel (« Score estimé » de la page Statistiques, période « Tout ») : c'est le seul chiffre affiché
 * comme score sur l'accueil et sur le profil. Jamais le meilleur score ni le dernier test (ils sont ailleurs).
 * Plafonné à l'échelle de l'examen ; `null` sans estimation.
 */
export async function chargerScoreMoyen(): Promise<number | null> {
  const r = await chargerPageStats(0);
  const valeur = r.stats.score?.valeur ?? null;
  return valeur === null ? null : Math.min(valeur, r.scoreMax);
}
