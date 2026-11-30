import { Request, Response } from 'express';
import { z } from 'zod';
import { CanteenSettings } from '../../models/CanteenSettings.js';
import { socketEvents } from '../../sockets/index.js';
import { recordAudit } from '../../services/audit.js';
import { isWithinOperatingHours } from '../../services/time.service.js';

const updateSettingsSchema = z.object({
  canteenName: z.string().min(2).max(100).optional(),
  isOpen: z.boolean().optional(),
  closureMessage: z.string().max(300).optional(),
  scheduleEnabled: z.boolean().optional(),
  openTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format HH:MM').optional(),
  closeTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format HH:MM').optional(),
  allowScheduledWhenClosed: z.boolean().optional(),
  kitchenCapacity: z.number().int().min(1).max(20).optional(),
});

export const getOrCreateCanteenSettings = async () => {
  let settings = await CanteenSettings.findOne({ key: 'DEFAULT' });
  if (!settings) {
    settings = await CanteenSettings.create({ key: 'DEFAULT', isOpen: true });
  }
  const withinHours = !settings.scheduleEnabled || isWithinOperatingHours(settings.openTime, settings.closeTime);
  const effectivelyOpen = settings.isOpen && withinHours;

  return { settings, effectivelyOpen, withinHours };
};

export const getCanteenStatus = async (_req: Request, res: Response) => {
  const { settings, effectivelyOpen, withinHours } = await getOrCreateCanteenSettings();

  res.json({
    success: true,
    settings: {
      canteenName: settings.canteenName,
      isOpen: settings.isOpen,
      effectivelyOpen,
      withinOperatingHours: withinHours,
      closureMessage: settings.closureMessage,
      scheduleEnabled: settings.scheduleEnabled,
      openTime: settings.openTime,
      closeTime: settings.closeTime,
      allowScheduledWhenClosed: settings.allowScheduledWhenClosed,
      kitchenCapacity: settings.kitchenCapacity,
      updatedAt: settings.updatedAt,
    },
  });
};

export const updateCanteenStatus = async (req: Request, res: Response) => {
  const data = updateSettingsSchema.parse(req.body);

  const settings = await CanteenSettings.findOneAndUpdate(
    { key: 'DEFAULT' },
    {
      ...data,
      updatedBy: req.user?.userId,
    },
    { new: true, upsert: true }
  );

  const withinHours = !settings.scheduleEnabled || isWithinOperatingHours(settings.openTime, settings.closeTime);
  const effectivelyOpen = settings.isOpen && withinHours;

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'CANTEEN_SETTINGS_UPDATED',
    entity: 'CanteenSettings',
    entityId: settings._id.toString(),
    details: { ...data, effectivelyOpen },
    req,
  });

  socketEvents.canteenStatusChanged({
    isOpen: settings.isOpen,
    effectivelyOpen,
    closureMessage: settings.closureMessage,
  });

  res.json({
    success: true,
    message: `Canteen status updated (${effectivelyOpen ? 'OPEN' : 'CLOSED'})`,
    settings: {
      ...settings.toObject(),
      effectivelyOpen,
      withinOperatingHours: withinHours,
    },
  });
};
