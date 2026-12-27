import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import http from 'http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { Order } from '../models/Order.js';
import { OrderFeedback } from '../models/OrderFeedback.js';
import { Payment } from '../models/Payment.js';
import { User } from '../models/User.js';
import { MenuItem } from '../models/MenuItem.js';
import { CanteenSettings } from '../models/CanteenSettings.js';
import { AuditLog } from '../models/AuditLog.js';
import * as inventoryService from '../services/inventory.service.js';

let server: http.Server;
let baseUrl: string;

const ownerId = new mongoose.Types.ObjectId().toString();
const customerAId = new mongoose.Types.ObjectId().toString();
const customerBId = new mongoose.Types.ObjectId().toString();

const signToken = (userId: string, role: 'CUSTOMER' | 'OWNER', name: string) =>
  jwt.sign(
    { userId, email: `${name.toLowerCase()}@test.edu`, role, name },
    config.jwtAccessSecret,
    { expiresIn: '1h' }
  );

const apiCall = async (path: string, options: RequestInit = {}) => {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data: any = await res.json();
  return { status: res.status, data };
};

describe('QuickBite Order Notes, Order Feedback & Payment Details Suite', () => {
  const ownerToken = signToken(ownerId, 'OWNER', 'Owner');
  const tokenA = signToken(customerAId, 'CUSTOMER', 'StudentA');
  const tokenB = signToken(customerBId, 'CUSTOMER', 'StudentB');

  beforeAll(() => {
    const app = createApp();
    server = app.listen(0);
    const addr = server.address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(() => {
    if (server) server.close();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(AuditLog, 'create').mockResolvedValue({} as any);
  });

  it('persists sanitized specialInstructions on order creation and blocks HTML tags', async () => {
    const menuId = new mongoose.Types.ObjectId();

    vi.spyOn(Order, 'findOne').mockResolvedValue(null);
    vi.spyOn(CanteenSettings, 'findOne').mockResolvedValue({
      key: 'DEFAULT',
      isOpen: true,
      scheduleEnabled: false,
      kitchenCapacity: 4,
    } as any);
    vi.spyOn(User, 'findById').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(customerAId),
      name: 'Student A',
      email: 'a@test.edu',
      studentId: 'S001',
    } as any);
    vi.spyOn(MenuItem, 'findById').mockResolvedValue({
      _id: menuId,
      name: 'Paneer Wrap',
      price: 90,
      variableCost: 40,
      discountPercent: 0,
      prepTimeMinutes: 10,
      isAvailable: true,
      isSoldOut: false,
      isArchived: false,
    } as any);
    vi.spyOn(Order, 'countDocuments').mockResolvedValue(0);
    vi.spyOn(inventoryService, 'reserveInventoryForOrder').mockResolvedValue([]);

    let capturedPayload: any = null;
    vi.spyOn(Order, 'create').mockImplementation(async (doc: any) => {
      capturedPayload = doc;
      return { ...doc, createdAt: new Date() } as any;
    });

    const res = await apiCall('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        items: [{ menuItemId: menuId.toString(), quantity: 1 }],
        pickupPreference: 'ASAP',
        specialInstructions: '<script>alert(1)</script> Less spicy, pack separately',
      }),
    });

    expect(res.status).toBe(201);
    expect(capturedPayload.specialInstructions).toBe('alert(1) Less spicy, pack separately');
  });

  it('enforces order feedback eligibility, ownership, duplicate prevention, editing, and owner retrieval', async () => {
    const orderId = new mongoose.Types.ObjectId();
    const menuId = new mongoose.Types.ObjectId();

    // Non-completed order is ineligible
    vi.spyOn(Order, 'findById').mockResolvedValueOnce({
      _id: orderId,
      orderNumber: 'QB-20261227-0101',
      customer: { userId: new mongoose.Types.ObjectId(customerAId) },
      status: 'PREPARING',
      items: [{ menuItemId: menuId }],
    } as any);

    const notCompleted = await apiCall('/api/v1/reviews/order', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        orderId: orderId.toString(),
        overallRating: 5,
        foodQualityRating: 5,
        tasteRating: 5,
        packagingRating: 5,
        pickupExperienceRating: 5,
      }),
    });
    expect(notCompleted.status).toBe(400);

    // Another customer cannot submit feedback for Customer A's order
    vi.spyOn(Order, 'findById').mockResolvedValueOnce({
      _id: orderId,
      orderNumber: 'QB-20261227-0101',
      customer: { userId: new mongoose.Types.ObjectId(customerAId) },
      status: 'COMPLETED',
      items: [{ menuItemId: menuId }],
    } as any);

    const wrongOwner = await apiCall('/api/v1/reviews/order', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        orderId: orderId.toString(),
        overallRating: 4,
        foodQualityRating: 4,
        tasteRating: 4,
        packagingRating: 4,
        pickupExperienceRating: 4,
      }),
    });
    expect(wrongOwner.status).toBe(403);

    // Valid completed order submission by Customer A
    vi.spyOn(Order, 'findById').mockResolvedValue({
      _id: orderId,
      orderNumber: 'QB-20261227-0101',
      customer: { userId: new mongoose.Types.ObjectId(customerAId) },
      status: 'COMPLETED',
      items: [{ menuItemId: menuId }],
    } as any);
    vi.spyOn(OrderFeedback, 'findOne').mockResolvedValueOnce(null);
    const fbDoc: any = {
      _id: new mongoose.Types.ObjectId(),
      orderId,
      orderNumber: 'QB-20261227-0101',
      customerId: new mongoose.Types.ObjectId(customerAId),
      overallRating: 5,
      foodQualityRating: 5,
      tasteRating: 5,
      packagingRating: 4,
      pickupExperienceRating: 5,
      comment: 'Hot and fresh!',
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(OrderFeedback, 'create').mockResolvedValue(fbDoc);

    const okFb = await apiCall('/api/v1/reviews/order', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        orderId: orderId.toString(),
        overallRating: 5,
        foodQualityRating: 5,
        tasteRating: 5,
        packagingRating: 4,
        pickupExperienceRating: 5,
        comment: '<b>Hot</b> and fresh!',
      }),
    });
    expect(okFb.status).toBe(201);

    // Duplicate feedback returns 409
    vi.spyOn(OrderFeedback, 'findOne').mockResolvedValueOnce(fbDoc);
    const dupFb = await apiCall('/api/v1/reviews/order', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        orderId: orderId.toString(),
        overallRating: 5,
        foodQualityRating: 5,
        tasteRating: 5,
        packagingRating: 5,
        pickupExperienceRating: 5,
      }),
    });
    expect(dupFb.status).toBe(409);

    // Edit feedback succeeds for owner of feedback, blocked for Customer B
    vi.spyOn(OrderFeedback, 'findOne').mockResolvedValueOnce(fbDoc);
    const editBlocked = await apiCall(`/api/v1/reviews/order/${orderId.toString()}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        overallRating: 1,
        foodQualityRating: 1,
        tasteRating: 1,
        packagingRating: 1,
        pickupExperienceRating: 1,
      }),
    });
    expect(editBlocked.status).toBe(403);

    vi.spyOn(OrderFeedback, 'findOne').mockResolvedValueOnce(fbDoc);
    const editOk = await apiCall(`/api/v1/reviews/order/${orderId.toString()}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        overallRating: 4,
        foodQualityRating: 5,
        tasteRating: 4,
        packagingRating: 4,
        pickupExperienceRating: 5,
        comment: 'Updated comment',
      }),
    });
    expect(editOk.status).toBe(200);
    expect(fbDoc.overallRating).toBe(4);

    // Customer cannot call owner feedback endpoint
    const custForbidden = await apiCall('/api/v1/reviews/owner/feedback', {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(custForbidden.status).toBe(403);

    // Owner retrieves aggregated feedback
    vi.spyOn(OrderFeedback, 'find')
      .mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockReturnValue({
            sort: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([fbDoc]),
            }),
          }),
        }),
      } as any)
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([fbDoc]),
        }),
      } as any);

    const ownerFb = await apiCall('/api/v1/reviews/owner/feedback', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(ownerFb.status).toBe(200);
    expect(ownerFb.data.summary.totalCount).toBe(1);
    expect(ownerFb.data.feedbacks.length).toBe(1);
  });

  it('enforces order ownership on GET /api/v1/payments/order/:orderId', async () => {
    const orderId = new mongoose.Types.ObjectId().toString();
    vi.spyOn(Order, 'findById').mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: orderId,
        customer: { userId: new mongoose.Types.ObjectId(customerAId) },
        orderNumber: 'QB-20261227-0102',
        paymentStatus: 'PAID',
      }),
    } as any);
    vi.spyOn(Payment, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue({
        gateway: 'RAZORPAY',
        status: 'SUCCESS',
        reconciliationStatus: 'VERIFIED',
      }),
    } as any);

    const forbidden = await apiCall(`/api/v1/payments/order/${orderId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    expect(forbidden.status).toBe(403);

    const ok = await apiCall(`/api/v1/payments/order/${orderId}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(ok.status).toBe(200);
    expect(ok.data.payment.status).toBe('SUCCESS');
  });
});
