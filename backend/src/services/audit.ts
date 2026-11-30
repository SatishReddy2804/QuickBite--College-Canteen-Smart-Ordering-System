import { Request } from 'express';
import { AuditLog } from '../models/AuditLog.js';
import { logger } from '../utils/logger.js';

const SENSITIVE_KEY_PATTERN = /(password|token|secret|signature|card|cvv|authorization|keySecret)/i;

const sanitizeDetails = (input: any): any => {
  if (input === null || input === undefined) return input;
  if (Array.isArray(input)) return input.map(sanitizeDetails);
  if (typeof input === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(input)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeDetails(v);
      }
    }
    return out;
  }
  return input;
};

export interface RecordAuditParams {
  actorId?: string;
  actorRole: 'CUSTOMER' | 'OWNER' | 'SYSTEM';
  action: string;
  entity: string;
  entityId?: string;
  details?: Record<string, any>;
  req?: Request;
}

export const recordAudit = async (params: RecordAuditParams): Promise<void> => {
  try {
    const ipAddress =
      params.req?.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
      params.req?.ip ||
      undefined;

    await AuditLog.create({
      actorId: params.actorId,
      actorRole: params.actorRole,
      action: params.action,
      entity: params.entity,
      entityId: params.entityId,
      details: sanitizeDetails(params.details || {}),
      ipAddress,
    });
  } catch (err) {
    logger.warn({ err, action: params.action }, 'Audit log persistence warning');
  }
};
