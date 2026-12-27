import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import http from 'http';
import crypto from 'crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { WebhookEvent } from '../models/WebhookEvent.js';
import { Inventory } from '../models/Inventory.js';
import { InventoryMovement } from '../models/InventoryMovement.js';
import { Recipe } from '../models/Recipe.js';
import { MenuItem } from '../models/MenuItem.js';
import { AuditLog } from '../models/AuditLog.js';
import { reserveInventoryForOrder, releaseReservedInventoryForOrder } from '../services/inventory.service.js';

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

describe('QuickBite Payment & Inventory/Recipe Regression Suite', () => {
  const ownerToken = signToken(ownerId, 'OWNER', 'Owner');
  const tokenA = signToken(customerAId, 'CUSTOMER', 'StudentA');
  const tokenB = signToken(customerBId, 'CUSTOMER', 'StudentB');

  beforeAll(() => {
    config.isRazorpayConfigured = true;
    config.razorpay.keyId = 'rzp_test_unit_suite';
    config.razorpay.keySecret = 'unit_test_razorpay_secret_key_123456';
    config.razorpay.webhookSecret = 'unit_test_webhook_secret_123456';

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
    vi.spyOn(MenuItem, 'find').mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue([]),
      }),
    } as any);
  });

  describe('Razorpay Payment Verification, Ownership & Webhooks', () => {
    it('rejects unauthenticated and non-owner verification attempts', async () => {
      const orderId = new mongoose.Types.ObjectId().toString();
      vi.spyOn(Order, 'findById').mockResolvedValue({
        _id: orderId,
        orderNumber: 'QB-20261227-0001',
        customer: { userId: new mongoose.Types.ObjectId(customerAId) },
        status: 'PLACED',
        paymentStatus: 'PENDING',
      } as any);

      const unauth = await apiCall('/api/v1/payments/verify', {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          gatewayOrderId: 'order_123',
          gatewayPaymentId: 'pay_123',
          signature: 'sig',
        }),
      });
      expect(unauth.status).toBe(401);

      const wrongUser = await apiCall('/api/v1/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenB}` },
        body: JSON.stringify({
          orderId,
          gatewayOrderId: 'order_123',
          gatewayPaymentId: 'pay_123',
          signature: 'sig',
        }),
      });
      expect(wrongUser.status).toBe(403);
    });

    it('rejects invalid HMAC signatures and mismatched gatewayOrderId', async () => {
      const orderId = new mongoose.Types.ObjectId().toString();
      const paymentDoc: any = {
        _id: new mongoose.Types.ObjectId(),
        orderId,
        orderNumber: 'QB-20261227-0002',
        gateway: 'RAZORPAY',
        gatewayOrderId: 'order_real_123',
        status: 'PENDING',
        isSimulated: false,
        save: vi.fn().mockResolvedValue(true),
      };
      const orderDoc: any = {
        _id: orderId,
        orderNumber: 'QB-20261227-0002',
        customer: { userId: new mongoose.Types.ObjectId(customerAId) },
        status: 'PLACED',
        paymentStatus: 'PENDING',
        save: vi.fn().mockResolvedValue(true),
      };

      vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc);
      vi.spyOn(Payment, 'findOne').mockResolvedValue(paymentDoc);

      const mismatch = await apiCall('/api/v1/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({
          orderId,
          gatewayOrderId: 'order_wrong_999',
          gatewayPaymentId: 'pay_123',
          signature: 'deadbeef',
        }),
      });
      expect(mismatch.status).toBe(400);

      const badSig = await apiCall('/api/v1/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({
          orderId,
          gatewayOrderId: 'order_real_123',
          gatewayPaymentId: 'pay_123',
          signature: '0000deadbeef',
        }),
      });
      expect(badSig.status).toBe(400);
      expect(paymentDoc.status).toBe('FAILED');
      expect(orderDoc.paymentStatus).toBe('FAILED');
    });

    it('verifies valid Razorpay HMAC-SHA256, consumes reserved inventory once, and handles duplicate callbacks idempotently', async () => {
      const orderId = new mongoose.Types.ObjectId();
      const menuItemId = new mongoose.Types.ObjectId();
      const ingId = new mongoose.Types.ObjectId();
      const gwOrderId = 'order_upi_valid_1';
      const gwPaymentId = 'pay_upi_valid_1';

      const paymentDoc: any = {
        _id: new mongoose.Types.ObjectId(),
        orderId,
        orderNumber: 'QB-20261227-0003',
        gateway: 'RAZORPAY',
        gatewayOrderId: gwOrderId,
        amount: 105,
        status: 'PENDING',
        isSimulated: false,
        save: vi.fn().mockResolvedValue(true),
      };
      const orderDoc: any = {
        _id: orderId,
        orderNumber: 'QB-20261227-0003',
        customer: { userId: new mongoose.Types.ObjectId(customerAId) },
        items: [{ menuItemId, name: 'Veg Burger', quantity: 2 }],
        status: 'PLACED',
        paymentStatus: 'PENDING',
        inventoryReserved: true,
        inventoryConsumed: false,
        inventoryReleased: false,
        statusHistory: [],
        save: vi.fn().mockResolvedValue(true),
      };

      vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc);
      vi.spyOn(Payment, 'findOne').mockResolvedValue(paymentDoc);
      vi.spyOn(Recipe, 'find').mockResolvedValue([
        {
          menuItemId,
          ingredients: [{ ingredientId: ingId, name: 'Bun', requiredQty: 1, unit: 'PIECES' }],
        },
      ] as any);
      const invUpdateSpy = vi.spyOn(Inventory, 'findOneAndUpdate').mockResolvedValue({
        _id: ingId,
        name: 'Bun',
        availableQty: 8,
        reservedQty: 0,
        unit: 'PIECES',
      } as any);
      vi.spyOn(InventoryMovement, 'create').mockResolvedValue({} as any);

      const validSig = crypto
        .createHmac('sha256', config.razorpay.keySecret)
        .update(`${gwOrderId}|${gwPaymentId}`)
        .digest('hex');

      const verifyOk = await apiCall('/api/v1/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({
          orderId: orderId.toString(),
          gatewayOrderId: gwOrderId,
          gatewayPaymentId: gwPaymentId,
          signature: validSig,
        }),
      });
      expect(verifyOk.status).toBe(200);
      expect(orderDoc.paymentStatus).toBe('PAID');
      expect(orderDoc.status).toBe('CONFIRMED');
      expect(orderDoc.inventoryConsumed).toBe(true);
      expect(invUpdateSpy).toHaveBeenCalledTimes(1);

      // Duplicate verify callback returns 200 idempotent without consuming inventory again
      const dupVerify = await apiCall('/api/v1/payments/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({
          orderId: orderId.toString(),
          gatewayOrderId: gwOrderId,
          gatewayPaymentId: gwPaymentId,
          signature: validSig,
        }),
      });
      expect(dupVerify.status).toBe(200);
      expect(dupVerify.data.idempotent).toBe(true);
      expect(invUpdateSpy).toHaveBeenCalledTimes(1);
    });

    it('keeps payment PENDING on modal dismissal, sets FAILED on gateway failure, and blocks failing PAID orders', async () => {
      const orderId = new mongoose.Types.ObjectId().toString();
      const paymentDoc: any = {
        _id: new mongoose.Types.ObjectId(),
        orderId,
        status: 'PENDING',
        save: vi.fn().mockResolvedValue(true),
      };
      const orderDoc: any = {
        _id: orderId,
        orderNumber: 'QB-20261227-0004',
        customer: { userId: new mongoose.Types.ObjectId(customerAId) },
        paymentStatus: 'PENDING',
        save: vi.fn().mockResolvedValue(true),
      };

      vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc);
      vi.spyOn(Payment, 'findOne').mockResolvedValue(paymentDoc);

      const dismissRes = await apiCall('/api/v1/payments/mark-failed', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({ orderId, reason: 'Closed modal', dismissed: true }),
      });
      expect(dismissRes.status).toBe(200);
      expect(orderDoc.paymentStatus).toBe('PENDING');

      const failRes = await apiCall('/api/v1/payments/mark-failed', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({ orderId, reason: 'UPI declined', dismissed: false }),
      });
      expect(failRes.status).toBe(200);
      expect(orderDoc.paymentStatus).toBe('FAILED');

      orderDoc.paymentStatus = 'PAID';
      paymentDoc.status = 'SUCCESS';
      const paidFail = await apiCall('/api/v1/payments/mark-failed', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({ orderId, reason: 'Late callback' }),
      });
      expect(paidFail.status).toBe(409);
    });

    it('verifies raw-body webhook signatures, consumes reserved inventory, and deduplicates duplicate events', async () => {
      const orderId = new mongoose.Types.ObjectId();
      const menuItemId = new mongoose.Types.ObjectId();
      const ingId = new mongoose.Types.ObjectId();
      const gwOrderId = 'order_wh_777';

      const paymentDoc: any = {
        _id: new mongoose.Types.ObjectId(),
        orderId,
        orderNumber: 'QB-20261227-0005',
        gateway: 'RAZORPAY',
        gatewayOrderId: gwOrderId,
        amount: 200,
        status: 'PENDING',
        save: vi.fn().mockResolvedValue(true),
      };
      const orderDoc: any = {
        _id: orderId,
        orderNumber: 'QB-20261227-0005',
        customer: { userId: new mongoose.Types.ObjectId(customerAId) },
        items: [{ menuItemId, name: 'Burger', quantity: 2 }],
        status: 'PLACED',
        paymentStatus: 'PENDING',
        inventoryReserved: true,
        inventoryConsumed: false,
        inventoryReleased: false,
        statusHistory: [],
        save: vi.fn().mockResolvedValue(true),
      };

      const webhookBody = JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: {
            entity: {
              id: 'pay_wh_upi_777',
              order_id: gwOrderId,
              method: 'upi',
              status: 'captured',
            },
          },
        },
      });

      const badWh = await fetch(`${baseUrl}/api/v1/payments/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'bad_sig' },
        body: webhookBody,
      });
      expect(badWh.status).toBe(401);

      vi.spyOn(WebhookEvent, 'create')
        .mockResolvedValueOnce({} as any)
        .mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 11000 }));
      vi.spyOn(Payment, 'findOne').mockResolvedValue(paymentDoc);
      vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc);
      vi.spyOn(Recipe, 'find').mockResolvedValue([
        {
          menuItemId,
          ingredients: [{ ingredientId: ingId, name: 'Bun', requiredQty: 1, unit: 'PIECES' }],
        },
      ] as any);
      vi.spyOn(Inventory, 'findOneAndUpdate').mockResolvedValue({
        _id: ingId,
        name: 'Bun',
        availableQty: 8,
        reservedQty: 0,
        unit: 'PIECES',
      } as any);
      vi.spyOn(InventoryMovement, 'create').mockResolvedValue({} as any);

      const validWhSig = crypto
        .createHmac('sha256', config.razorpay.webhookSecret)
        .update(webhookBody)
        .digest('hex');

      const okWh = await fetch(`${baseUrl}/api/v1/payments/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': validWhSig,
          'x-razorpay-event-id': 'evt_upi_777',
        },
        body: webhookBody,
      });
      expect(okWh.status).toBe(200);
      expect(orderDoc.paymentStatus).toBe('PAID');
      expect(orderDoc.inventoryConsumed).toBe(true);

      const dupWh = await fetch(`${baseUrl}/api/v1/payments/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-razorpay-signature': validWhSig,
          'x-razorpay-event-id': 'evt_upi_777',
        },
        body: webhookBody,
      });
      const dupJson: any = await dupWh.json();
      expect(dupWh.status).toBe(200);
      expect(dupJson.idempotentDuplicate).toBe(true);
    });

    it('never marks an order PAID or FAILED when Razorpay sync-status is rate-limited (429)', async () => {
      const orderId = new mongoose.Types.ObjectId().toString();
      const paymentDoc: any = {
        _id: new mongoose.Types.ObjectId(),
        orderId,
        gateway: 'RAZORPAY',
        gatewayOrderId: 'order_429_test',
        status: 'PENDING',
        save: vi.fn().mockResolvedValue(true),
      };
      const orderDoc: any = {
        _id: orderId,
        orderNumber: 'QB-20261227-0429',
        customer: { userId: new mongoose.Types.ObjectId(customerAId) },
        status: 'PLACED',
        paymentStatus: 'PENDING',
        save: vi.fn().mockResolvedValue(true),
      };

      vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc);
      vi.spyOn(Payment, 'findOne').mockResolvedValue(paymentDoc);

      const syncRes = await apiCall('/api/v1/payments/sync-status', {
        method: 'POST',
        headers: { Authorization: `Bearer ${tokenA}` },
        body: JSON.stringify({ orderId }),
      });

      expect(syncRes.status).toBe(200);
      expect(syncRes.data.synced).toBe(false);
      expect(orderDoc.paymentStatus).toBe('PENDING');
      expect(paymentDoc.status).toBe('PENDING');
    });
  });

  describe('Inventory & Recipe Management + Reservation Rollbacks', () => {
    it('creates raw materials, rejects duplicates, performs atomic restock, and blocks negative stock', async () => {
      const ingId = new mongoose.Types.ObjectId();

      vi.spyOn(Inventory, 'findOne').mockResolvedValueOnce(null);
      vi.spyOn(Inventory, 'create').mockResolvedValue({
        _id: ingId,
        name: 'Burger Bun',
        category: 'BAKERY',
        availableQty: 20,
        reservedQty: 0,
        unit: 'PIECES',
        costPerUnit: 8,
        reorderThreshold: 5,
      } as any);
      vi.spyOn(InventoryMovement, 'create').mockResolvedValue({} as any);
      vi.spyOn(Recipe, 'find').mockReturnValue({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue([]),
        }),
      } as any);

      const createRes = await apiCall('/api/v1/inventory', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
          name: 'Burger Bun',
          category: 'BAKERY',
          availableQty: 20,
          unit: 'PIECES',
          costPerUnit: 8,
          reorderThreshold: 5,
        }),
      });
      expect(createRes.status).toBe(201);
      expect(createRes.data.item.name).toBe('Burger Bun');

      vi.spyOn(Inventory, 'findOne').mockResolvedValueOnce({ name: 'Burger Bun' } as any);
      const dupRes = await apiCall('/api/v1/inventory', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
          name: 'burger bun',
          category: 'BAKERY',
          availableQty: 5,
          unit: 'PIECES',
          costPerUnit: 8,
        }),
      });
      expect(dupRes.status).toBe(409);

      // Atomic restock via addQty
      vi.spyOn(Inventory, 'findById').mockResolvedValue({
        _id: ingId,
        name: 'Burger Bun',
        availableQty: 20,
        unit: 'PIECES',
        reorderThreshold: 5,
      } as any);
      vi.spyOn(Inventory, 'findOneAndUpdate')
        .mockResolvedValueOnce({
          _id: ingId,
          name: 'Burger Bun',
          availableQty: 35,
          unit: 'PIECES',
          reorderThreshold: 5,
        } as any)
        .mockResolvedValueOnce(null);

      const restockRes = await apiCall(`/api/v1/inventory/${ingId.toString()}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ addQty: 15, reason: 'Morning delivery' }),
      });
      expect(restockRes.status).toBe(200);
      expect(restockRes.data.item.availableQty).toBe(35);

      const negRes = await apiCall(`/api/v1/inventory/${ingId.toString()}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({ addQty: -50 }),
      });
      expect(negRes.status).toBe(400);
    });

    it('rejects duplicate recipe ingredients, saves valid recipes, and guards recipe deletion', async () => {
      const menuId = new mongoose.Types.ObjectId();
      const ingId = new mongoose.Types.ObjectId();
      const recipeId = new mongoose.Types.ObjectId();

      const dupIngRes = await apiCall('/api/v1/inventory/recipes', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
          menuItemId: menuId.toString(),
          ingredients: [
            { ingredientId: ingId.toString(), requiredQty: 1 },
            { ingredientId: ingId.toString(), requiredQty: 2 },
          ],
        }),
      });
      expect(dupIngRes.status).toBe(400);

      vi.spyOn(MenuItem, 'findById').mockResolvedValue({ _id: menuId, name: 'Veg Burger' } as any);
      vi.spyOn(Inventory, 'find').mockResolvedValue([
        { _id: ingId, name: 'Burger Bun', unit: 'PIECES', costPerUnit: 8 },
      ] as any);
      vi.spyOn(Recipe, 'findOneAndUpdate').mockResolvedValue({ _id: recipeId } as any);
      vi.spyOn(Recipe, 'findById').mockReturnValue({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockResolvedValue({
            _id: recipeId,
            menuItemId: { _id: menuId, name: 'Veg Burger' },
            ingredients: [{ ingredientId: ingId, name: 'Burger Bun', requiredQty: 1, unit: 'PIECES' }],
          }),
        }),
      } as any);

      const saveRes = await apiCall('/api/v1/inventory/recipes', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}` },
        body: JSON.stringify({
          menuItemId: menuId.toString(),
          ingredients: [{ ingredientId: ingId.toString(), requiredQty: 1 }],
        }),
      });
      expect(saveRes.status).toBe(200);
      expect(saveRes.data.computedIngredientCost).toBe(8);

      // Delete blocked when active unconsumed order holds reservation
      vi.spyOn(Recipe, 'findById').mockReturnValue({
        populate: vi.fn().mockResolvedValue({
          _id: recipeId,
          menuItemId: { _id: menuId, name: 'Veg Burger' },
        }),
      } as any);
      vi.spyOn(Order, 'findOne').mockReturnValue({
        select: vi.fn().mockResolvedValue({ orderNumber: 'QB-20261227-0009' }),
      } as any);

      const delBlocked = await apiCall(`/api/v1/inventory/recipes/${recipeId.toString()}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      expect(delBlocked.status).toBe(409);

      // Delete succeeds when no active reservation exists
      vi.spyOn(Order, 'findOne').mockReturnValue({
        select: vi.fn().mockResolvedValue(null),
      } as any);
      vi.spyOn(Recipe, 'deleteOne').mockResolvedValue({ deletedCount: 1 } as any);

      const delOk = await apiCall(`/api/v1/inventory/recipes/${recipeId.toString()}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${ownerToken}` },
      });
      expect(delOk.status).toBe(200);
    });

    it('rolls back partial ingredient reservations on insufficient stock and releases on cancellation', async () => {
      const menuId = new mongoose.Types.ObjectId();
      const bunId = new mongoose.Types.ObjectId();
      const pattyId = new mongoose.Types.ObjectId();
      const orderId = new mongoose.Types.ObjectId();

      vi.spyOn(Recipe, 'find').mockResolvedValue([
        {
          menuItemId: menuId,
          ingredients: [
            { ingredientId: bunId, name: 'Bun', requiredQty: 1, unit: 'PIECES' },
            { ingredientId: pattyId, name: 'Patty', requiredQty: 1, unit: 'PIECES' },
          ],
        },
      ] as any);

      vi.spyOn(Inventory, 'findOneAndUpdate')
        .mockResolvedValueOnce({
          _id: bunId,
          name: 'Bun',
          availableQty: 8,
          reservedQty: 2,
          reorderThreshold: 2,
          unit: 'PIECES',
        } as any)
        .mockResolvedValueOnce(null); // Patty out of stock
      vi.spyOn(Inventory, 'findById').mockResolvedValue({ availableQty: 0, unit: 'PIECES' } as any);
      const rollbackSpy = vi.spyOn(Inventory, 'findByIdAndUpdate').mockResolvedValue({} as any);
      vi.spyOn(InventoryMovement, 'create').mockResolvedValue({} as any);

      await expect(
        reserveInventoryForOrder(
          [{ menuItemId: menuId, name: 'Veg Burger', quantity: 2 }],
          { orderId, orderNumber: 'QB-ROLLBACK-1' }
        )
      ).rejects.toThrow(/Insufficient ingredient stock/i);

      expect(rollbackSpy).toHaveBeenCalledWith(bunId, {
        $inc: { availableQty: 2, reservedQty: -2 },
      });

      // Release on cancellation
      vi.spyOn(Inventory, 'findOneAndUpdate').mockResolvedValue({
        _id: bunId,
        name: 'Bun',
        availableQty: 10,
        reservedQty: 0,
        unit: 'PIECES',
      } as any);
      await releaseReservedInventoryForOrder(
        [{ menuItemId: menuId, name: 'Veg Burger', quantity: 2 }],
        { orderId, orderNumber: 'QB-CANCEL-1' }
      );
      expect(Inventory.findOneAndUpdate).toHaveBeenCalled();
    });
  });
});
