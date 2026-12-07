import { lirePlanServeur } from '../planFrise';

/** Le serveur envoie des types de demi-tests, de tests mixtes et de quiz de leçon : ils ne tombent plus en « Découverte ». */
describe('types d étapes du plan serveur', () => {
  const plan = (kinds: string[]) => lirePlanServeur([{ day: '2026-12-10', steps: kinds.map((kind, i) => ({ id: `s${i}`, position: i, kind, title: kind })) }]);

  it('demi_test, test_mixte et quiz de leçon gardent leur type', () => {
    const etapes = plan(['demi_test', 'half_reading', 'test_mixte', 'mixed', 'quiz_lecon', 'mini_test', 'full_test'])!.jours[0]!.etapes;
    expect(etapes.map((e) => e.type)).toEqual(['demi_test', 'demi_test', 'test_mixte', 'test_mixte', 'quiz_lecon', 'mini_test', 'test_complet']);
  });
});
