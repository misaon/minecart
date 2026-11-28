import { describe, expect, it } from 'vitest';
import { MAX_UPGRADE_LEVEL } from '../cart/stats';
import { upgradeCost } from './economy';
import { applyRun, defaultSave, purchaseUpgrade, sanitizeSave, type SaveData } from './save';

describe('sanitizeSave', () => {
  it.each([undefined, null, 'x', 42, [], {}, { version: 99, coins: 500 }])(
    'falls back to a fresh save for %j',
    (raw) => {
      expect(sanitizeSave(raw)).toEqual(defaultSave());
    },
  );

  it('survives a JSON round trip unchanged', () => {
    const save: SaveData = {
      ...defaultSave(),
      coins: 1234,
      upgrades: { bearings: 3, brakes: 1, suspension: 0, ballast: 8 },
      records: { meadow: 812.4 },
      stats: { runs: 17, totalDistance: 5321.5 },
      settings: { sound: false, language: 'en' },
    };
    expect(sanitizeSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });

  it('repairs tampered or damaged fields', () => {
    const save = sanitizeSave({
      version: 1,
      coins: -50,
      upgrades: { bearings: 99, brakes: 'max', suspension: 2.9 },
      records: { meadow: 300, atlantis: 9999 },
      environment: 'atlantis',
      skin: 'gold',
      settings: { sound: 'yes', language: 'de' },
    });
    expect(save.coins).toBe(0);
    expect(save.upgrades).toEqual({
      bearings: MAX_UPGRADE_LEVEL,
      brakes: 0,
      suspension: 2,
      ballast: 0,
    });
    expect(save.records).toEqual({ meadow: 300 });
    expect(save.environment).toBe('meadow');
    expect(save.skin).toBe('classic');
    expect(save.settings).toEqual({ sound: true, language: undefined });
  });
});

describe('applyRun', () => {
  it('pays for distance and pickups and tracks the record', () => {
    const first = applyRun(defaultSave(), {
      environment: 'meadow',
      distance: 400,
      pickedCoins: 12,
    });
    expect(first.reward).toEqual({ distanceCoins: 100, pickedCoins: 12, total: 112 });
    expect(first.isRecord).toBe(true);
    expect(first.save.coins).toBe(112);
    expect(first.save.records.meadow).toBe(400);

    const second = applyRun(first.save, { environment: 'meadow', distance: 150, pickedCoins: 0 });
    expect(second.isRecord).toBe(false);
    expect(second.previousRecord).toBe(400);
    expect(second.save.records.meadow).toBe(400);
    expect(second.save.stats).toEqual({ runs: 2, totalDistance: 550 });
  });
});

describe('purchaseUpgrade', () => {
  it('charges the listed price and raises the level', () => {
    const cost = upgradeCost('brakes', 0) ?? 0;
    const result = purchaseUpgrade({ ...defaultSave(), coins: cost + 5 }, 'brakes');
    expect(result).toMatchObject({ status: 'bought', cost });
    if (result.status !== 'bought') return;
    expect(result.save.coins).toBe(5);
    expect(result.save.upgrades.brakes).toBe(1);
  });

  it('refuses when coins are short or the upgrade is maxed', () => {
    expect(purchaseUpgrade(defaultSave(), 'bearings')).toMatchObject({ status: 'too-expensive' });
    const maxed: SaveData = {
      ...defaultSave(),
      coins: 1e9,
      upgrades: { ...defaultSave().upgrades, ballast: MAX_UPGRADE_LEVEL },
    };
    expect(purchaseUpgrade(maxed, 'ballast')).toEqual({ status: 'maxed' });
  });
});
