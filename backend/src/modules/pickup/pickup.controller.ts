import { Request, Response } from 'express';
import { PickupSlot } from '../../models/PickupSlot.js';
import { Order } from '../../models/Order.js';

// Helper to seed/ensure pickup slots exist for a given date
export const ensureSlotsForDate = async (dateStr: string) => {
  const existingCount = await PickupSlot.countDocuments({ date: dateStr });
  if (existingCount > 0) return;

  const slots = [];
  const hours = [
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
  ];

  for (const h of hours) {
    slots.push({
      date: dateStr,
      startTime: h.start,
      endTime: h.end,
      windowLabel: `${h.start} – ${h.end}`,
      maxCapacity: 15,
      reservedCount: 0,
      status: 'AVAILABLE',
    });
  }

  await PickupSlot.insertMany(slots);
};

export const getPickupSlots = async (req: Request, res: Response) => {
  const dateStr = (req.query.date as string) || new Date().toISOString().split('T')[0];
  await ensureSlotsForDate(dateStr);

  const slots = await PickupSlot.find({ date: dateStr }).sort({ startTime: 1 });
  res.json({ success: true, date: dateStr, slots });
};

export const reservePickupSlot = async (slotId: string) => {
  const slot = await PickupSlot.findById(slotId);
  if (!slot) {
    throw new Error('Pickup slot not found');
  }

  if (slot.reservedCount >= slot.maxCapacity) {
    throw new Error('Selected pickup slot is at maximum kitchen capacity. Please choose another slot.');
  }

  slot.reservedCount += 1;
  if (slot.reservedCount >= slot.maxCapacity) {
    slot.status = 'FULL';
  } else if (slot.reservedCount >= slot.maxCapacity - 3) {
    slot.status = 'LIMITED';
  }
  await slot.save();
  return slot;
};
