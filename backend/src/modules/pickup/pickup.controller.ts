import { Request, Response } from 'express';
import { PickupSlot } from '../../models/PickupSlot.js';
import { getCampusNow, isPickupSlotExpired } from '../../services/time.service.js';
import { socketEvents } from '../../sockets/index.js';

const DEFAULT_DAILY_WINDOWS = [
  { start: '08:30', end: '08:45' },
  { start: '08:45', end: '09:00' },
  { start: '09:00', end: '09:15' },
  { start: '09:15', end: '09:30' },
  { start: '09:30', end: '09:45' },
  { start: '09:45', end: '10:00' },
  { start: '10:00', end: '10:15' },
  { start: '10:15', end: '10:30' },
  { start: '10:30', end: '10:45' },
  { start: '10:45', end: '11:00' },
  { start: '11:00', end: '11:15' },
  { start: '11:15', end: '11:30' },
  { start: '11:30', end: '11:45' },
  { start: '11:45', end: '12:00' },
  { start: '12:00', end: '12:15' },
  { start: '12:15', end: '12:30' },
  { start: '12:30', end: '12:45' },
  { start: '12:45', end: '13:00' },
  { start: '13:00', end: '13:15' },
  { start: '13:15', end: '13:30' },
  { start: '13:30', end: '13:45' },
  { start: '13:45', end: '14:00' },
  { start: '14:00', end: '14:30' },
  { start: '15:00', end: '15:30' },
  { start: '16:00', end: '16:30' },
  { start: '17:00', end: '17:30' },
  { start: '18:00', end: '18:30' },
  { start: '19:00', end: '19:30' },
  { start: '20:00', end: '20:30' },
];

const computeSlotStatus = (reservedCount: number, maxCapacity: number): 'AVAILABLE' | 'LIMITED' | 'FULL' => {
  if (reservedCount >= maxCapacity) return 'FULL';
  if (reservedCount >= Math.max(1, maxCapacity - 3)) return 'LIMITED';
  return 'AVAILABLE';
};

/**
 * Ensures daily pickup slots exist idempotently without duplicating.
 */
export const ensureSlotsForDate = async (dateStr: string) => {
  const existingCount = await PickupSlot.countDocuments({ date: dateStr });
  if (existingCount > 0) return;

  const ops = DEFAULT_DAILY_WINDOWS.map((h) => ({
    updateOne: {
      filter: { date: dateStr, startTime: h.start },
      update: {
        $setOnInsert: {
          date: dateStr,
          startTime: h.start,
          endTime: h.end,
          windowLabel: `${h.start} – ${h.end}`,
          maxCapacity: 15,
          reservedCount: 0,
          status: 'AVAILABLE' as const,
        },
      },
      upsert: true,
    },
  }));

  await PickupSlot.bulkWrite(ops, { ordered: false });
};

export const getPickupSlots = async (req: Request, res: Response) => {
  const campusNow = getCampusNow();
  const dateStr = (req.query.date as string) || campusNow.dateStr;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return res.status(400).json({ success: false, error: 'Invalid date format (expected YYYY-MM-DD)' });
  }

  await ensureSlotsForDate(dateStr);

  const slots = await PickupSlot.find({ date: dateStr }).sort({ startTime: 1 }).lean();
  const enriched = slots.map((s) => ({
    ...s,
    remainingCapacity: Math.max(0, s.maxCapacity - s.reservedCount),
    isExpired: isPickupSlotExpired(s.date, s.endTime),
  }));

  res.json({
    success: true,
    date: dateStr,
    campusTime: campusNow.timeStr,
    slots: enriched,
  });
};

/**
 * Atomically reserves 1 unit of pickup capacity if slot exists, is not expired,
 * and `reservedCount < maxCapacity`. Safe under concurrent checkouts.
 */
export const reservePickupSlot = async (slotId: string) => {
  const slotSnapshot = await PickupSlot.findById(slotId).lean();
  if (!slotSnapshot) {
    throw new Error('Pickup slot not found');
  }

  if (isPickupSlotExpired(slotSnapshot.date, slotSnapshot.endTime)) {
    throw new Error('Selected pickup slot has already expired. Please choose an upcoming time slot.');
  }

  const reserved = await PickupSlot.findOneAndUpdate(
    {
      _id: slotId,
      $expr: { $lt: ['$reservedCount', '$maxCapacity'] },
    },
    { $inc: { reservedCount: 1 } },
    { new: true }
  );

  if (!reserved) {
    throw new Error('Selected pickup slot just reached full capacity. Please pick another slot.');
  }

  const nextStatus = computeSlotStatus(reserved.reservedCount, reserved.maxCapacity);
  if (reserved.status !== nextStatus) {
    reserved.status = nextStatus;
    await reserved.save();
  }

  socketEvents.pickupSlotUpdated(reserved);
  return reserved;
};

/**
 * Atomically releases 1 reserved slot unit upon rollback, cancellation, or payment failure.
 */
export const releasePickupSlot = async (slotId: string) => {
  const released = await PickupSlot.findOneAndUpdate(
    {
      _id: slotId,
      reservedCount: { $gt: 0 },
    },
    { $inc: { reservedCount: -1 } },
    { new: true }
  );

  if (released) {
    const nextStatus = computeSlotStatus(released.reservedCount, released.maxCapacity);
    if (released.status !== nextStatus) {
      released.status = nextStatus;
      await released.save();
    }
    socketEvents.pickupSlotUpdated(released);
  }

  return released;
};
