import { useTraduction } from '@/i18n/useTraduction';
import { useMiseAJour } from '@/services/miseAJour';
import { useMiseAJourStore } from '@/services/miseAJourStore';
import { useRepriseInviteEnCours } from '@/services/repriseInvite';

import { FeuilleMiseAJour } from './FeuilleMiseAJour';

/**
 * À monter une fois dans les providers : branche les deux sortes de mise à jour sur la feuille. Ne rend rien sans
 * mise à jour. L'OTA passe en premier ; la nouvelle version du store attend qu'aucune feuille OTA ne soit ouverte.
 */
export function MiseAJour() {
  const { t } = useTraduction();
  const { etat, obligatoire, changelog, visible, installer, plusTard } = useMiseAJour();
  const repriseEnCours = useRepriseInviteEnCours();
  const otaAffichee = visible && etat !== 'aucune';
  const store = useMiseAJourStore({ bloque: otaAffichee || repriseEnCours });

  if (!otaAffichee && store.visible) {
    return (
      <FeuilleMiseAJour
        etat="disponible"
        titre={t('miseAJour.storeTitre')}
        texte={t('miseAJour.storeTexte')}
        onInstaller={store.mettreAJour}
        onPlusTard={store.plusTard}
      />
    );
  }
  return <FeuilleMiseAJour etat={visible && !repriseEnCours ? etat : 'aucune'} obligatoire={obligatoire} changelog={changelog} onInstaller={installer} onPlusTard={plusTard} />;
}
