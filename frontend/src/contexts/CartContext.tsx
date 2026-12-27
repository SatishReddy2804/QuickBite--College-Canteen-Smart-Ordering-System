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
  specialInstructions: string;
  setSpecialInstructions: (notes: string) => void;
  // Isolated Direct Order Now state (never mutates saved cart)
  directItem: CartItem | null;
  startDirectCheckout: (item: MenuItem, quantity?: number, customization?: string) => void;
  updateDirectQuantity: (quantity: number) => void;
  clearDirectCheckout: () => void;
  directSubtotal: number;
  directTax: number;
  directTotal: number;
  directSpecialInstructions: string;
  setDirectSpecialInstructions: (notes: string) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const computeTotals = (cartList: CartItem[]) => {
  const sub =
    Math.round(
      cartList.reduce((sum, i) => {
        const price =
          i.menuItem.discountPercent > 0
            ? i.menuItem.price * (1 - i.menuItem.discountPercent / 100)
            : i.menuItem.price;
        return sum + price * i.quantity;
      }, 0) * 100
    ) / 100;
  const tx = Math.round(sub * 0.05 * 100) / 100;
  const tot = Math.round((sub + tx) * 100) / 100;
  return { subtotal: sub, tax: tx, total: tot };
};

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>(() => {
    const saved = localStorage.getItem('quickbite_cart');
    return saved ? JSON.parse(saved) : [];
  });

  const [specialInstructions, setSpecialInstructionsState] = useState<string>(() => {
    return localStorage.getItem('quickbite_cart_notes') || '';
  });

  const [directItem, setDirectItem] = useState<CartItem | null>(() => {
    const saved = sessionStorage.getItem('quickbite_direct_checkout');
    return saved ? JSON.parse(saved) : null;
  });

  const [directSpecialInstructions, setDirectSpecialInstructionsState] = useState<string>(() => {
    return sessionStorage.getItem('quickbite_direct_notes') || '';
  });

  useEffect(() => {
    localStorage.setItem('quickbite_cart', JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    localStorage.setItem('quickbite_cart_notes', specialInstructions);
  }, [specialInstructions]);

  useEffect(() => {
    if (directItem) {
      sessionStorage.setItem('quickbite_direct_checkout', JSON.stringify(directItem));
    } else {
      sessionStorage.removeItem('quickbite_direct_checkout');
    }
  }, [directItem]);

  useEffect(() => {
    if (directSpecialInstructions) {
      sessionStorage.setItem('quickbite_direct_notes', directSpecialInstructions);
    } else {
      sessionStorage.removeItem('quickbite_direct_notes');
    }
  }, [directSpecialInstructions]);

  const setSpecialInstructions = (notes: string) => {
    setSpecialInstructionsState(notes.slice(0, 500));
  };

  const setDirectSpecialInstructions = (notes: string) => {
    setDirectSpecialInstructionsState(notes.slice(0, 500));
  };

  const addItem = (item: MenuItem, quantity = 1, customization = '') => {
    if (item.isSoldOut || !item.isAvailable) return;

    setItems((prev) => {
      const existingIndex = prev.findIndex((i) => i.menuItem._id === item._id);
      if (existingIndex > -1) {
        const updated = [...prev];
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: updated[existingIndex].quantity + quantity,
          customization: customization || updated[existingIndex].customization,
        };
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
    setSpecialInstructionsState('');
  };

  const startDirectCheckout = (item: MenuItem, quantity = 1, customization = '') => {
    if (item.isSoldOut || !item.isAvailable) return;
    setDirectItem({ menuItem: item, quantity: Math.max(1, quantity), customization });
  };

  const updateDirectQuantity = (quantity: number) => {
    if (quantity <= 0) return;
    setDirectItem((prev) => (prev ? { ...prev, quantity } : null));
  };

  const clearDirectCheckout = () => {
    setDirectItem(null);
    setDirectSpecialInstructionsState('');
  };

  const { subtotal, tax, total } = computeTotals(items);
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const directTotals = computeTotals(directItem ? [directItem] : []);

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
        specialInstructions,
        setSpecialInstructions,
        directItem,
        startDirectCheckout,
        updateDirectQuantity,
        clearDirectCheckout,
        directSubtotal: directTotals.subtotal,
        directTax: directTotals.tax,
        directTotal: directTotals.total,
        directSpecialInstructions,
        setDirectSpecialInstructions,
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
