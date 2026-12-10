/**
 * Le profil certification (TOEIC) est-il ouvert ? Toujours, depuis le 10 décembre 2026.
 *
 * Il était derrière le drapeau PostHog `cert_profile_enabled` (R-09), d'abord ouvert en France seulement. Apple a refusé
 * la 3.2.0 iOS au titre de la règle 2.5.19 (fonctions cachées, « content switching ») : une section entière qui
 * apparaît ou disparaît selon un serveur, le pays ou l'arrivée des drapeaux est exactement ce que la règle vise. Le
 * profil fait désormais partie de l'app pour tout le monde, sans interrupteur distant. Ne pas remettre de drapeau
 * distant devant une section de l'app : une nouvelle section passe par une nouvelle version soumise aux stores.
 */
export function profilCertificationOuvert(): boolean {
  return true;
}
