import { useEffect, useRef } from 'react';
import { checkoutOptions, checkoutScript, type CheckoutProps } from './checkout-types';

type Checkout = { open(): void; on(event: string, handler: (response: { error?: { description?: string } }) => void): void };
declare global { interface Window { Razorpay?: new (options: unknown) => Checkout } }

// Web: Razorpay's own checkout opens over the page.
export default function RazorpayCheckout({ order, onPaid, onFailed, onClose }: CheckoutProps) {
  const handlers = useRef({ onPaid, onFailed, onClose });
  useEffect(() => { handlers.current = { onPaid, onFailed, onClose }; });
  useEffect(() => {
    let active = true;
    const start = () => {
      if (!active || !window.Razorpay) return;
      let lastError = '';
      const checkout = new window.Razorpay({
        ...checkoutOptions(order),
        handler: (r: { razorpay_payment_id: string; razorpay_signature: string }) => handlers.current.onPaid({ paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
        modal: { ondismiss: () => (lastError ? handlers.current.onFailed(lastError) : handlers.current.onClose()) },
      });
      checkout.on('payment.failed', r => { lastError = r.error?.description || 'Payment failed.'; });
      checkout.open();
    };
    if (window.Razorpay) start();
    else {
      const script = document.createElement('script');
      script.src = checkoutScript;
      script.onload = start;
      script.onerror = () => { script.remove(); if (active) handlers.current.onFailed('Could not load the payment page. Check your connection.'); };
      document.body.appendChild(script);
    }
    return () => { active = false; };
  }, [order]);
  return null;
}
