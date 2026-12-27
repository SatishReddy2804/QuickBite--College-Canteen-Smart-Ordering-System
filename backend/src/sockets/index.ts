import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { config, isOriginAllowed } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { AuthUser } from '../middleware/auth.js';
import { Order } from '../models/Order.js';

let io: SocketIOServer | null = null;

export const initSocket = (httpServer: HttpServer) => {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin, config.socketCorsOrigins)) {
          callback(null, true);
        } else {
          logger.warn({ origin }, 'Socket.IO CORS origin rejected');
          callback(new Error('CORS origin not allowed'), false);
        }
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Strict JWT verification when credentials are provided
  io.use((socket: Socket, next) => {
    const rawToken =
      (socket.handshake.auth?.token as string | undefined) ||
      (socket.handshake.headers?.authorization?.startsWith('Bearer ')
        ? socket.handshake.headers.authorization.split(' ')[1]
        : undefined);

    if (rawToken && typeof rawToken === 'string' && rawToken.trim() !== '') {
      try {
        const decoded = jwt.verify(rawToken, config.jwtAccessSecret) as AuthUser;
        if (!decoded?.userId || !decoded?.role) {
          return next(new Error('Authentication error: malformed token payload'));
        }
        (socket as any).user = decoded;
        return next();
      } catch (err) {
        logger.warn({ socketId: socket.id }, 'Rejected Socket.IO connection with invalid/expired JWT');
        return next(new Error('Authentication error: invalid or expired token'));
      }
    }

    // Unauthenticated guests may only receive public menu & canteen status broadcasts
    return next();
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket as any).user as AuthUser | undefined;
    logger.info({ socketId: socket.id, userId: user?.userId, role: user?.role || 'GUEST' }, 'Socket connected');

    if (user?.role === 'OWNER') {
      socket.join('room:owner');
      socket.join('room:kitchen');
    }

    if (user?.userId) {
      socket.join(`room:customer_${user.userId}`);
    }

    // Verify order ownership or OWNER role before permitting order room subscription
    socket.on('join:order', async (orderId: string) => {
      try {
        if (!user) {
          socket.emit('error:unauthorized', { message: 'Authentication required to track orders' });
          return;
        }
        if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
          socket.emit('error:bad_request', { message: 'Invalid orderId' });
          return;
        }

        const order = await Order.findById(orderId).select('customer.userId').lean();
        if (!order) {
          socket.emit('error:not_found', { message: 'Order not found' });
          return;
        }

        const isOwner = user.role === 'OWNER';
        const isOrderCustomer = order.customer?.userId?.toString() === user.userId;

        if (!isOwner && !isOrderCustomer) {
          logger.warn({ socketId: socket.id, userId: user.userId, orderId }, 'Unauthorized join:order blocked');
          socket.emit('error:unauthorized', { message: 'Access denied to this order room' });
          return;
        }

        socket.join(`room:order_${orderId}`);
      } catch (err) {
        logger.error({ err, orderId }, 'Error verifying join:order authorization');
      }
    });

    socket.on('leave:order', (orderId: string) => {
      if (orderId && typeof orderId === 'string') {
        socket.leave(`room:order_${orderId}`);
      }
    });

    socket.on('disconnect', () => {
      logger.debug({ socketId: socket.id }, 'Socket disconnected');
    });
  });

  return io;
};

export const getIO = (): SocketIOServer => {
  if (!io) {
    throw new Error('Socket.IO not initialized');
  }
  return io;
};

// Typed broadcast helpers (public broadcasts never expose private customer/payment data)
export const socketEvents = {
  // Public Menu Updates
  menuItemCreated: (item: any) => {
    io?.emit('menu:item:created', item);
  },
  menuItemUpdated: (item: any) => {
    io?.emit('menu:item:updated', item);
  },
  menuItemAvailabilityChanged: (payload: { id: string; isAvailable: boolean; isSoldOut: boolean }) => {
    io?.emit('menu:item:availability_changed', payload);
  },
  menuItemDeleted: (id: string) => {
    io?.emit('menu:item:deleted', { id });
  },

  // Private Role/Owner/Order-scoped Order Events
  orderCreated: (order: any) => {
    io?.to('room:owner').emit('order:created', order);
    io?.to('room:kitchen').emit('order:created', order);
    if (order.customer?.userId) {
      io?.to(`room:customer_${order.customer.userId.toString()}`).emit('order:created', order);
    }
  },
  orderStatusUpdated: (order: any) => {
    io?.to(`room:order_${order._id}`).emit('order:status_updated', order);
    io?.to('room:owner').emit('order:status_updated', order);
    io?.to('room:kitchen').emit('order:status_updated', order);
    if (order.customer?.userId) {
      io?.to(`room:customer_${order.customer.userId.toString()}`).emit('order:status_updated', order);
    }
  },
  paymentUpdated: (payload: { orderId: string; customerId: string; status: string; paymentStatus: string }) => {
    io?.to('room:owner').emit('payment:updated', payload);
    io?.to(`room:order_${payload.orderId}`).emit('payment:updated', payload);
    io?.to(`room:customer_${payload.customerId}`).emit('payment:updated', payload);
  },

  // Public Pickup Capacity Counts
  pickupSlotUpdated: (slot: any) => {
    io?.emit('pickup:slot_updated', {
      _id: slot._id,
      date: slot.date,
      windowLabel: slot.windowLabel,
      maxCapacity: slot.maxCapacity,
      reservedCount: slot.reservedCount,
      status: slot.status,
    });
  },

  // Owner-only Inventory Alerts
  inventoryLowStock: (ingredient: any) => {
    io?.to('room:owner').emit('inventory:low_stock', ingredient);
  },

  // Public Canteen Operating Status
  canteenStatusChanged: (status: { isOpen: boolean; effectivelyOpen?: boolean; closureMessage?: string }) => {
    io?.emit('canteen:status_changed', status);
  },

  // Public Item Review Sync (no private emails/JWTs/order details exposed)
  reviewCreated: (payload: {
    reviewId: string;
    menuItemId: string;
    rating: number;
    comment?: string;
    customerDisplayName: string;
    verifiedPurchase: boolean;
    createdAt: Date | string;
    updatedAverageRating: number | null;
    updatedReviewCount: number;
  }) => {
    io?.emit('review:created', payload);
  },
};
