import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import http from 'http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { Order } from '../models/Order.js';
import { Review } from '../models/Review.js';
import { MenuItem } from '../models/MenuItem.js';
import { AuditLog } from '../models/AuditLog.js';
import { socketEvents } from '../sockets/index.js';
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

describe('QuickBite Item Reviews, Real-Time Broadcast & Forecasting Fallback Suite', () => {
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

  it('rejects item review submission when order is not COMPLETED or belongs to another customer', async () => {
    const orderId = new mongoose.Types.ObjectId();
    const idliId = new mongoose.Types.ObjectId();

    vi.spyOn(Order, 'findById').mockResolvedValue({
      _id: orderId,
      status: 'PREPARING',
      customer: { userId: new mongoose.Types.ObjectId(customerAId), name: 'StudentA' },
      items: [{ menuItemId: idliId, name: 'Idli', quantity: 2 }],
    } as any);

    const notCompleted = await apiCall('/api/v1/reviews', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        orderId: orderId.toString(),
        menuItemId: idliId.toString(),
        rating: 5,
        comment: 'Great!',
      }),
    });
    expect(notCompleted.status).toBe(400);

    const wrongCustomer = await apiCall('/api/v1/reviews', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({
        orderId: orderId.toString(),
        menuItemId: idliId.toString(),
        rating: 5,
        comment: 'Great!',
      }),
    });
    expect(wrongCustomer.status).toBe(403);
  });

  it('creates a sanitized item review and emits review:created for the exact menuItemId', async () => {
    const orderId = new mongoose.Types.ObjectId();
    const idliId = new mongoose.Types.ObjectId();
    const reviewId = new mongoose.Types.ObjectId();

    vi.spyOn(Order, 'findById').mockResolvedValue({
      _id: orderId,
      status: 'COMPLETED',
      customer: { userId: new mongoose.Types.ObjectId(customerAId), name: 'StudentA' },
      items: [{ menuItemId: idliId, name: 'Idli', quantity: 2 }],
    } as any);

    vi.spyOn(Review, 'findOne').mockResolvedValue(null);
    vi.spyOn(Review, 'create').mockImplementation(async (doc: any) => ({
      _id: reviewId,
      ...doc,
      createdAt: new Date('2026-12-27T12:00:00Z'),
    }) as any);
    vi.spyOn(Review, 'aggregate').mockResolvedValue([
      { _id: idliId, avgRating: 4.8, count: 5 },
    ] as any);

    const emitSpy = vi.spyOn(socketEvents, 'reviewCreated').mockImplementation(() => {});

    const res = await apiCall('/api/v1/reviews', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        orderId: orderId.toString(),
        menuItemId: idliId.toString(),
        rating: 5,
        comment: '<b>Idli</b> is very tasty and freshly prepared.',
      }),
    });

    expect(res.status).toBe(201);
    expect(res.data.success).toBe(true);
    expect(res.data.review.comment).toBe('Idli is very tasty and freshly prepared.');
    expect(res.data.updatedAverageRating).toBe(4.8);
    expect(res.data.updatedReviewCount).toBe(5);
    expect(emitSpy).toHaveBeenCalledTimes(1);
    expect(emitSpy.mock.calls[0][0]).toMatchObject({
      reviewId: reviewId.toString(),
      menuItemId: idliId.toString(),
      rating: 5,
      comment: 'Idli is very tasty and freshly prepared.',
      verifiedPurchase: true,
      updatedAverageRating: 4.8,
      updatedReviewCount: 5,
    });
  });

  it('updates an existing review on duplicate submission for same order, customer, and menuItem', async () => {
    const orderId = new mongoose.Types.ObjectId();
    const idliId = new mongoose.Types.ObjectId();
    const reviewId = new mongoose.Types.ObjectId();
    const saveMock = vi.fn().mockResolvedValue(true);

    vi.spyOn(Order, 'findById').mockResolvedValue({
      _id: orderId,
      status: 'COMPLETED',
      customer: { userId: new mongoose.Types.ObjectId(customerAId), name: 'StudentA' },
      items: [{ menuItemId: idliId, name: 'Idli', quantity: 1 }],
    } as any);

    vi.spyOn(Review, 'findOne').mockResolvedValue({
      _id: reviewId,
      orderId,
      customerId: new mongoose.Types.ObjectId(customerAId),
      menuItemId: idliId,
      rating: 3,
      comment: 'Okay',
      createdAt: new Date(),
      save: saveMock,
    } as any);
    vi.spyOn(Review, 'aggregate').mockResolvedValue([
      { _id: idliId, avgRating: 5, count: 1 },
    ] as any);
    vi.spyOn(socketEvents, 'reviewCreated').mockImplementation(() => {});

    const res = await apiCall('/api/v1/reviews', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        orderId: orderId.toString(),
        menuItemId: idliId.toString(),
        rating: 5,
        comment: 'Actually super fresh!',
      }),
    });

    expect(res.status).toBe(200);
    expect(saveMock).toHaveBeenCalledTimes(1);
    expect(res.data.review.rating).toBe(5);
    expect(res.data.review.comment).toBe('Actually super fresh!');
  });

  it('lists eligible completed orders for item review and restricts owner item-reviews endpoint to OWNER', async () => {
    const orderId = new mongoose.Types.ObjectId();
    const idliId = new mongoose.Types.ObjectId();

    const orderChain: any = {
      select: vi.fn().mockReturnThis(),
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([
        {
          _id: orderId,
          orderNumber: 'QB-1042',
          createdAt: new Date('2026-12-27T10:00:00Z'),
        },
      ]),
    };
    vi.spyOn(Order, 'find').mockReturnValue(orderChain);

    const reviewChain: any = {
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([
        { orderId, rating: 5, comment: 'Fresh!' },
      ]),
    };
    vi.spyOn(Review, 'find').mockReturnValue(reviewChain);

    const eligRes = await apiCall(`/api/v1/reviews/eligible-orders/${idliId.toString()}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(eligRes.status).toBe(200);
    expect(eligRes.data.eligibleOrders).toHaveLength(1);
    expect(eligRes.data.eligibleOrders[0]).toMatchObject({
      orderId: orderId.toString(),
      orderNumber: 'QB-1042',
      existingReview: { rating: 5, comment: 'Fresh!' },
    });

    const forbiddenOwner = await apiCall('/api/v1/reviews/owner/item-reviews', {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(forbiddenOwner.status).toBe(403);

    const ownerReviewChain: any = {
      populate: vi.fn().mockReturnThis(),
      sort: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([
        {
          _id: new mongoose.Types.ObjectId(),
          menuItemId: { _id: idliId, name: 'Idli', price: 40 },
          customerId: { _id: new mongoose.Types.ObjectId(customerAId), name: 'StudentA' },
          orderId: { _id: orderId, orderNumber: 'QB-1042' },
          rating: 5,
          comment: 'Fresh!',
          createdAt: new Date(),
        },
      ]),
    };
    vi.spyOn(Review, 'find').mockReturnValue(ownerReviewChain);

    const ownerRes = await apiCall('/api/v1/reviews/owner/item-reviews', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.data.success).toBe(true);
    expect(ownerRes.data.summary).toEqual({ totalCount: 1, averageRating: 5 });
    expect(ownerRes.data.reviews).toHaveLength(1);
  });

  it('returns finite forecasting metrics and null validation metrics instead of NaN in fallback mode', async () => {
    const idliId = new mongoose.Types.ObjectId();

    const menuChain: any = {
      populate: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([
        { _id: idliId, name: 'Idli', price: 40, variableCost: 15, category: { name: 'South Indian', menuType: 'PREPARED' } },
      ]),
    };
    vi.spyOn(MenuItem, 'find').mockReturnValue(menuChain);
    vi.spyOn(Order, 'aggregate').mockResolvedValue([]);
    vi.spyOn(inventoryService, 'computeMenuItemStockCapability').mockResolvedValue(new Map());

    const res = await apiCall('/api/v1/analytics/forecasting', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.data.success).toBe(true);
    expect(Array.isArray(res.data.forecasts)).toBe(true);
    expect(res.data.forecasts).toHaveLength(1);
    const first = res.data.forecasts[0];
    expect(first.validationMetrics).toEqual({
      mae: null,
      rmse: null,
      mape: null,
      holdoutObservations: 0,
    });
    expect(first.confidenceScore).toBeUndefined();
    expect(first.dataSufficiency).toBe('INSUFFICIENT_DATA');
    expect(Number.isFinite(first.predictedDemand)).toBe(true);
    expect(Number.isFinite(first.historicalAvgDaily)).toBe(true);
  });
});
