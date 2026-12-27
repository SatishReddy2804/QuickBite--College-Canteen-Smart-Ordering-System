const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

let scriptLoadPromise: Promise<boolean> | null = null;
let activeCheckoutInstance: any = null;

/**
 * Dynamically loads the official Razorpay Checkout SDK script once.
 */
export const loadRazorpayCheckout = (): Promise<boolean> => {
  if (typeof window !== 'undefined' && (window as any).Razorpay) {
    return Promise.resolve(true);
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve(Boolean((window as any).Razorpay));
    script.onerror = () => {
      scriptLoadPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptLoadPromise;
};

/**
 * Returns true if a Razorpay Checkout modal is currently open.
 */
export const isRazorpayCheckoutOpen = (): boolean => Boolean(activeCheckoutInstance);

/**
 * Opens a single Razorpay Checkout instance at a time, preventing duplicate
 * concurrent modals and excessive internal QR status polling.
 */
export const openRazorpayCheckout = (options: Record<string, any>) => {
  if (activeCheckoutInstance) {
    throw new Error('A Razorpay Checkout window is already open. Please complete or close it first.');
  }

  const RazorpayCtor = (window as any).Razorpay;
  if (!RazorpayCtor) {
    throw new Error('Razorpay Checkout SDK is not loaded.');
  }

  const release = () => {
    activeCheckoutInstance = null;
  };

  const wrappedOptions = {
    ...options,
    handler: async (response: any) => {
      release();
      if (typeof options.handler === 'function') {
        return options.handler(response);
      }
    },
    modal: {
      ...(options.modal || {}),
      ondismiss: async () => {
        release();
        if (typeof options.modal?.ondismiss === 'function') {
          return options.modal.ondismiss();
        }
      },
    },
  };

  const rzp = new RazorpayCtor(wrappedOptions);
  activeCheckoutInstance = rzp;

  const originalOn = rzp.on?.bind(rzp);
  if (originalOn) {
    originalOn('payment.failed', () => {
      release();
    });
  }

  rzp.open();
  return rzp;
};

export const isRazorpayRateLimitError = (errOrResp: any): boolean => {
  const status = errOrResp?.status || errOrResp?.statusCode;
  const desc = String(
    errOrResp?.error?.description || errOrResp?.description || errOrResp?.message || ''
  ).toLowerCase();
  return status === 429 || desc.includes('too many requests') || desc.includes('rate limit');
};
