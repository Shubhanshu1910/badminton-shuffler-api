import { allocate } from '../allocation';

describe('allocate — never fails on odd / indivisible counts', () => {
  describe('doubles (4 per court)', () => {
    it('8 players, 2 courts -> 8 play, 0 rest', () => {
      const r = allocate(8, 2, 'DOUBLES');
      expect(r.courtsUsed).toBe(2);
      expect(r.playingCount).toBe(8);
      expect(r.restingCount).toBe(0);
    });

    it('10 players, 2 courts -> 8 play, 2 rest', () => {
      const r = allocate(10, 2, 'DOUBLES');
      expect(r.courtsUsed).toBe(2);
      expect(r.playingCount).toBe(8);
      expect(r.restingCount).toBe(2);
    });

    it('11 players, 3 courts -> 8 play, 3 rest (court-limited by full sides)', () => {
      const r = allocate(11, 3, 'DOUBLES');
      expect(r.courtsUsed).toBe(2);
      expect(r.playingCount).toBe(8);
      expect(r.restingCount).toBe(3);
    });

    it('13 players, 3 courts -> 12 play, 1 rest', () => {
      const r = allocate(13, 3, 'DOUBLES');
      expect(r.courtsUsed).toBe(3);
      expect(r.playingCount).toBe(12);
      expect(r.restingCount).toBe(1);
    });

    it('7 players, 2 courts -> 4 play, 3 rest', () => {
      const r = allocate(7, 2, 'DOUBLES');
      expect(r.courtsUsed).toBe(1);
      expect(r.playingCount).toBe(4);
      expect(r.restingCount).toBe(3);
    });
  });

  describe('singles (2 per court)', () => {
    it('5 players, 2 courts -> 4 play, 1 rest', () => {
      const r = allocate(5, 2, 'SINGLES');
      expect(r.courtsUsed).toBe(2);
      expect(r.playingCount).toBe(4);
      expect(r.restingCount).toBe(1);
    });

    it('3 players, 2 courts -> 2 play, 1 rest', () => {
      const r = allocate(3, 2, 'SINGLES');
      expect(r.courtsUsed).toBe(1);
      expect(r.playingCount).toBe(2);
      expect(r.restingCount).toBe(1);
    });
  });

  describe('degenerate inputs never throw', () => {
    it.each([
      [0, 0],
      [1, 1],
      [2, 0],
      [3, 1],
    ])('doubles %i players, %i courts', (players, courts) => {
      expect(() => allocate(players, courts, 'DOUBLES')).not.toThrow();
      const r = allocate(players, courts, 'DOUBLES');
      expect(r.playingCount).toBeGreaterThanOrEqual(0);
      expect(r.restingCount).toBeGreaterThanOrEqual(0);
      expect(r.playingCount + r.restingCount).toBe(Math.max(0, players));
    });

    it('handles more courts than players can fill', () => {
      const r = allocate(4, 10, 'DOUBLES');
      expect(r.courtsUsed).toBe(1);
      expect(r.playingCount).toBe(4);
    });
  });
});
