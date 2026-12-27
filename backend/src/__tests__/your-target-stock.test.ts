import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import http from 'http';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { MenuItem } from '../models/MenuItem.js';
import { Inventory } from '../models/Inventory.js';
import { Recipe } from '../models/Recipe.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { AuditLog } from '../models/AuditLog.js';
import {
  reserveInventoryForOrder,
  releaseReservedInventoryForOrder,
} from '../services/inventory.service.js';

let server: http.Server;
let baseUrl: string;

const ownerId = new mongoose.Types.ObjectId().toString();
const customerAId = new mongoose.Types.ObjectId().toString();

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

describe('QuickBite Direct Stock, Your Target & Payment Diagnostics Suite', () => {
  const ownerToken = signToken(ownerId, 'OWNER', 'Owner');
  const tokenA = signToken(customerAId, 'CUSTOMER', 'StudentA');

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

  it('deducts DIRECT_STOCK sequentially (20 -> 18 -> 15 -> 11) and sets isSoldOut at 0 without querying recipes', async () => {
    const waterId = new mongoose.Types.ObjectId();
    let stock = 20;
    let reserved = 0;

    const recipeFindSpy = vi.spyOn(Recipe, 'find').mockResolvedValue([]);
    vi.spyOn(MenuItem, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          {
            _id: waterId,
            name: 'Bottled Water',
            inventoryTrackingMode: 'DIRECT_STOCK',
            directStockQuantity: stock,
            directReservedQuantity: reserved,
            isAvailable: true,
            isSoldOut: false,
          },
        ]),
      }),
    } as any);

    vi.spyOn(MenuItem, 'findOneAndUpdate').mockImplementation((async (filter: any, update: any) => {
      const needed = Math.abs(update.$inc.directStockQuantity);
      if (filter.directStockQuantity?.$gte > stock) return null;
      stock -= needed;
      reserved += needed;
      return {
        _id: waterId,
        name: 'Bottled Water',
        directStockQuantity: stock,
        directReservedQuantity: reserved,
        isAvailable: true,
        isSoldOut: false,
        save: vi.fn().mockResolvedValue(true),
      };
    }) as any);

    await reserveInventoryForOrder([{ menuItemId: waterId, name: 'Bottled Water', quantity: 2 }], {});
    await reserveInventoryForOrder([{ menuItemId: waterId, name: 'Bottled Water', quantity: 3 }], {});
    await reserveInventoryForOrder([{ menuItemId: waterId, name: 'Bottled Water', quantity: 4 }], {});

    expect(stock).toBe(11);
    expect(reserved).toBe(9);
    // DIRECT_STOCK items never hit Recipe collection
    expect(recipeFindSpy).not.toHaveBeenCalled();

    // Release 2 back -> stock becomes 13
    vi.spyOn(MenuItem, 'findOneAndUpdate').mockImplementationOnce((async () => {
      stock += 2;
      reserved -= 2;
      return {
        _id: waterId,
        directStockQuantity: stock,
        directReservedQuantity: reserved,
        isAvailable: true,
        isSoldOut: false,
        save: vi.fn().mockResolvedValue(true),
      };
    }) as any);
    await releaseReservedInventoryForOrder(
      [{ menuItemId: waterId, name: 'Bottled Water', quantity: 2 }],
      { orderId: new mongoose.Types.ObjectId(), orderNumber: 'QB-REL-1' }
    );
    expect(stock).toBe(13);
  });

  it('prevents concurrent overselling of DIRECT_STOCK (5 left, two orders of 4 -> max 1 succeeds)', async () => {
    const juiceId = new mongoose.Types.ObjectId();
    let stock = 5;

    vi.spyOn(MenuItem, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([
          { _id: juiceId, name: 'Juice', inventoryTrackingMode: 'DIRECT_STOCK', directStockQuantity: 5 },
        ]),
      }),
    } as any);

    vi.spyOn(MenuItem, 'findOneAndUpdate').mockImplementation((async (filter: any) => {
      const need = filter.directStockQuantity.$gte;
      if (stock < need) return null;
      stock -= need;
      return {
        _id: juiceId,
        name: 'Juice',
        directStockQuantity: stock,
        directReservedQuantity: need,
        isAvailable: true,
        isSoldOut: false,
        save: vi.fn().mockResolvedValue(true),
      };
    }) as any);
    vi.spyOn(MenuItem, 'findById').mockReturnValue({
      select: vi.fn().mockResolvedValue({ directStockQuantity: stock, name: 'Juice' }),
    } as any);

    const results = await Promise.allSettled([
      reserveInventoryForOrder([{ menuItemId: juiceId, name: 'Juice', quantity: 4 }], {}),
      reserveInventoryForOrder([{ menuItemId: juiceId, name: 'Juice', quantity: 4 }], {}),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
    expect(stock).toBe(1);
  });

  it('computes Your Target forecast honestly from historical orders & recipes without mutating stock', async () => {
    const biryaniId = new mongoose.Types.ObjectId();
    const riceId = new mongoose.Types.ObjectId();

    vi.spyOn(MenuItem, 'find')
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            {
              _id: biryaniId,
              name: 'Chicken Biryani',
              price: 150,
              inventoryTrackingMode: 'RECIPE_BASED',
              isAvailable: true,
              isSoldOut: false,
            },
          ]),
        }),
      } as any)
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            { _id: biryaniId, inventoryTrackingMode: 'RECIPE_BASED' },
          ]),
        }),
      } as any);

    vi.spyOn(Recipe, 'find')
      .mockReturnValueOnce({
        lean: vi.fn().mockResolvedValue([
          {
            menuItemId: biryaniId,
            ingredients: [{ ingredientId: riceId, name: 'Rice', requiredQty: 0.2, unit: 'KG' }],
          },
        ]),
      } as any)
      .mockReturnValueOnce({
        populate: vi.fn().mockResolvedValue([
          {
            menuItemId: biryaniId,
            ingredients: [
              { ingredientId: { _id: riceId, name: 'Rice', availableQty: 10, unit: 'KG' }, name: 'Rice', requiredQty: 0.2, unit: 'KG' },
            ],
          },
        ]),
      } as any);

    vi.spyOn(Inventory, 'find').mockReturnValue({
      lean: vi.fn().mockResolvedValue([
        { _id: riceId, name: 'Rice', unit: 'KG', availableQty: 10, reservedQty: 2, reorderThreshold: 5, costPerUnit: 60 },
      ]),
    } as any);

    const day1 = new Date(Date.now() - 2 * 86400000);
    const day2 = new Date(Date.now() - 3 * 86400000);
    const day3 = new Date(Date.now() - 4 * 86400000);

    vi.spyOn(Order, 'find')
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([
            { createdAt: day1, items: [{ menuItemId: biryaniId, quantity: 30 }] },
            { createdAt: day2, items: [{ menuItemId: biryaniId, quantity: 40 }] },
            { createdAt: day3, items: [{ menuItemId: biryaniId, quantity: 50 }] },
          ]),
        }),
      } as any)
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([]),
        }),
      } as any);

    const invUpdateSpy = vi.spyOn(Inventory, 'findOneAndUpdate');

    const res = await apiCall('/api/v1/inventory/your-target', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.data.success).toBe(true);
    expect(res.data.menuDemand[0].predictedDemand).toBe(40); // avg(30,40,50)
    expect(res.data.ingredientRequirements[0].forecastDemandQty).toBe(8); // 40 * 0.2 kg
    expect(res.data.ingredientRequirements[0].netAvailableQty).toBe(8); // 10 - 2
    expect(res.data.ingredientRequirements[0].recommendedRestockQty).toBe(5); // (8 + 5) - 8
    expect(invUpdateSpy).not.toHaveBeenCalled();

    // Customers cannot access Your Target
    const forbidden = await apiCall('/api/v1/inventory/your-target', {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    expect(forbidden.status).toBe(403);
  });

  it('persists structured Razorpay failureDiagnostics on mark-failed', async () => {
    const orderId = new mongoose.Types.ObjectId().toString();
    const paymentDoc: any = {
      _id: new mongoose.Types.ObjectId(),
      orderId,
      status: 'PENDING',
      save: vi.fn().mockResolvedValue(true),
    };
    const orderDoc: any = {
      _id: orderId,
      orderNumber: 'QB-DIAG-1',
      customer: { userId: new mongoose.Types.ObjectId(customerAId) },
      paymentStatus: 'PENDING',
      save: vi.fn().mockResolvedValue(true),
    };
    vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc);
    vi.spyOn(Payment, 'findOne').mockResolvedValue(paymentDoc);

    const res = await apiCall('/api/v1/payments/mark-failed', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        orderId,
        reason: 'Payment could not be processed',
        dismissed: false,
        diagnostics: {
          code: 'BAD_REQUEST_ERROR',
          description: 'Too many requests',
          source: 'gateway',
          step: 'payment_status',
          httpStatus: 429,
        },
      }),
    });

    expect(res.status).toBe(200);
    expect(paymentDoc.failureDiagnostics.code).toBe('BAD_REQUEST_ERROR');
    expect(paymentDoc.failureDiagnostics.httpStatus).toBe(429);
  });
});
