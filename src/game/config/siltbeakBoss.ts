export const SILTBEAK = {
  name: 'Siltbeak, Keeper of the Crossing', health: 38000, healthPerMinute: 500, contactDamage: 7,
  radius: 36, speed: 115, standOff: 108, spawnDistance: 300, introductionMs: 1800, stalkingMs: 350,
  jabRadius: 44, jabRange: 170, jabWindupMs: 700, jabDamage: 12, jabRecoveryMs: 800, jabGapMs: 300,
  snagMs: 2200, snagVulnerability: 1.3, mudPatchRadius: 58,
  backwashWindupMs: 1000, backwashActiveMs: 550, backwashDamage: 8,
  backwashHalfLength: 185, backwashStripWidth: 84, backwashGapWidth: 120,
  backwashReactionMs: 160, backwashClearance: 8,
  enrageFraction: .4, xp: 500
} as const;
