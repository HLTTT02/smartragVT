const test = require('node:test');
const assert = require('node:assert/strict');
const SrsService = require('../services/srs.service');

test('resolveRating maps 4 buttons and clamps numeric bounds 0..5', () => {
  assert.equal(SrsService.resolveRating('again'), 1);
  assert.equal(SrsService.resolveRating('hard'), 3);
  assert.equal(SrsService.resolveRating('good'), 4);
  assert.equal(SrsService.resolveRating('easy'), 5);
  assert.equal(SrsService.resolveRating(-5), 0);
  assert.equal(SrsService.resolveRating(99), 5);
  assert.equal(SrsService.resolveRating(0), 0);
});

test('ease_factor never drops below 1.3 even after repeated lapses', () => {
  let ease = 2.5;
  let reps = 2;
  let interval = 6;
  let lapses = 0;

  for (let i = 0; i < 15; i++) {
    const res = SrsService.computeNextSchedule({
      quality: 0,
      repetitions: reps,
      intervalDays: interval,
      easeFactor: ease,
      lapses,
    });
    assert.ok(res.easeFactor >= 1.3, `easeFactor dropped below 1.3: ${res.easeFactor}`);
    assert.equal(res.repetitions, 0);
    assert.equal(res.intervalDays, 1);
    assert.equal(res.state, 'LEARNING');
    ease = res.easeFactor;
    reps = res.repetitions;
    interval = res.intervalDays;
    lapses = res.lapses;
  }
  assert.equal(ease, 1.3);
  assert.equal(lapses, 15);
});

test('interval progresses 1 -> 6 -> round(interval * EF) and reaches MASTERED at >= 21 days', () => {
  const now = new Date('2026-12-26T10:00:00Z');
  // Review 1 (new card, good = 4)
  const r1 = SrsService.computeNextSchedule({ quality: 4, repetitions: 0, intervalDays: 0, easeFactor: 2.5, now });
  assert.equal(r1.repetitions, 1);
  assert.equal(r1.intervalDays, 1);
  assert.equal(r1.state, 'LEARNING');

  // Review 2 (good = 4)
  const r2 = SrsService.computeNextSchedule({
    quality: 4,
    repetitions: r1.repetitions,
    intervalDays: r1.intervalDays,
    easeFactor: r1.easeFactor,
    now,
  });
  assert.equal(r2.repetitions, 2);
  assert.equal(r2.intervalDays, 6);
  assert.equal(r2.state, 'REVIEW');

  // Review 3 (easy = 5 -> interval = round(6 * 2.5) = 15)
  const r3 = SrsService.computeNextSchedule({
    quality: 5,
    repetitions: r2.repetitions,
    intervalDays: r2.intervalDays,
    easeFactor: r2.easeFactor,
    now,
  });
  assert.equal(r3.repetitions, 3);
  assert.equal(r3.intervalDays, 15);
  assert.equal(r3.state, 'REVIEW');

  // Review 4 (good = 4 -> interval >= 21 -> MASTERED)
  const r4 = SrsService.computeNextSchedule({
    quality: 4,
    repetitions: r3.repetitions,
    intervalDays: r3.intervalDays,
    easeFactor: r3.easeFactor,
    masteredIntervalDays: 21,
    now,
  });
  assert.ok(r4.intervalDays >= 21);
  assert.equal(r4.state, 'MASTERED');
});

test('leech flag turns true when lapses reaches threshold', () => {
  const res = SrsService.computeNextSchedule({
    quality: 'again',
    repetitions: 3,
    intervalDays: 10,
    easeFactor: 2.2,
    lapses: 4,
    leechThreshold: 5,
  });
  assert.equal(res.lapses, 5);
  assert.equal(res.isLeech, true);
});

test('calculateStreak respects Asia/Ho_Chi_Minh day boundaries', () => {
  assert.equal(SrsService.calculateStreak(['2026-12-27', '2026-12-26', '2026-12-25'], '2026-12-27'), 3);
  // Still keeps streak if user studied yesterday but not yet today
  assert.equal(SrsService.calculateStreak(['2026-12-26', '2026-12-25'], '2026-12-27'), 2);
  // Gap breaks streak
  assert.equal(SrsService.calculateStreak(['2026-12-27', '2026-12-25'], '2026-12-27'), 1);
  // Missed both today & yesterday -> 0
  assert.equal(SrsService.calculateStreak(['2026-12-24'], '2026-12-27'), 0);
  // UTC 17:30 on Dec 26 = VN 00:30 on Dec 27
  assert.equal(SrsService.getVnDateString(new Date('2026-12-26T17:30:00Z')), '2026-12-27');
});
