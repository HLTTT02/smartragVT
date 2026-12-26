/**
 * SuperMemo-2 (SM-2) spaced repetition algorithm.
 * quality: 0 (total blackout) to 5 (perfect response)
 */
function calculateSM2({ quality, repetitions = 0, intervalDays = 0, easeFactor = 2.5, lapses = 0 }) {
  const q = Math.max(0, Math.min(5, Number(quality)));
  let nextReps = repetitions;
  let nextInterval = intervalDays;
  let nextLapses = lapses;

  if (q < 3) {
    nextReps = 0;
    nextInterval = 1;
    nextLapses += 1;
  } else {
    if (nextReps === 0) {
      nextInterval = 1;
    } else if (nextReps === 1) {
      nextInterval = 6;
    } else {
      nextInterval = Math.round(intervalDays * easeFactor);
    }
    nextReps += 1;
  }

  let nextEase = easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  if (nextEase < 1.3) {
    nextEase = 1.3;
  }

  const nextReviewAt = new Date(Date.now() + nextInterval * 24 * 60 * 60 * 1000);

  return {
    repetitions: nextReps,
    intervalDays: nextInterval,
    easeFactor: Number(nextEase.toFixed(2)),
    lapses: nextLapses,
    nextReviewAt,
  };
}

module.exports = {
  calculateSM2,
};
