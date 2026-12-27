import { config } from '../config/index.js';

/**
 * Returns local campus date string (YYYY-MM-DD) and HH:MM clock in configured timezone.
 */
export const getCampusNow = (date: Date = new Date()) => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: config.campusTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '00';

  const year = getPart('year');
  const month = getPart('month');
  const day = getPart('day');
  let hour = getPart('hour');
  if (hour === '24') hour = '00';
  const minute = getPart('minute');

  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${hour}:${minute}`,
    hour: parseInt(hour, 10),
    minute: parseInt(minute, 10),
  };
};

/**
 * Returns tomorrow's calendar date string (YYYY-MM-DD) and JS weekday index (0=Sun..6=Sat)
 * in the configured campus timezone.
 */
export const getCampusTomorrow = (now: Date = new Date()) => {
  const today = getCampusNow(now);
  const [y, m, d] = today.dateStr.split('-').map((n) => parseInt(n, 10));
  const tomorrowUtc = new Date(Date.UTC(y, m - 1, d + 1, 12, 0, 0));
  const year = tomorrowUtc.getUTCFullYear();
  const month = String(tomorrowUtc.getUTCMonth() + 1).padStart(2, '0');
  const day = String(tomorrowUtc.getUTCDate()).padStart(2, '0');
  return {
    dateStr: `${year}-${month}-${day}`,
    dayOfWeek: tomorrowUtc.getUTCDay(),
  };
};

/**
 * Checks whether a pickup slot (`YYYY-MM-DD`, `endTime` HH:MM) has already expired
 * in the campus timezone.
 */
export const isPickupSlotExpired = (slotDate: string, slotEndTime: string, now = new Date()): boolean => {
  const campus = getCampusNow(now);
  if (slotDate < campus.dateStr) return true;
  if (slotDate > campus.dateStr) return false;
  return slotEndTime <= campus.timeStr;
};

/**
 * Checks if HH:MM current campus time falls within [openTime, closeTime].
 */
export const isWithinOperatingHours = (openTime: string, closeTime: string, now = new Date()): boolean => {
  const { timeStr } = getCampusNow(now);
  if (openTime <= closeTime) {
    return timeStr >= openTime && timeStr <= closeTime;
  }
  // Overnight wrap (unlikely for canteen, supported cleanly)
  return timeStr >= openTime || timeStr <= closeTime;
};
