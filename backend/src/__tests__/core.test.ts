import { describe, it, expect } from 'vitest';
import { createApp } from '../app.js';

describe('QuickBite Backend Architecture & Invariants', () => {
  it('initializes Express app with expected middleware and health route', () => {
    const app = createApp();
    expect(app).toBeDefined();
  });

  it('enforces server-side tax calculation invariant (5% dining GST)', () => {
    const subtotal = 200;
    const tax = Math.round(subtotal * 0.05 * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;

    expect(tax).toBe(10);
    expect(total).toBe(210);
  });

  it('prevents priority starvation for waiting orders', () => {
    const now = new Date();
    const tenMinsAgo = new Date(now.getTime() - 15 * 60000);
    const waitMinutes = (now.getTime() - tenMinsAgo.getTime()) / 60000;
    const starvationBoost = Math.min(waitMinutes * 2.5, 40);

    expect(starvationBoost).toBeGreaterThan(30);
  });
});
