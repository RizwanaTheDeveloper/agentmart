import type { Order } from './billing';

export type CheckoutResult = { paymentId: string; signature: string };
export type CheckoutProps = { order: Order; onPaid: (result: CheckoutResult) => void; onFailed: (reason: string) => void; onClose: () => void };

export const checkoutScript = 'https://checkout.razorpay.com/v1/checkout.js';
// Only public values go to Razorpay's checkout. The amount is fixed by the order created on the server.
export const checkoutOptions = (order: Order) => ({
  key: order.keyId, order_id: order.orderId, amount: order.amountPaise, currency: order.currency,
  name: 'iSmart Realty', description: `${order.planName} plan`, prefill: { name: order.name, email: order.email }, theme: { color: '#6534DC' },
});
