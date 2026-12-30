const { calculateSM2 } = require('../helpers/sm2.helper');

const TIMEZONE = 'Asia/Ho_Chi_Minh';
const MIN_EASE_FACTOR = 1.3;

// Ánh xạ chuẩn 4 nút học sang thang SM-2 (0..5)
const RATING_BUTTONS = Object.freeze({
  again: 1, // Quên
  hard: 3,  // Khó
  good: 4,  // Được
  easy: 5,  // Dễ
});

function resolveRating(input) {
  if (typeof input === 'string') {
    const key = input.trim().toLowerCase();
    if (key in RATING_BUTTONS) return RATING_BUTTONS[key];
  }
  const num = Number(input);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(5, Math.round(num)));
}

/**
 * Trả về chuỗi ngày 'YYYY-MM-DD' theo múi giờ Asia/Ho_Chi_Minh (UTC+7).
 * Dùng để xác định ranh giới "hôm nay" cho giới hạn thẻ mới, mục tiêu ngày và streak.
 */
function getVnDateString(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

function classifyCardState({ repetitions, intervalDays, masteredIntervalDays = 21 }) {
  if (intervalDays >= masteredIntervalDays) return 'MASTERED';
  if (repetitions >= 2) return 'REVIEW';
  return 'LEARNING';
}

/**
 * Tính lịch ôn tiếp theo theo SM-2 kèm state & isLeech.
 */
function computeNextSchedule({
  quality,
  rating,
  repetitions = 0,
  intervalDays = 0,
  easeFactor = 2.5,
  lapses = 0,
  leechThreshold = 5,
  masteredIntervalDays = 21,
  now = new Date(),
}) {
  const q = resolveRating(quality !== undefined ? quality : rating);
  const safeReps = Math.max(0, Math.round(Number(repetitions) || 0));
  const safeInterval = Math.max(0, Math.round(Number(intervalDays) || 0));
  const safeEase = Math.max(MIN_EASE_FACTOR, Number(easeFactor) || 2.5);
  const safeLapses = Math.max(0, Math.round(Number(lapses) || 0));

  const sm2 = calculateSM2({
    quality: q,
    repetitions: safeReps,
    intervalDays: safeInterval,
    easeFactor: safeEase,
    lapses: safeLapses,
  });

  const nextReviewAt = new Date(now.getTime() + sm2.intervalDays * 24 * 60 * 60 * 1000);
  const state = classifyCardState({
    repetitions: sm2.repetitions,
    intervalDays: sm2.intervalDays,
    masteredIntervalDays,
  });
  const isLeech = sm2.lapses >= leechThreshold;

  return {
    rating: q,
    repetitions: sm2.repetitions,
    intervalDays: sm2.intervalDays,
    easeFactor: Math.max(MIN_EASE_FACTOR, sm2.easeFactor),
    lapses: sm2.lapses,
    isLeech,
    state,
    nextReviewAt,
  };
}

/**
 * Dự báo số ngày lặp tiếp theo cho 4 nút Quên / Khó / Được / Dễ để hiển thị trên FE.
 */
function previewButtonIntervals(card, options = {}) {
  const base = {
    repetitions: card?.repetitions || 0,
    intervalDays: card?.interval_days ?? card?.intervalDays ?? 0,
    easeFactor: card?.ease_factor ?? card?.easeFactor ?? 2.5,
    lapses: card?.lapses || 0,
    ...options,
  };
  return {
    again: computeNextSchedule({ ...base, quality: RATING_BUTTONS.again }).intervalDays,
    hard: computeNextSchedule({ ...base, quality: RATING_BUTTONS.hard }).intervalDays,
    good: computeNextSchedule({ ...base, quality: RATING_BUTTONS.good }).intervalDays,
    easy: computeNextSchedule({ ...base, quality: RATING_BUTTONS.easy }).intervalDays,
  };
}

/**
 * Tính chuỗi ngày học liên tiếp (streak) từ mảng ngày 'YYYY-MM-DD' theo múi giờ Asia/Ho_Chi_Minh.
 */
function calculateStreak(dateStrings = [], todayStr = getVnDateString()) {
  const uniqueSet = new Set(
    (dateStrings || [])
      .map((d) => (d instanceof Date ? getVnDateString(d) : String(d).slice(0, 10)))
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s))
  );
  if (!uniqueSet.size) return 0;

  const shiftDays = (ymd, delta) => {
    const dt = new Date(`${ymd}T00:00:00Z`);
    dt.setUTCDate(dt.getUTCDate() + delta);
    return dt.toISOString().slice(0, 10);
  };

  let cursor = todayStr;
  if (!uniqueSet.has(cursor)) {
    const yesterday = shiftDays(todayStr, -1);
    if (!uniqueSet.has(yesterday)) return 0;
    cursor = yesterday;
  }

  let streak = 0;
  while (uniqueSet.has(cursor)) {
    streak += 1;
    cursor = shiftDays(cursor, -1);
  }
  return streak;
}

module.exports = {
  TIMEZONE,
  MIN_EASE_FACTOR,
  RATING_BUTTONS,
  resolveRating,
  getVnDateString,
  classifyCardState,
  computeNextSchedule,
  previewButtonIntervals,
  calculateStreak,
};
