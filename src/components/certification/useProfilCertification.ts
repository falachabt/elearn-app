import { profilCertificationOuvert } from '@/services/certification/drapeau';

/**
 * Le profil certification est-il ouvert ? Toujours (voir `profilCertificationOuvert`) : plus aucun drapeau distant, donc
 * plus de section qui apparaît après coup quand le serveur répond.
 */
export function useProfilCertification(): boolean {
  return profilCertificationOuvert();
}
