import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { fr } from '@/i18n/fr';
import { suivre } from '@/services/analytics';
import { definirApi } from '@/services/certification/api';
import { creerApiFausse } from '@/services/certification/__tests__/apiFausse';
import { LIGNES_SEED } from '@/services/certification/__tests__/fixtures';
import { JOUR } from '@/services/certification/__tests__/fixturesRevision';
import { ecrireMini, lancerMini, lireMini, repondreMini, type EtatMini } from '@/services/certification/miniTest';
import { lireDetail } from '@/services/certification/detailTentative';
import { lireReglages } from '@/services/certification/reglages';
import type { FinTentative, TentativeListee } from '@/services/certification/types';
import { enregistrerProfil } from '@/services/profil';
import { ForcerSombre, useTheme } from '@/theme/ThemeProvider';
import { themes } from '@/theme/theme';

import { BilanMini } from '../BilanMini';
import { MiniRevue } from '../MiniRevue';
import { DetailTentative } from '../DetailTentative';
import { HistoriqueTests } from '../HistoriqueTests';
import { MiniTest } from '../MiniTest';
import { ReglageMini } from '../ReglageMini';
import { TestBientot } from '../TestBientot';
import { TestsToeic } from '../TestsToeic';
import { monter } from './harnais';

const t = fr.certification;
const reglages = lireReglages(LIGNES_SEED);

let mockParams: Record<string, string> = {};
let mockPass = false;
let mockSolde = 12;
let mockCouts: Record<string, number> = { cert_mock_mini_ten: 1, cert_mock_mini_twenty: 2 };
const mockRafraichir = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useFocusEffect: (cb: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => cb(), [cb]);
  },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/services/analytics', () => ({ suivre: jest.fn(), definirProprietesUtilisateur: jest.fn(), drapeauActif: jest.fn(() => true), ecouterDrapeaux: jest.fn(() => () => {}) }));
let mockCompteur = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockCompteur}` }));
jest.mock('expo-audio', () => ({ createAudioPlayer: jest.fn() }));
jest.mock('@/session/CreditsProvider', () => ({
  useCredits: () => ({
    solde: { illimite: mockPass, total: mockSolde, semaine: 0, recompenses: 0, recharge: 25, rechargeHebdo: true, prochaineRecharge: '2026-10-19T00:00:00Z', illimiteJusqua: null, expirationRecompenses: null },
    reglages: { bienvenue: 40, invite: 5, recharge: 25 },
    couts: mockCouts,
    depenser: jest.fn(),
    rafraichir: (...a: unknown[]) => mockRafraichir(...a),
  }),
}));
jest.mock('@gorhom/bottom-sheet', () => {
  const { forwardRef } = jest.requireActual<typeof import('react')>('react');
  const passe = forwardRef(function Feuille({ children }: { children?: React.ReactNode }, _ref: unknown) {
    return children ?? null;
  });
  return {
    __esModule: true,
    default: passe,
    BottomSheetView: ({ children }: { children?: React.ReactNode }) => children ?? null,
    BottomSheetModal: passe,
    BottomSheetModalProvider: ({ children }: { children?: React.ReactNode }) => children ?? null,
    BottomSheetBackdrop: () => null,
    BottomSheetFlatList: () => null,
    BottomSheetTextInput: () => null,
  };
});

let fausse: ReturnType<typeof creerApiFausse>;
const installer = (options: Parameters<typeof creerApiFausse>[0] = {}) => {
  fausse = creerApiFausse(options);
  definirApi(fausse.api);
};
const HORS_LIGNE = { doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'clearInterval', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame'] as ('setTimeout' | 'setInterval' | 'setImmediate' | 'clearTimeout' | 'clearInterval' | 'nextTick' | 'queueMicrotask' | 'requestAnimationFrame' | 'cancelAnimationFrame')[] };

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(`${JOUR}T10:00:00`), ...HORS_LIGNE });
  jest.clearAllMocks();
  mockCompteur = 0;
  mockParams = {};
  mockPass = false;
  mockSolde = 12;
  mockCouts = { cert_mock_mini_ten: 1, cert_mock_mini_twenty: 2 };
  await AsyncStorage.clear();
  await enregistrerProfil({ type: 'certification', exam: 'toeic', pays: 'CM', termine: true });
  installer();
});
afterEach(() => {
  definirApi(null);
  jest.useRealTimers();
});

/** Un test déjà lancé, comme si l'élève était parti en cours de route. */
async function semer(options: { partie?: number | null; longueur?: 10 | 20; reponses?: number; decalageMs?: number } = {}): Promise<EtatMini> {
  const lance = await lancerMini('toeic', options.partie === undefined ? 5 : options.partie, options.longueur ?? 10, reglages);
  if (lance.statut !== 'demarre') throw new Error('départ attendu');
  let etat = lance.etat;
  for (let i = 0; i < (options.reponses ?? 0); i++) etat = await repondreMini(etat, 0, 100);
  if (options.decalageMs) {
    etat = { ...etat, debutMs: etat.debutMs - options.decalageMs };
    await ecrireMini(etat);
  }
  return etat;
}

const LIGNE = (surcharge: Partial<TentativeListee>): TentativeListee => ({
  id: 'h1', kind: 'mini', part: 5, length: 10, status: 'finished', scoreMin: null, scoreMax: null, startedAt: '2026-10-12T10:00:00Z', finishedAt: '2026-10-12T10:08:00Z',
  perPart: { '5': { answered: 10, correct: 8 } }, timePerPart: null, creditsSpent: 1, refunded: false, questions: [], ...surcharge,
});

describe('T1 · onglet Tests', () => {
  it('affiche les mini-tests avec les coûts du serveur, le score estimé et les tests faits', async () => {
    installer({ tentatives: [LIGNE({ id: 'a', kind: 'mini', part: null, scoreMin: 650, scoreMax: 730 }), LIGNE({ id: 'b' }), LIGNE({ id: 'c', status: 'abandoned' }), LIGNE({ id: 'd', kind: 'diagnostic' })] });
    await monter(<TestsToeic />);
    // Le statut du mini-test précède son détail (maquette v33) : 8 bonnes réponses sur 10, pour la partie 5 comme pour le mixte.
    // La carte des minis par partie annonce les longueurs servies selon les parties (réglage du seed) : 10 ou 12.
    expect(await screen.findByText(`${t.tests.detailMiniPartiePlage.replace('{{min}}', '10').replace('{{max}}', '12')} · ${fr.credits.coutUn} hors Pass`)).toBeTruthy();
    expect(screen.getAllByLabelText(new RegExp(t.tests.statut.fait)).length).toBeGreaterThan(0);
    expect(screen.getAllByText('8/10').length).toBeGreaterThan(0);
    expect(screen.getByText(`${t.tests.detailMiniMixte} · ${fr.credits.cout.replace('{{n}}', '2')} hors Pass`)).toBeTruthy();
    // La tuile de score (avec sa fourchette) est retirée : un seul score, calculé par nos règles, vit dans Statistiques.
    expect(screen.queryByText('650 à 730 sur 990')).toBeNull();
    expect(suivre).toHaveBeenCalledWith('cert_tests_tab_viewed', {});
  });

  it('avec le Pass : plus de coût sur les lignes, tout est inclus', async () => {
    mockPass = true;
    await monter(<TestsToeic />);
    expect(await screen.findByText(t.tests.inclus)).toBeTruthy();
    expect(screen.getAllByLabelText(new RegExp(t.tests.statut.pasFait)).length).toBeGreaterThan(0);
    expect(screen.getByText(t.tests.detailMiniPartiePlage.replace('{{min}}', '10').replace('{{max}}', '12'))).toBeTruthy();
  });

  it('les demi-tests et le test complet mènent à leur liste de tests', async () => {
    await monter(<TestsToeic />);
    await fireEvent.press(await screen.findByText(t.tests.complet));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/certification/liste-tests', params: { kind: 'full' } });
    await fireEvent.press(await screen.findByText(t.tests.demiEcoute));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/certification/liste-tests', params: { kind: 'listening' } });
    await fireEvent.press(await screen.findByText(t.tests.demiLecture));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/certification/liste-tests', params: { kind: 'reading' } });
  });

  it('historique injoignable : l’écran reste utilisable, les tests faits sont inconnus', async () => {
    installer({ tentatives: 'echec' });
    await monter(<TestsToeic />);
    expect(await screen.findByText(t.tests.choisir)).toBeTruthy();
    await fireEvent.press(screen.getByText(t.tests.choisir));
    expect(router.push).toHaveBeenCalledWith('/certification/mini');
  });

  it('thème sombre : mêmes écrans', async () => {
    await monter(<TestsToeic />, 'sombre');
    expect(await screen.findByText(t.tests.choisir)).toBeTruthy();
  });
});

describe('T3 · reprise d’un test interrompu', () => {
  it('montre l’avancement et le temps restant, et reprend le même test', async () => {
    // La fausse banque sert 3 questions de partie 5 : la session dure 3 minutes (durée au servi), 1 min 50 écoulées.
    await semer({ reponses: 2, decalageMs: 1 * 60_000 + 50_000 });
    await monter(<TestsToeic />);
    expect(await screen.findByText(t.tests.reprise.titre)).toBeTruthy();
    expect(screen.getByText('1 min 10')).toBeTruthy();
    expect(screen.getByText(t.tests.reprise.sousMini.replace('{{n}}', '5'))).toBeTruthy();
    expect(screen.getAllByText(t.tests.reprise.avancement.replace('{{faites}}', '2').replace('{{total}}', '3')).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByText(t.tests.reprise.reprendre));
    expect(router.push).toHaveBeenCalledWith('/certification/mini-test');
    expect(suivre).toHaveBeenCalledWith('cert_mock_resumed', { kind: 'mini', minute: 1 });
  });

  it('abandon dans la fenêtre : confirmation, appel au serveur, état effacé, crédits rendus annoncés', async () => {
    installer({ abandon: { rembourse: true } });
    await semer({ reponses: 1 });
    await monter(<TestsToeic />);
    await fireEvent.press(await screen.findByText(t.tests.reprise.abandonner));
    expect(await screen.findByText(t.tests.reprise.confirmeRendu.replace('{{min}}', String(reglages.fenetreRemboursementMin)))).toBeTruthy();
    await fireEvent.press(screen.getByText(t.tests.reprise.confirmer));
    await waitFor(() => expect(fausse.appels.abandons).toHaveLength(1));
    expect(fausse.appels.abandons[0].raison).toBe('user');
    await waitFor(async () => expect(await lireMini()).toBeNull());
    expect(await screen.findByText(t.tests.abandonneRendu)).toBeTruthy();
    expect(suivre).toHaveBeenCalledWith('cert_mock_abandoned', { kind: 'mini', minute: 0 });
  });

  it('abandon hors de la fenêtre : le texte dit que les crédits ne sont pas rendus', async () => {
    await semer({ decalageMs: (reglages.fenetreRemboursementMin + 1) * 60_000 - 1000 });
    await monter(<TestsToeic />);
    await fireEvent.press(await screen.findByText(t.tests.reprise.abandonner));
    expect(await screen.findByText(t.tests.reprise.confirmeNonRendu.replace('{{min}}', String(reglages.fenetreRemboursementMin)))).toBeTruthy();
  });

  it('abandon impossible sans réseau : le test reste à reprendre', async () => {
    await semer();
    fausse.api.abandonnerTentative = async () => {
      throw new Error('réseau');
    };
    await monter(<TestsToeic />);
    await fireEvent.press(await screen.findByText(t.tests.reprise.abandonner));
    await fireEvent.press(screen.getByText(t.tests.reprise.confirmer));
    await waitFor(() => expect(screen.getByText(t.tests.reprise.titre)).toBeTruthy());
    expect(await lireMini()).not.toBeNull();
  });

  it('temps écoulé dans la tolérance : propose le bilan avec les réponses données', async () => {
    await semer({ reponses: 1, decalageMs: 11 * 60_000 });
    await monter(<TestsToeic />);
    expect(await screen.findByText(t.tests.reprise.termineTitre)).toBeTruthy();
    await fireEvent.press(screen.getByText(t.tests.reprise.bilan));
    expect(router.push).toHaveBeenCalledWith('/certification/mini-bilan');
  });

  it('test périmé : abandonné automatiquement, l’élève en est informé', async () => {
    installer({ abandon: { rembourse: false } });
    await semer({ decalageMs: (10 + reglages.repriseToleranceMin + 1) * 60_000 });
    await monter(<TestsToeic />);
    expect(await screen.findByText(t.tests.abandonne)).toBeTruthy();
    expect(fausse.appels.abandons[0]).toMatchObject({ raison: 'expired' });
    expect(await lireMini()).toBeNull();
    expect(screen.queryByText(t.tests.reprise.titre)).toBeNull();
  });

  it('thème sombre', async () => {
    await semer();
    await monter(<TestsToeic />, 'sombre');
    expect(await screen.findByText(t.tests.reprise.titre)).toBeTruthy();
  });
});

describe('T2 · réglage d’un mini-test', () => {
  it('le bouton reste actif sans choix et ouvre la feuille « Choisis une partie » ; une partie 1 à 4 n’offre que 10 questions ; le coût suit la longueur', async () => {
    await monter(<ReglageMini />);
    await screen.findByText(t.mini.commencer);
    expect(screen.getByRole('button', { name: t.mini.commencer }).props.accessibilityState?.disabled ?? false).toBeFalsy();
    await fireEvent.press(screen.getByRole('button', { name: t.mini.commencer }));
    expect(await screen.findByText(fr.certification.choixRequis.partieTitre)).toBeTruthy();
    await fireEvent.press(screen.getByText(fr.certification.choixRequis.bouton));
    await fireEvent.press(screen.getByLabelText('Partie 2'));
    expect(screen.getByLabelText(t.mini.longueurLabel.replace('{{n}}', '20')).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText(fr.credits.coutUn)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(t.mini.mixte));
    await fireEvent.press(screen.getByLabelText(t.mini.longueurLabel.replace('{{n}}', '20')));
    expect(screen.getByText(fr.credits.cout.replace('{{n}}', '2'))).toBeTruthy();
    expect(screen.getByText(t.mini.tempsAide.replace('{{min}}', String(2 * reglages.miniMinutesPour10)).replace('{{n}}', '20'))).toBeTruthy();
  });

  it('partie 6 au palier de base : le réglage annonce les 12 questions servies et le temps qui va avec', async () => {
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 6'));
    // Le serveur sert 12 questions pour cette partie (groupes entiers) : le sélecteur et le temps l'annoncent (I-2).
    expect(screen.getByLabelText(t.mini.longueurLabel.replace('{{n}}', '12')).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText(t.mini.tempsAide.replace('{{min}}', '12').replace('{{n}}', '12'))).toBeTruthy();
    // Le départ envoie toujours le palier demandé (10) : le serveur fait la conversion et débite ce palier.
    await fireEvent.press(screen.getByText(t.mini.commencer));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/certification/mini-test', params: { epreuve: 'examen' } }));
    expect(fausse.appels.minis).toEqual([{ partie: 6, longueur: 10 }]);
  });

  it('partie 2 au palier de base : l’annonce reste 10 questions et 10 minutes', async () => {
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 2'));
    expect(screen.getByLabelText(t.mini.longueurLabel.replace('{{n}}', '10')).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText(t.mini.tempsAide.replace('{{min}}', String(reglages.miniMinutesPour10)).replace('{{n}}', '10'))).toBeTruthy();
  });

  it('mode Entraînement : le choix est transmis à l’écran du mini-test', async () => {
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 5'));
    await fireEvent.press(screen.getByText(t.mini.modeEntrainement));
    await fireEvent.press(screen.getByText(t.mini.commencer));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/certification/mini-test', params: { epreuve: 'entrainement' } }));
  });

  it('départ : le serveur tire et débite, l’état est gardé, l’écran d’examen s’ouvre', async () => {
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 5'));
    await fireEvent.press(screen.getByText(t.mini.commencer));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/certification/mini-test', params: { epreuve: 'examen' } }));
    expect(fausse.appels.minis).toEqual([{ partie: 5, longueur: 10 }]);
    expect((await lireMini())?.partie).toBe(5);
    expect(suivre).toHaveBeenCalledWith('cert_mock_started', { kind: 'mini' });
    expect(suivre).toHaveBeenCalledWith('cert_credit_spent', { action: 'cert_mock_mini_ten', cout: 1 });
    expect(mockRafraichir).toHaveBeenCalled();
  });

  it('mode mixte demandé depuis T1 : le mixte est présélectionné', async () => {
    mockParams = { mode: 'mixte' };
    await monter(<ReglageMini />);
    await screen.findByText(t.mini.commencer);
    expect(screen.getByLabelText(t.mini.mixte).props.accessibilityState.checked).toBe(true);
    expect(screen.getByLabelText(t.mini.longueurLabel.replace('{{n}}', '20')).props.accessibilityState.checked).toBe(true);
  });

  it('solde trop bas : la feuille de coût s’ouvre avant tout appel, rien n’est débité', async () => {
    mockSolde = 0;
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 5'));
    await fireEvent.press(screen.getByText(t.mini.commencer));
    expect(await screen.findByText(t.mini.insuffisantTitre.replace('{{cout}}', fr.credits.coutUn))).toBeTruthy();
    expect(screen.getByText(t.mini.insuffisantSolde.replace('{{n}}', '0'))).toBeTruthy();
    expect(fausse.appels.minis).toHaveLength(0);
    expect(suivre).toHaveBeenCalledWith('cert_credit_gate_viewed', { action: 'cert_mock_mini_ten' });
  });

  it('après fermeture de la feuille de crédits, on peut réessayer le démarrage', async () => {
    mockSolde = 0;
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 5'));
    await fireEvent.press(screen.getByText(t.mini.commencer));
    expect(await screen.findByText(t.mini.insuffisantTexte)).toBeTruthy();

    await fireEvent.press(screen.getByText(t.mini.plusTard));
    mockSolde = 12;
    await fireEvent.press(screen.getByLabelText('Partie 6'));
    await fireEvent.press(screen.getByText(t.mini.commencer));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/certification/mini-test', params: { epreuve: 'examen' } }));
    expect(fausse.appels.minis).toEqual([{ partie: 6, longueur: 10 }]);
  });

  it('la feuille partagée conserve la destination TOEIC pour recharger', async () => {
    mockSolde = 0;
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 5'));
    await fireEvent.press(screen.getByText(t.mini.commencer));
    await fireEvent.press(await screen.findByText(t.mini.recharger));
    expect(router.push).toHaveBeenCalledWith('/offres?declencheur=limite');
  });

  it('la feuille partagée conserve la destination TOEIC pour gagner des crédits', async () => {
    mockSolde = 0;
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 5'));
    await fireEvent.press(screen.getByText(t.mini.commencer));
    await fireEvent.press(await screen.findByText(t.mini.gagner));
    expect(router.push).toHaveBeenCalledWith('/certification/gagner');
  });

  it('le serveur refuse faute de crédits : même feuille, aucune tentative gardée', async () => {
    installer({ mini: 'insufficient' });
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 5'));
    await fireEvent.press(screen.getByText(t.mini.commencer));
    expect(await screen.findByText(t.mini.insuffisantTexte)).toBeTruthy();
    expect(await lireMini()).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('invité : le serveur demande un compte', async () => {
    installer({ mini: 'account_required' });
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 5'));
    await fireEvent.press(screen.getByText(t.mini.commencer));
    expect(await screen.findByText(t.mini.compteFeuilleTitre)).toBeTruthy();
    await fireEvent.press(screen.getByText(t.mini.compteBouton));
    expect(router.push).toHaveBeenCalledWith('/compte/creer');
  });

  it('échec du serveur : message qui dit qu’aucun crédit n’a été retiré', async () => {
    installer({ mini: 'echec' });
    await monter(<ReglageMini />);
    await fireEvent.press(await screen.findByLabelText('Partie 5'));
    await fireEvent.press(screen.getByText(t.mini.commencer));
    expect(await screen.findByText(t.mini.erreurTexte)).toBeTruthy();
    expect(await lireMini()).toBeNull();
  });

  it('un test est déjà en cours : on ne peut pas en commencer un autre', async () => {
    await semer();
    await monter(<ReglageMini />);
    expect(await screen.findByText(t.mini.enCoursTitre)).toBeTruthy();
    await fireEvent.press(screen.getByText(t.mini.enCoursBouton));
    expect(router.replace).toHaveBeenCalledWith('/tests');
  });

  it('avec le Pass : le coût est « inclus » et aucune feuille ne s’ouvre', async () => {
    mockPass = true;
    mockSolde = 0;
    await monter(<ReglageMini />);
    expect(await screen.findByText(t.mini.coutPass)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Partie 5'));
    await fireEvent.press(screen.getByText(t.mini.commencer));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/certification/mini-test', params: { epreuve: 'examen' } }));
  });

  it('thème sombre', async () => {
    await monter(<ReglageMini />, 'sombre');
    expect(await screen.findByText(t.mini.commencer)).toBeTruthy();
  });
});

describe('écran d’examen', () => {
  it('reste sombre dans le thème clair, sans effet de bord sur le thème de l’app', async () => {
    function Sonde({ nom }: { nom: string }) {
      const { sombre } = useTheme();
      return <Text>{`${nom}:${sombre}`}</Text>;
    }
    await monter(
      <>
        <Sonde nom="dehors" />
        <ForcerSombre>
          <Sonde nom="dedans" />
        </ForcerSombre>
      </>,
      'clair',
    );
    expect(screen.getByText('dehors:false')).toBeTruthy();
    expect(screen.getByText('dedans:true')).toBeTruthy();
  });

  it('déroule les questions sans correction puis ouvre le bilan', async () => {
    await semer();
    await monter(<MiniTest />);
    expect(await screen.findByText(t.examen.entete.replace('{{n}}', '1').replace('{{total}}', '3'))).toBeTruthy();
    expect(screen.getByText(t.examen.sansCorrection)).toBeTruthy();
    // 3 questions servies par la fausse banque : le chrono affiche la durée au servi, 3 minutes.
    expect(screen.getByText('03:00')).toBeTruthy();
    for (let i = 0; i < 3; i++) {
      await fireEvent.press(await screen.findByText(/^A\b/));
      await fireEvent.press(screen.getByText(i === 2 ? t.examen.derniere : t.examen.suivante));
    }
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/certification/mini-bilan'));
    const etat = await lireMini();
    expect(etat?.reponses).toHaveLength(3);
    expect(etat?.termine).toBe(true);
    expect(screen.queryByText(fr.certification.explication.badge)).toBeNull();
  });

  it('sans réponse : « Question suivante » passe la question, qui compte fausse au bilan', async () => {
    await semer();
    await monter(<MiniTest />);
    expect(screen.queryByText(t.examen.passer)).toBeNull();
    await fireEvent.press(await screen.findByText(t.examen.suivante));
    await waitFor(async () => expect((await lireMini())?.reponses[0]?.chosen).toBeNull());
    expect(screen.getByText(t.examen.sansCorrection)).toBeTruthy();
  });

  it('temps écoulé : les réponses données sont gardées et le bilan s’ouvre', async () => {
    await semer({ reponses: 1, decalageMs: 11 * 60_000 });
    await monter(<MiniTest />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/certification/mini-bilan'));
    const etat = await lireMini();
    expect(etat?.termine).toBe(true);
    expect(etat?.reponses).toHaveLength(1);
  });

  it('quitter demande confirmation et garde les réponses', async () => {
    await semer();
    await monter(<MiniTest />);
    await fireEvent.press(await screen.findByLabelText(t.retour));
    expect(await screen.findByText(t.examen.quitterTitre)).toBeTruthy();
    await fireEvent.press(screen.getByText(t.examen.quitter));
    expect(router.replace).toHaveBeenCalledWith('/tests');
    expect(await lireMini()).not.toBeNull();
  });

  it('aucun test en cours : message et retour aux tests', async () => {
    await monter(<MiniTest />);
    expect(await screen.findByText(t.examen.erreurTitre)).toBeTruthy();
    await fireEvent.press(screen.getByText(t.examen.retour));
    expect(router.replace).toHaveBeenCalledWith('/tests');
  });
});

describe('bilan réduit', () => {
  it('mini-test mixte : estimation large, jamais présentée comme un score officiel', async () => {
    const e = await semer({ partie: null, reponses: 3 });
    await ecrireMini({ ...e, termine: true });
    await monter(<BilanMini />);
    expect(await screen.findByText('700')).toBeTruthy();
    expect(screen.getByText(t.bilanMini.scoreEstime)).toBeTruthy();
    expect(screen.getByText(t.bilanMini.estimationAide)).toBeTruthy();
    expect(screen.getByText(t.bilanMini.ecouteLecture)).toBeTruthy();
    expect(screen.getByText(t.bilanMini.revoir)).toBeTruthy();
    expect(suivre).toHaveBeenCalledWith('cert_mock_completed', { kind: 'mini', score_min: 650, score_max: 730 });
    expect(fausse.appels.terminer).toBe(1);
  });

  it('mini-test par partie : un score « x sur n », pas d’estimation sur 990', async () => {
    const e = await semer({ partie: 5, reponses: 3 });
    await ecrireMini({ ...e, termine: true });
    await monter(<BilanMini />);
    expect(await screen.findByText(t.bilanMini.sansEstimation)).toBeTruthy();
    expect(screen.getAllByText('3 sur 3').length).toBeGreaterThan(0);
    expect(screen.queryByText('700')).toBeNull();
    expect(screen.queryByText(t.bilanMini.ecouteLecture)).toBeNull();
    expect(suivre).toHaveBeenCalledWith('cert_mock_completed', { kind: 'mini', score_min: null, score_max: null });
  });

  it('sans réseau : le bilan attend, puis se calcule au nouvel essai', async () => {
    installer({ echecsTerminer: 1 });
    const e = await semer({ partie: 5, reponses: 3 });
    await ecrireMini({ ...e, termine: true });
    await monter(<BilanMini />);
    expect(await screen.findByText(t.bilanMini.attenteTitre)).toBeTruthy();
    await fireEvent.press(screen.getByText(t.bilanMini.reessayer));
    expect((await screen.findAllByText('3 sur 3')).length).toBeGreaterThan(0);
  });

  it('« Revenir aux tests » efface le test terminé', async () => {
    const e = await semer({ partie: 5, reponses: 3 });
    await ecrireMini({ ...e, termine: true });
    await monter(<BilanMini />);
    await fireEvent.press(await screen.findByText(t.bilanMini.retour));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/tests'));
    expect(await lireMini()).toBeNull();
  });

  it('thème sombre', async () => {
    const e = await semer({ partie: 5, reponses: 3 });
    await ecrireMini({ ...e, termine: true });
    await monter(<BilanMini />, 'sombre');
    expect((await screen.findAllByText('3 sur 3')).length).toBeGreaterThan(0);
  });
});

describe('bilan des tests composés (définitions)', () => {
  /** Un état de test composé déjà terminé : la fin est celle que le serveur renvoie pour le type (voir cert_attempt_finish). */
  async function semerDef(kind: 'reading' | 'full' | 'mixed' | 'mini', fin: Pick<FinTentative, 'kind' | 'estimated' | 'score' | 'score_min' | 'score_max'>, meilleurAvant: number | null = null, perPart?: FinTentative['per_part']): Promise<void> {
    const e = await semer({ partie: null, reponses: 0 });
    const finComplete: FinTentative = {
      status: 'finished', attempt_id: e.tentative.attempt_id, replay: false, results: [],
      per_part: perPart ?? { '5': { answered: 30, correct: 18 }, '6': { answered: 16, correct: 10 }, '7': { answered: 54, correct: 32 } },
      ...fin,
    };
    await ecrireMini({ ...e, termine: true, definition: { id: 'def-1', kind, meilleurAvant }, fin: finComplete });
  }

  it('demi-test lecture : le score exact du serveur s’affiche, pas « Pas encore de score »', async () => {
    // Forme réelle d’une fin de demi-test : `score` rempli (score de section), fourchette toujours vide.
    await semerDef('reading', { kind: 'half_reading', estimated: true, score: 300, score_min: null, score_max: null });
    await monter(<BilanMini />);
    expect(await screen.findByText('300')).toBeTruthy();
    expect(screen.getByText(t.tests.bilanDef.premier)).toBeTruthy();
    expect(await screen.findByText(t.tests.bilanDef.surMax.replace('{{max}}', '495'))).toBeTruthy();
    expect(screen.queryByText(t.tests.listes.pasDeScore)).toBeNull();
  });

  it('demi-test lecture sous le meilleur précédent : la tentative s’affiche et le meilleur reste', async () => {
    await semerDef('reading', { kind: 'half_reading', estimated: true, score: 300, score_min: null, score_max: null }, 350);
    await monter(<BilanMini />);
    expect(await screen.findByText('300')).toBeTruthy();
    expect(screen.getByText(t.tests.bilanDef.tentative)).toBeTruthy();
    expect(await screen.findByText(t.tests.bilanDef.reste.replace('{{score}}', '350').replace('{{max}}', '495'))).toBeTruthy();
  });

  it('test complet : le score exact s’affiche sur l’échelle totale', async () => {
    await semerDef('full', { kind: 'full', estimated: true, score: 745, score_min: null, score_max: null });
    await monter(<BilanMini />);
    expect(await screen.findByText('745')).toBeTruthy();
    expect(await screen.findByText(t.tests.bilanDef.surMax.replace('{{max}}', '990'))).toBeTruthy();
    expect(screen.queryByText(t.tests.listes.pasDeScore)).toBeNull();
  });

  it('mixte : l’estimation ponctuelle s’affiche, jamais la borne haute de la fourchette', async () => {
    await semerDef('mixed', { kind: 'mini', estimated: true, score: 520, score_min: 480, score_max: 560 });
    await monter(<BilanMini />);
    expect(await screen.findByText('520')).toBeTruthy();
    expect(screen.queryByText('560')).toBeNull();
    expect(await screen.findByText(t.tests.bilanDef.surMax.replace('{{max}}', '990'))).toBeTruthy();
  });

  it('demi-test lecture : le détail par partie s’affiche sous le score, avec l’accès à la correction', async () => {
    await semerDef('reading', { kind: 'half_reading', estimated: true, score: 300, score_min: null, score_max: null });
    await monter(<BilanMini />);
    expect(await screen.findByText(t.bilanMini.detailParties)).toBeTruthy();
    expect(screen.getByText(t.bilanMini.partieCourte.replace('{{n}}', '5'))).toBeTruthy();
    expect(screen.getByText(t.bilanMini.partieCourte.replace('{{n}}', '6'))).toBeTruthy();
    expect(screen.getByText(t.bilanMini.partieCourte.replace('{{n}}', '7'))).toBeTruthy();
    expect(screen.getByText('18 sur 30')).toBeTruthy();
    expect(screen.getByText('10 sur 16')).toBeTruthy();
    expect(screen.getByText('32 sur 54')).toBeTruthy();
    // Aucune pastille d'état de maîtrise : elle reste propre au diagnostic.
    expect(screen.queryByText(t.resultat.maitrise)).toBeNull();
    expect(screen.getByText(t.bilanMini.revoir)).toBeTruthy();
  });

  it('la revue s’ouvre depuis le bilan sans effacer l’état, et reste consultable', async () => {
    await semerDef('reading', { kind: 'half_reading', estimated: true, score: 300, score_min: null, score_max: null });
    await monter(<BilanMini />);
    await fireEvent.press(await screen.findByText(t.bilanMini.revoir));
    expect(router.push).toHaveBeenCalledWith('/certification/mini-revue');
    expect(await lireMini()).not.toBeNull();
    await monter(<MiniRevue />);
    expect(await screen.findByText(t.revue.sansReponse)).toBeTruthy();
    expect(await lireMini()).not.toBeNull();
  });

  it('« Voir ma note et mes tentatives » est une sortie définitive : l’état est effacé', async () => {
    await semerDef('reading', { kind: 'half_reading', estimated: true, score: 300, score_min: null, score_max: null });
    await monter(<BilanMini />);
    await fireEvent.press(await screen.findByText(t.tests.detail.voirNote));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/certification/tentatives'));
    expect(await lireMini()).toBeNull();
  });

  it('maquette v34 : carte verte au nouveau meilleur score, « Refaire pour améliorer ma note » en première action', async () => {
    await semerDef('reading', { kind: 'half_reading', estimated: true, score: 300, score_min: null, score_max: null }, 250);
    await monter(<BilanMini />);
    expect(await screen.findByText(t.tests.bilanDef.nouveau)).toBeTruthy();
    expect(screen.getByText(t.tests.bilanDef.ancien.replace('{{score}}', '250'))).toBeTruthy();
    const fond = StyleSheet.flatten(screen.getByTestId('bilan-carte').props.style).backgroundColor;
    expect(fond).toBe(themes.light.marque.principale);
    const boutons = screen.getAllByRole('button');
    const ordre = [t.tests.detail.refaire, t.tests.detail.autre, t.tests.detail.voirNote, t.bilanMini.revoir, t.tests.bilanDef.retour];
    const positions = ordre.map((libelle) => boutons.findIndex((b) => within(b).queryByText(libelle) !== null));
    expect(positions.every((p: number) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a: number, b: number) => a - b));
  });

  it('mini-test par partie : le compte de bonnes réponses porte « sur n » et la partie, carte blanche sous le meilleur', async () => {
    await semerDef('mini', { kind: 'mini', estimated: false, score: null, score_min: null, score_max: null }, 8, { '5': { answered: 10, correct: 4 } });
    await monter(<BilanMini />);
    expect(await screen.findByText(t.tests.bilanDef.tentative)).toBeTruthy();
    expect(screen.getByText(/Ton meilleur reste 8 sur [0-9]+/)).toBeTruthy();
  });

  it('le bilan garde sur l’appareil le détail de la tentative (« Par notion », « Questions ratées » de sa page)', async () => {
    const e = await semer({ partie: 5, reponses: 0 });
    const q = e.tentative.questions[0]!;
    const fin: FinTentative = {
      status: 'finished', attempt_id: e.tentative.attempt_id, replay: false, kind: 'mini', estimated: false, score: null, score_min: null, score_max: null,
      per_part: { '5': { answered: 1, correct: 0 } },
      results: [{ question_id: q.id, client_uuid: 'c1', correct: false, skipped: true, correct_index: 0, trap: null, notion: { id: 'n1', code: 'n1', title: 'Forme du mot', family: 'grammaire' }, notions: [], transcript: null, replay: false }],
    };
    await ecrireMini({ ...e, termine: true, definition: { id: 'def-1', kind: 'mini', meilleurAvant: null }, fin });
    await monter(<BilanMini />);
    await screen.findByText(t.tests.bilanDef.tentative, {}, { timeout: 3000 }).catch(() => null);
    await waitFor(async () => {
      const d = await lireDetail(e.tentative.attempt_id);
      expect(d?.ratees[0]?.position).toBe(1);
      expect(d?.notions[0]?.titre).toBe('Forme du mot');
    });
  });

  it('test complet : le détail montre les sept parties', async () => {
    const perPart = {
      '1': { answered: 6, correct: 5 }, '2': { answered: 25, correct: 19 }, '3': { answered: 39, correct: 28 },
      '4': { answered: 30, correct: 22 }, '5': { answered: 30, correct: 21 }, '6': { answered: 16, correct: 10 },
      '7': { answered: 54, correct: 37 },
    };
    await semerDef('full', { kind: 'full', estimated: true, score: 745, score_min: null, score_max: null }, null, perPart);
    await monter(<BilanMini />);
    expect(await screen.findByText(t.bilanMini.detailParties)).toBeTruthy();
    for (const n of ['1', '2', '3', '4', '5', '6', '7']) {
      expect(screen.getByText(t.bilanMini.partieCourte.replace('{{n}}', n))).toBeTruthy();
    }
    expect(screen.getByText('5 sur 6')).toBeTruthy();
    expect(screen.getByText('37 sur 54')).toBeTruthy();
    expect(screen.getByText(t.bilanMini.revoir)).toBeTruthy();
  });

  it('mini-test par partie depuis les listes : le compte « c sur n », son détail à une ligne, pas « Pas encore de score »', async () => {
    await semerDef('mini', { kind: 'mini', estimated: false, score: null, score_min: null, score_max: null }, null, { '5': { answered: 3, correct: 2 } });
    await monter(<BilanMini />);
    expect(await screen.findByText(t.bilanMini.sansEstimation)).toBeTruthy();
    expect(screen.getAllByText('2 sur 3').length).toBeGreaterThan(0);
    expect(screen.queryByText(t.tests.listes.pasDeScore)).toBeNull();
    expect(screen.getByText(t.bilanMini.detailParties)).toBeTruthy();
    expect(screen.getByText(t.bilanMini.partieCourte.replace('{{n}}', '5'))).toBeTruthy();
    expect(screen.getByText(t.bilanMini.revoir)).toBeTruthy();
  });
});

describe('T4 · historique et T7 · détail', () => {
  const liste = [
    LIGNE({ id: 'a', part: null, scoreMin: 650, scoreMax: 730, perPart: { '1': { answered: 5, correct: 4 }, '5': { answered: 15, correct: 10 } } }),
    LIGNE({ id: 'b' }),
    LIGNE({ id: 'c', status: 'abandoned', perPart: null, finishedAt: null }),
    LIGNE({ id: 'd', kind: 'diagnostic', part: null, length: 20, scoreMin: 600, scoreMax: 700 }),
    LIGNE({ id: 'e', kind: 'diagnostic', part: null, length: 21, score: 745, scoreMin: 720, scoreMax: 770 }),
    LIGNE({ id: 'f', kind: 'half_reading', part: null, length: 100, score: 385 }),
    LIGNE({ id: 'g', kind: 'full', part: null, length: 200, score: 745 }),
  ];

  it('liste chaque test avec son résultat, du plus récent au plus ancien, et la mention d’estimation', async () => {
    installer({ tentatives: liste });
    await monter(<HistoriqueTests />);
    expect(await screen.findByText(`${t.historique.miniMixte} · estimation 650 à 730`)).toBeTruthy();
    expect(screen.getByText(`${t.historique.miniPartie.replace('{{n}}', '5')} · 8 sur 10`)).toBeTruthy();
    expect(screen.getByText(`${t.historique.miniPartie.replace('{{n}}', '5')} · ${t.historique.abandonne}`)).toBeTruthy();
    expect(screen.getByText(`${t.historique.diagnostic} · estimation 600 à 700`)).toBeTruthy();
    expect(screen.getByText(`${t.historique.diagnostic} · ${t.historique.scoreExact.replace('{{score}}', '745')}`)).toBeTruthy();
    // Le libellé suit l'échelle du type : score de section « sur 495 » pour un demi-test, total « sur 990 » pour un complet.
    expect(screen.getByText(`${t.historique.demi} · ${t.historique.scoreExactSection.replace('{{score}}', '385')}`)).toBeTruthy();
    expect(screen.getByText(`${t.historique.complet} · ${t.historique.scoreExact.replace('{{score}}', '745')}`)).toBeTruthy();
    expect(screen.queryByText('720 à 770', { exact: false })).toBeNull();
    expect(screen.getByText(t.historique.mention)).toBeTruthy();
    expect(screen.getByText('650 à 730 sur 990')).toBeTruthy();
  });

  it('ouvre le détail d’une tentative', async () => {
    installer({ tentatives: liste });
    await monter(<HistoriqueTests />);
    await fireEvent.press(await screen.findByText(`${t.historique.miniMixte} · estimation 650 à 730`));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/certification/tentative/[id]', params: { id: 'a' } });
  });

  it('aucun test : encadré vide', async () => {
    await monter(<HistoriqueTests />);
    expect(await screen.findByText(`${t.historique.vide} ${t.historique.videAide}`)).toBeTruthy();
  });

  it('historique injoignable : message et nouvel essai', async () => {
    installer({ tentatives: 'echec' });
    await monter(<HistoriqueTests />);
    expect(await screen.findByText(t.historique.erreurTitre)).toBeTruthy();
  });

  it('détail : score, temps et résultat par partie', async () => {
    installer({ tentatives: liste });
    mockParams = { id: 'a' };
    await monter(<DetailTentative />);
    expect(await screen.findByText('estimation 650 à 730')).toBeTruthy();
    expect(screen.getByText(t.tentative.minutes.replace('{{min}}', '8'))).toBeTruthy();
    expect(screen.queryByText('745 sur 990')).toBeNull();
    expect(screen.getByText(t.tentative.lignePartie.replace('{{n}}', '1'))).toBeTruthy();
    expect(screen.getByText('10 sur 15')).toBeTruthy();
  });

  it('détail d’un diagnostic : le score exact s’affiche, pas la fourchette', async () => {
    installer({ tentatives: liste });
    mockParams = { id: 'e' };
    await monter(<DetailTentative />);
    expect(await screen.findByText('745 sur 990')).toBeTruthy();
    expect(screen.queryByText('720 à 770', { exact: false })).toBeNull();
  });

  it('détail d’un demi-test : le score de section s’affiche « sur 495 », jamais « sur 990 »', async () => {
    installer({ tentatives: liste });
    mockParams = { id: 'f' };
    await monter(<DetailTentative />);
    expect(await screen.findByText('385 sur 495')).toBeTruthy();
    expect(screen.queryByText('385 sur 990')).toBeNull();
  });

  it('détail d’un test abandonné : pas de bilan', async () => {
    installer({ tentatives: liste });
    mockParams = { id: 'c' };
    await monter(<DetailTentative />);
    expect(await screen.findByText(t.tentative.abandonne)).toBeTruthy();
  });

  it('détail d’un test inconnu', async () => {
    installer({ tentatives: liste });
    mockParams = { id: 'zzz' };
    await monter(<DetailTentative />);
    expect(await screen.findByText(t.tentative.absent)).toBeTruthy();
  });

  it('thème sombre', async () => {
    installer({ tentatives: liste });
    await monter(<HistoriqueTests />, 'sombre');
    expect(await screen.findByText(t.historique.mention)).toBeTruthy();
  });
});

describe('T6 · test complet « Bientôt »', () => {
  it('sans test listé, le lancement reste grisé ; pas de lien hors maquette', async () => {
    mockParams = { kind: 'full' };
    await monter(<TestBientot />);
    expect(await screen.findByText(t.tests.bientotTexte)).toBeTruthy();
    expect(screen.getByText(t.tests.bientotSousTitre)).toBeTruthy();
    expect(screen.getByRole('button', { name: t.tests.bientotLancer }).props.accessibilityState?.disabled).toBe(true);
    expect(screen.queryByText('Faire un mini-test')).toBeNull();
  });
});

describe('revue de l’Examen terminé', () => {
  it('une question à la fois, bonne réponse et réponse de l’élève, puis retour aux tests', async () => {
    const e = await semer({ partie: 5, reponses: 3 });
    await ecrireMini({ ...e, termine: true });
    await monter(<BilanMini />);
    await fireEvent.press(await screen.findByText(t.bilanMini.revoir));
    await monter(<MiniRevue />);
    expect(await screen.findByText(t.revue.position.replace('{{n}}', '1').replace('{{total}}', '3'))).toBeTruthy();
    expect(screen.getByText(t.revue.corrige)).toBeTruthy();
    expect(screen.getAllByText(t.exercice.grilleJuste).length).toBeGreaterThan(0);
    expect(screen.queryByText(t.revue.sansReponse)).toBeNull();
    await fireEvent.press(screen.getByText(t.revue.suivante));
    await fireEvent.press(screen.getByText(t.revue.suivante));
    await fireEvent.press(await screen.findByText(t.revue.terminer));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/tests'));
    expect(await lireMini()).toBeNull();
  });

  it('une question sans réponse le dit au lieu de montrer une réponse de l’élève', async () => {
    const e = await semer({ partie: 5, reponses: 0 });
    await ecrireMini({ ...e, termine: true });
    await monter(<BilanMini />);
    await fireEvent.press(await screen.findByText(t.bilanMini.revoir));
    await monter(<MiniRevue />);
    expect(await screen.findByText(t.revue.sansReponse)).toBeTruthy();
    expect(screen.getByText(t.revue.sansReponseAide.replace('{{n}}', '1'))).toBeTruthy();
    expect(screen.queryByText(t.exercice.grilleTienne)).toBeNull();
  });

  it('maquette M-REV : onglets « Toutes / Mes erreurs », pas de « Ta réponse » sur les options (retour de Benny), coche sur la bonne réponse', async () => {
    let e = await semer({ partie: 5, reponses: 0 });
    e = await repondreMini(e, 0, 100);
    e = await repondreMini(e, 1, 100);
    await ecrireMini({ ...e, termine: true });
    await monter(<BilanMini />);
    await fireEvent.press(await screen.findByText(t.bilanMini.revoir));
    await monter(<MiniRevue />);
    expect(await screen.findByRole('tab', { name: t.revue.toutes })).toBeTruthy();
    expect(screen.getByRole('tab', { name: t.revue.toutes }).props.accessibilityState.selected).toBe(true);
    // « Mes erreurs » saute la question juste et va à la première erreur.
    await fireEvent.press(screen.getByText(t.revue.mesErreurs));
    expect(await screen.findByText(t.revue.position.replace('{{n}}', '2').replace('{{total}}', String(e.tentative.questions.length)))).toBeTruthy();
    // Une fois sur l'option, une fois dans la grille du corrigé.
    // Retour de Benny : « JUSTE » et « TA RÉPONSE » ne sont plus sur les options ; il reste l'étiquette de la carte de correction.
    expect(screen.getAllByText(t.revue.taReponse)).toHaveLength(1);
    // L’option correcte n’a plus de libellé « Bonne réponse » : une coche dans sa pastille ; il ne reste que la ligne de la grille du corrigé.
    expect(screen.getAllByText(t.revue.bonneReponse)).toHaveLength(1);
    expect(screen.getAllByTestId('marque-bonne').length).toBeGreaterThan(0);
    // Suivante : la prochaine question fausse ou sans réponse (la 3), jamais la juste.
    await fireEvent.press(screen.getByText(t.revue.suivante));
    expect(await screen.findByText(t.revue.position.replace('{{n}}', '3').replace('{{total}}', String(e.tentative.questions.length)))).toBeTruthy();
  });

  it('sans test terminé : retour aux tests', async () => {
    await monter(<MiniRevue />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/tests'));
  });
});
