import React, { createContext, useContext, useState, useEffect } from 'react';
import { CartItem, MenuItem } from '../types/index.js';

interface CartContextType {
  items: CartItem[];
  addItem: (item: MenuItem, quantity?: number, customization?: string) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  updateCustomization: (itemId: string, customization: string) => void;
  clearCart: () => void;
  subtotal: number;
  tax: number;
  total: number;
  itemCount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(() => {
    const saved = localStorage.getItem('quickbite_cart');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('quickbite_cart', JSON.stringify(items));
  }, [items]);

  const addItem = (item: MenuItem, quantity = 1, customization = '') => {
    if (item.isSoldOut || !item.isAvailable) return;

    setItems((prev) => {
      const existingIndex = prev.findIndex((i) => i.menuItem._id === item._id);
      if (existingIndex > -1) {
        const updated = [...prev];
        updated[existingIndex].quantity += quantity;
        if (customization) {
          updated[existingIndex].customization = customization;
        }
        return updated;
      }
      return [...prev, { menuItem: item, quantity, customization }];
    });
  };

  const removeItem = (itemId: string) => {
    setItems((prev) => prev.filter((i) => i.menuItem._id !== itemId));
  };

  const updateQuantity = (itemId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(itemId);
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.menuItem._id === itemId ? { ...i, quantity } : i))
    );
  };

  const updateCustomization = (itemId: string, customization: string) => {
    setItems((prev) =>
      prev.map((i) => (i.menuItem._id === itemId ? { ...i, customization } : i))
    );
  };

  const clearCart = () => {
    setItems([]);
  };

  const subtotal = Math.round(
    items.reduce((sum, i) => {
      const price = i.menuItem.discountPercent > 0
        ? i.menuItem.price * (1 - i.menuItem.discountPercent / 100)
        : i.menuItem.price;
      return sum + price * i.quantity;
    }, 0) * 100
  ) / 100;

  const tax = Math.round(subtotal * 0.05 * 100) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        removeItem,
        updateQuantity,
        updateCustomization,
        clearCart,
        subtotal,
        tax,
        total,
        itemCount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
};
