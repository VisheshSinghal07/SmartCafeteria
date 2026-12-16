import { describe, it, expect } from 'vitest';
import { Role } from '@prisma/client';
import { canEditSetting, updateSettingsSchema } from '../../src/modules/settings/settings.definitions';

const parse = (body: unknown) => updateSettingsSchema.safeParse({ body });

describe('updateSettingsSchema', () => {
  it('accepts any subset of known settings', () => {
    expect(parse({ cafeteriaOpensAt: '08:00' }).success).toBe(true);
    expect(parse({ cafeteriaOpensAt: '08:00', cafeteriaClosesAt: '21:00' }).success).toBe(true);
  });

  it('rejects an empty change, unknown keys and bad values', () => {
    expect(parse({}).success).toBe(false);
    expect(parse({ favouriteColour: 'blue' }).success).toBe(false);
    expect(parse({ cafeteriaOpensAt: '8am' }).success).toBe(false);
  });

  it('rejects opening hours that end before they start, but allows clearing them', () => {
    expect(parse({ cafeteriaOpensAt: '21:00', cafeteriaClosesAt: '08:00' }).success).toBe(false);
    expect(parse({ cafeteriaOpensAt: '', cafeteriaClosesAt: '' }).success).toBe(true);
  });
});

describe('canEditSetting', () => {
  it('lets cafeteria staff and admins change the hours', () => {
    expect(canEditSetting('cafeteriaOpensAt', Role.CAFETERIA_STAFF)).toBe(true);
    expect(canEditSetting('cafeteriaClosesAt', Role.ADMIN)).toBe(true);
  });

  it('keeps the hours away from other roles', () => {
    expect(canEditSetting('cafeteriaClosesAt', Role.STUDENT)).toBe(false);
    expect(canEditSetting('cafeteriaOpensAt', Role.FACULTY)).toBe(false);
  });
});
