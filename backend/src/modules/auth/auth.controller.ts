import { Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../../models/User.js';
import { RefreshToken } from '../../models/RefreshToken.js';
import { MenuItem } from '../../models/MenuItem.js';
import { config } from '../../config/index.js';
import { recordAudit } from '../../services/audit.js';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().email('Valid email required'),
  password: strongPasswordSchema,
  studentId: z.string().max(40).optional(),
  department: z.string().max(80).optional(),
  phone: z.string().max(20).optional(),
  dietaryPreferences: z.array(z.string()).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const hashToken = (rawToken: string) =>
  crypto.createHash('sha256').update(rawToken).digest('hex');

const issueTokenPair = async (user: any, req: Request) => {
  const accessToken = jwt.sign(
    {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
    },
    config.jwtAccessSecret,
    { expiresIn: config.jwtAccessExpiry as jwt.SignOptions['expiresIn'] }
  );

  const rawRefresh = crypto.randomBytes(48).toString('hex');
  const refreshJwt = jwt.sign(
    { userId: user._id.toString(), jti: rawRefresh },
    config.jwtRefreshSecret,
    { expiresIn: config.jwtRefreshExpiry as jwt.SignOptions['expiresIn'] }
  );

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashToken(refreshJwt),
    expiresAt,
    createdByIp: req.ip,
    userAgent: req.headers['user-agent'],
  });

  return { token: accessToken, refreshToken: refreshJwt };
};

export const register = async (req: Request, res: Response) => {
  const data = registerSchema.parse(req.body);

  const existing = await User.findOne({ email: data.email.toLowerCase() });
  if (existing) {
    return res.status(400).json({ success: false, error: 'Email already registered' });
  }

  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(data.password, salt);

  // Public registration NEVER assigns OWNER privileges
  const user = await User.create({
    name: data.name.trim(),
    email: data.email.toLowerCase().trim(),
    passwordHash,
    role: 'CUSTOMER',
    studentId: data.studentId?.trim(),
    department: data.department?.trim(),
    phone: data.phone?.trim(),
    dietaryPreferences: data.dietaryPreferences || [],
    lastLoginAt: new Date(),
  });

  const { token, refreshToken } = await issueTokenPair(user, req);

  await recordAudit({
    actorId: user._id.toString(),
    actorRole: 'CUSTOMER',
    action: 'AUTH_REGISTER',
    entity: 'User',
    entityId: user._id.toString(),
    details: { email: user.email, role: 'CUSTOMER' },
    req,
  });

  res.status(201).json({
    success: true,
    message: 'Registration successful',
    token,
    refreshToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      studentId: user.studentId,
      department: user.department,
      phone: user.phone,
      dietaryPreferences: user.dietaryPreferences,
      favoriteMenuItems: user.favoriteMenuItems || [],
    },
  });
};

export const login = async (req: Request, res: Response) => {
  const data = loginSchema.parse(req.body);
  const emailLower = data.email.toLowerCase().trim();

  const user = await User.findOne({ email: emailLower });
  if (!user) {
    await recordAudit({
      actorRole: 'SYSTEM',
      action: 'AUTH_LOGIN_FAILED',
      entity: 'User',
      details: { email: emailLower, reason: 'User not found' },
      req,
    });
    return res.status(401).json({ success: false, error: 'Invalid email or password' });
  }

  if (user.accountStatus === 'SUSPENDED') {
    await recordAudit({
      actorId: user._id.toString(),
      actorRole: user.role,
      action: 'AUTH_LOGIN_BLOCKED_SUSPENDED',
      entity: 'User',
      entityId: user._id.toString(),
      details: { email: user.email },
      req,
    });
    return res.status(403).json({ success: false, error: 'Account suspended. Contact administration.' });
  }

  const isMatch = await bcrypt.compare(data.password, user.passwordHash);
  if (!isMatch) {
    await recordAudit({
      actorId: user._id.toString(),
      actorRole: user.role,
      action: 'AUTH_LOGIN_FAILED',
      entity: 'User',
      entityId: user._id.toString(),
      details: { email: user.email, reason: 'Invalid password' },
      req,
    });
    return res.status(401).json({ success: false, error: 'Invalid email or password' });
  }

  user.lastLoginAt = new Date();
  await user.save();

  const { token, refreshToken } = await issueTokenPair(user, req);

  await recordAudit({
    actorId: user._id.toString(),
    actorRole: user.role,
    action: 'AUTH_LOGIN_SUCCESS',
    entity: 'User',
    entityId: user._id.toString(),
    details: { email: user.email, role: user.role },
    req,
  });

  res.json({
    success: true,
    message: 'Login successful',
    token,
    refreshToken,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      studentId: user.studentId,
      department: user.department,
      phone: user.phone,
      dietaryPreferences: user.dietaryPreferences,
      favoriteMenuItems: user.favoriteMenuItems || [],
    },
  });
};

export const refreshAccessToken = async (req: Request, res: Response) => {
  const { refreshToken } = req.body;
  if (!refreshToken || typeof refreshToken !== 'string') {
    return res.status(400).json({ success: false, error: 'refreshToken is required' });
  }

  try {
    const decoded = jwt.verify(refreshToken, config.jwtRefreshSecret) as { userId: string };
    const stored = await RefreshToken.findOne({
      tokenHash: hashToken(refreshToken),
      userId: decoded.userId,
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      return res.status(401).json({ success: false, error: 'Refresh token is invalid or revoked' });
    }

    const user = await User.findById(decoded.userId);
    if (!user || user.accountStatus === 'SUSPENDED') {
      return res.status(401).json({ success: false, error: 'User unavailable or suspended' });
    }

    // Rotate refresh token cleanly
    stored.revokedAt = new Date();
    await stored.save();

    const pair = await issueTokenPair(user, req);
    res.json({
      success: true,
      token: pair.token,
      refreshToken: pair.refreshToken,
    });
  } catch {
    return res.status(401).json({ success: false, error: 'Invalid or expired refresh token' });
  }
};

export const getMe = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  const user = await User.findById(req.user.userId).select('-passwordHash');
  if (!user) {
    return res.status(404).json({ success: false, error: 'User not found' });
  }

  res.json({
    success: true,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      studentId: user.studentId,
      department: user.department,
      phone: user.phone,
      dietaryPreferences: user.dietaryPreferences,
      favoriteMenuItems: user.favoriteMenuItems || [],
    },
  });
};

export const logout = async (req: Request, res: Response) => {
  const { refreshToken } = req.body || {};

  if (refreshToken && typeof refreshToken === 'string') {
    await RefreshToken.updateOne(
      { tokenHash: hashToken(refreshToken) },
      { revokedAt: new Date() }
    );
  } else if (req.user?.userId) {
    await RefreshToken.updateMany(
      { userId: req.user.userId, revokedAt: { $exists: false } },
      { revokedAt: new Date() }
    );
  }

  if (req.user) {
    await recordAudit({
      actorId: req.user.userId,
      actorRole: req.user.role,
      action: 'AUTH_LOGOUT',
      entity: 'User',
      entityId: req.user.userId,
      req,
    });
  }

  res.json({ success: true, message: 'Logged out and refresh tokens revoked' });
};

export const toggleFavoriteMenuItem = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const { menuItemId } = req.params;
  const item = await MenuItem.findById(menuItemId).select('_id');
  if (!item) {
    return res.status(404).json({ success: false, error: 'Menu item not found' });
  }

  const user = await User.findById(req.user.userId);
  if (!user) {
    return res.status(404).json({ success: false, error: 'User not found' });
  }

  const existingIdx = user.favoriteMenuItems.findIndex((id) => id.toString() === menuItemId);
  let isFavorite = false;
  if (existingIdx >= 0) {
    user.favoriteMenuItems.splice(existingIdx, 1);
  } else {
    user.favoriteMenuItems.push(item._id as any);
    isFavorite = true;
  }

  await user.save();

  res.json({
    success: true,
    isFavorite,
    favoriteMenuItems: user.favoriteMenuItems,
  });
};

export const getFavorites = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const user = await User.findById(req.user.userId).populate('favoriteMenuItems');
  res.json({
    success: true,
    favorites: user?.favoriteMenuItems || [],
  });
};
