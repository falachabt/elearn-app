import { completerPratiques, planLocalComplet } from '../monPlan';
import type { NotionListee } from '../types';

const notion = (i: number, etat: NotionListee['etat'] = 'pas_commencee'): NotionListee => ({
  id: `n${i}`,
  code: `C${String(i).padStart(2, '0')}`,
  titre: `Notion ${i}`,
  famille: 'grammar' as NotionListee['famille'],
  parties: [5],
  dureeMin: 10,
  fiche: true,
  reponses: 0,
  reussies: 0,
  etat,
  derniereOuverture: null,
});

const T = { mini: 'Mini', demi: 'Demi', mixte: 'Mixte', complet: 'Complet', quiz: 'Quiz', pratique: 'Pratique' };

describe('planLocalComplet', () => {
  const aujourdhui = '2026-11-19';

  it('répartit chaque notion non acquise jusqu’à la veille du test', () => {
    const notions = Array.from({ length: 10 }, (_, i) => notion(i));
    const plan = planLocalComplet(notions, '2026-11-24', aujourdhui, T);
    expect(plan).not.toBeNull();
    const total = plan!.jours.reduce((s, j) => s + j.etapes.length, 0);
    expect(total).toBeGreaterThan(10);
    expect(plan!.jours[0]!.jour).toBe(aujourdhui);
    expect(plan!.jours.at(-1)!.jour < '2026-11-24').toBe(true);
    expect(plan!.local).toBe(true);
  });

  it('ignore les notions acquises', () => {
    const notions = [notion(1, 'acquise'), notion(2), notion(3, 'fragile')];
    const plan = planLocalComplet(notions, '2026-11-30', aujourdhui, T);
    const titres = plan!.jours.flatMap((j) => j.etapes.map((e) => e.titre));
    expect(titres).toEqual(expect.arrayContaining(['Notion 2', 'Notion 3']));
    expect(titres).not.toContain('Notion 1');
    expect(plan!.jours.flatMap((j) => j.etapes).find((e) => e.titre === 'Notion 3')!.type).toBe('rappel');
  });

  it('rend null sans date de test future ou sans notion à placer', () => {
    expect(planLocalComplet([notion(1)], null, aujourdhui, T)).toBeNull();
    expect(planLocalComplet([notion(1)], aujourdhui, aujourdhui, T)).toBeNull();
    expect(planLocalComplet([notion(1, 'acquise')], '2026-12-30', aujourdhui, T)).toBeNull();
  });
});

describe('pratique après chaque leçon', () => {
  it('chaque leçon est suivie d une seule pratique sur la même notion', () => {
    const notions = Array.from({ length: 6 }, (_, i) => notion(i));
    const plan = planLocalComplet(notions, '2026-11-24', '2026-11-19', T);
    const etapes = plan!.jours.flatMap((j) => j.etapes);
    const lecons = etapes.filter((e) => e.type === 'decouverte' || e.type === 'rappel');
    expect(lecons.length).toBeGreaterThan(0);
    for (const l of lecons) {
      const i = etapes.indexOf(l);
      expect(etapes[i + 1]).toMatchObject({ type: 'pratique', uniteKind: 'notion', uniteId: l.uniteId });
      expect(etapes.filter((e) => e.uniteId === l.uniteId && e.type !== 'decouverte' && e.type !== 'rappel')).toHaveLength(1);
    }
  });
});

describe('completerPratiques', () => {
  it('ajoute la pratique après une leçon servie sans pratique, et retire le quiz de la même notion', async () => {
    const base = { id: 'a', position: 0, uniteKind: 'notion', detail: null, minutes: null, etat: 'a_faire' as const, faitLe: null };
    const plan = { dateExamen: null, couverture: null, local: false, jours: [{ jour: '2026-11-19', minutes: 0, jourTest: false, etapes: [
      { ...base, id: 'l', type: 'decouverte' as const, uniteId: 'n1', titre: 'Textes' },
      { ...base, id: 'q', type: 'quiz_lecon' as const, uniteId: 'n1', titre: 'Quiz · Textes' },
      { ...base, id: 'm', type: 'mini_test' as const, uniteId: null, titre: 'Mini' },
    ] }] };
    const etapes = completerPratiques(plan, 'Pratique').jours[0]!.etapes;
    expect(etapes.map((e) => e.type)).toEqual(['decouverte', 'pratique', 'mini_test']);
    expect(etapes[1]).toMatchObject({ uniteId: 'n1', titre: 'Pratique · Textes' });
  });

  it('prévoit une séance de mots ratés les jours de leçons, quand le titre est donné', () => {
    const notions = Array.from({ length: 6 }, (_, i) => notion(i));
    const plan = planLocalComplet(notions, '2026-11-30', '2026-11-19', { ...T, mots: 'Mots à revoir' });
    const jourLecons = plan!.jours[0]!;
    const motsJour = jourLecons.etapes.filter((e) => e.uniteKind === 'words');
    expect(motsJour).toHaveLength(1);
    expect(motsJour[0]).toMatchObject({ type: 'rappel', titre: 'Mots à revoir', uniteId: null });
    // Pas de séance de mots les jours sans leçon (repos, tests seuls).
    const sansLecons = plan!.jours.find((j) => j.etapes.every((e) => e.uniteKind !== 'notion'));
    if (sansLecons) expect(sansLecons.etapes.some((e) => e.uniteKind === 'words')).toBe(false);
  });
});
