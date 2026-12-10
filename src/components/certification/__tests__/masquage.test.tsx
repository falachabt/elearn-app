import { screen } from '@testing-library/react-native';

import LayoutCertification from '@/app/certification/_layout';
import { drapeauActif } from '@/services/analytics';
import { profilCertificationOuvert } from '@/services/certification/drapeau';

import { monter } from './harnais';

// Refus Apple 2.5.19 (9 décembre 2026) : le profil certification ne dépend plus d'aucun drapeau distant.
jest.mock('@/services/analytics', () => ({
  drapeauActif: jest.fn(() => false),
  ecouterDrapeaux: jest.fn(() => () => {}),
  suivre: jest.fn(), definirProprietesUtilisateur: jest.fn(),
}));
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text: T } = jest.requireActual<typeof import('react-native')>('react-native');
    return <T>{`redirection ${href}`}</T>;
  },
  Stack: () => {
    const { Text: T } = jest.requireActual<typeof import('react-native')>('react-native');
    return <T>pile certification</T>;
  },
}));

beforeEach(() => jest.clearAllMocks());

describe('Profil certification ouvert à tous (sans drapeau distant)', () => {
  it('profilCertificationOuvert est vrai sans consulter PostHog', () => {
    expect(profilCertificationOuvert()).toBe(true);
    expect(drapeauActif).not.toHaveBeenCalled();
  });

  it('l’arbre certification s’affiche tout de suite, sans attente ni redirection', async () => {
    await monter(<LayoutCertification />);
    expect(screen.getByText('pile certification')).toBeTruthy();
    expect(screen.queryByText(/redirection/)).toBeNull();
    expect(drapeauActif).not.toHaveBeenCalled();
  });
});
