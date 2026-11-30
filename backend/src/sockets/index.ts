import { Server as SocketIOServer, Socket } from 'socket.io';
import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { AuthUser } from '../middleware/auth.js';

let io: SocketIOServer | null = null;

export const initSocket = (httpServer: HttpServer) => {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    },
    transports: ['websocket', 'polling'],
  });

  io.use((socket: Socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (token && typeof token === 'string') {
      try {
        const decoded = jwt.verify(token, config.jwtAccessSecret) as AuthUser;
        (socket as any).user = decoded;
      } catch (err) {
        // Allow unauthenticated guest connections for public menu tracking,
        // but restrict room memberships
      }
    }
    next();
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket as any).user as AuthUser | undefined;
    logger.info({ socketId: socket.id, userId: user?.userId, role: user?.role }, 'Socket connected');

    if (user?.role === 'OWNER') {
      socket.join('room:owner');
      socket.join('room:kitchen');
      logger.info({ socketId: socket.id }, 'Joined owner and kitchen rooms');
    }

    if (user?.userId) {
      socket.join(`room:customer_${user.userId}`);
    }

    // Join order-specific tracking room
    socket.on('join:order', (orderId: string) => {
      if (orderId) {
        socket.join(`room:order_${orderId}`);
        logger.info({ socketId: socket.id, orderId }, 'Joined order room');
      }
    });

    socket.on('leave:order', (orderId: string) => {
      if (orderId) {
        socket.leave(`room:order_${orderId}`);
      }
    });

    socket.on('disconnect', () => {
      logger.info({ socketId: socket.id }, 'Socket disconnected');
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

// Typed broadcast helpers
export const socketEvents = {
  // Menu Updates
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

  // Orders
  orderCreated: (order: any) => {
    io?.to('room:owner').emit('order:created', order);
    io?.to('room:kitchen').emit('order:created', order);
    if (order.customer?.userId) {
      io?.to(`room:customer_${order.customer.userId}`).emit('order:created', order);
    }
  },
  orderStatusUpdated: (order: any) => {
    io?.to(`room:order_${order._id}`).emit('order:status_updated', order);
    io?.to('room:owner').emit('order:status_updated', order);
    io?.to('room:kitchen').emit('order:status_updated', order);
    if (order.customer?.userId) {
      io?.to(`room:customer_${order.customer.userId}`).emit('order:status_updated', order);
    }
  },

  // Pickup Capacity
  pickupSlotUpdated: (slot: any) => {
    io?.emit('pickup:slot_updated', slot);
  },

  // Inventory Alerts
  inventoryLowStock: (ingredient: any) => {
    io?.to('room:owner').emit('inventory:low_stock', ingredient);
  },

  // Canteen Operating Status
  canteenStatusChanged: (status: { isOpen: boolean; message?: string }) => {
    io?.emit('canteen:status_changed', status);
  },
};
