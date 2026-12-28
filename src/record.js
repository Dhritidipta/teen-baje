const KEY = 'teen-baje.nights';
const SOLVED_KEY = 'teen-baje.solved';

/** Results of the nightly incident by date, such as { "2026-12-29": 14 }. Null means it was escalated. */
export function loadNights(storage) {
  try {
    const saved = JSON.parse(storage.getItem(KEY)) ?? {};
    return Object.fromEntries(Object.entries(saved)
      .filter(([date, minutes]) => /^\d{4}-\d\d-\d\d$/.test(date) && (minutes === null || Number.isFinite(minutes))));
  } catch {
    return {};
  }
}

/** Only the first try of a night counts. */
export function recordNight(storage, date, minutes) {
  const nights = loadNights(storage);
  if (!(date in nights)) nights[date] = minutes;
  try {
    storage.setItem(KEY, JSON.stringify(nights));
  } catch {
    // The game can be played without keeping score.
  }
  return nights;
}

export function dateKey(date) {
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Nights in a row that were fixed, ending on `today` or the day before. */
export function streakOf(nights, today) {
  const day = new Date(today);
  if (!(dateKey(day) in nights)) day.setDate(day.getDate() - 1);
  let streak = 0;
  while (Number.isFinite(nights[dateKey(day)])) {
    streak += 1;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}

/** The kinds of trouble solved so far, by fault id, on any night. */
export function loadSolved(storage) {
  try {
    const saved = JSON.parse(storage.getItem(SOLVED_KEY));
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

export function recordSolved(storage, faultId) {
  const solved = loadSolved(storage).add(faultId);
  try {
    storage.setItem(SOLVED_KEY, JSON.stringify([...solved]));
  } catch {
    // As above.
  }
  return solved;
}
