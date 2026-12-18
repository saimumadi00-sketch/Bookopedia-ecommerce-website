/**
 * Strategy Pattern for Bookopedia Checkout Payments:
 * - CashPaymentStrategy: Cash on Delivery (pending payment until delivered)
 * - OnlinePaymentStrategy: Simulated SSLCommerz / Mobile Banking / Card Gateway
 */
// FILE: lib/PaymentStrategy.js — how a payment is "taken" at checkout.
// Design patterns:
//   - Strategy: two interchangeable classes with the same method, pay(). The checkout calls pay() without knowing
//     which kind of payment it is; adding a real gateway later means adding one class, not editing the checkout.
//   - Simple Factory: getPaymentStrategy(method) chooses which strategy object to create.
// Connected to: showcase/Checkout.jsx (calls getPaymentStrategy('online').pay(...) before placing a card/bKash/Nagad order),
//   tests/orders.test.js (checks that bad test numbers are rejected).
// Database side: the store_checkout SQL function (migration 20261218010000) records online orders as payment_status 'paid'.
// NOTE: no real money moves. This is a simulation for the demo.

// Strategy 1: cash on delivery — nothing to charge now; the courier collects cash on delivery.
class CashPaymentStrategy {
    // pay(): same name and shape as the online strategy, so both are interchangeable (the core idea of Strategy).
    async pay() {
      // Return a payment result object describing what happened.
      return {
        // Stored as orders.payment_method = 'cash'.
        paymentMethod: 'cash',
        // Not paid yet; the admin's "Mark delivered" action changes it to 'paid' in the database.
        paymentStatus: 'pending',
        // No gateway, so no transaction reference.
        transactionId: null,
        // Human-readable label.
        gatewayLabel: 'Cash on Delivery (COD)',
      };
    }
  }

  // Strategy 2: simulated online gateway (card, bKash, Nagad).
  class OnlinePaymentStrategy {
    // amount: order total in BDT; provider: label such as 'Card' or 'bKash'; accountNumber: the test number the customer typed.
    async pay({ amount, provider = 'SSLCommerz Sandbox', accountNumber = '' }) {
      // Remove spaces so "0171 234 5678" counts as digits only.
      const cleaned = String(accountNumber).replace(/\s+/g, '');
      // Validation: the test number must be at least 6 digits.
      if (!/^\d{6,}$/.test(cleaned)) {
        // Checkout.jsx catches this and shows it as a toast message.
        throw new Error('Enter a test number with at least 6 digits.');
      }

      // Simulate payment gateway API handshake
      // Waits 1.4 seconds so the "Processing payment…" state is visible, like a real gateway round-trip.
      await new Promise((resolve) => setTimeout(resolve, 1400));

      // Optional deterministic failure trigger for demo/testing (ending in 0000)
      // Lets the demo show a declined payment on purpose; the order is then NOT placed.
      if (cleaned.endsWith('0000')) {
        // Checkout.jsx shows this message and stops before calling the database.
        throw new Error('The payment was declined. Try a different number, or choose cash on delivery.');
      }

      // Six random base-36 characters, upper-cased, as a fake gateway reference.
      const randomRef = Math.random().toString(36).substring(2, 8).toUpperCase();
      // Fake transaction id such as SIM-482913-K3J9QZ ("SIM" marks it as simulated).
      const transactionId = `SIM-${Date.now().toString().slice(-6)}-${randomRef}`;

      // Successful result.
      return {
        // Stored as orders.payment_method = 'online' (provider = card/bkash/nagad).
        paymentMethod: 'online',
        // The database records the order as paid (simulated).
        paymentStatus: 'paid',
        // The fake reference created above.
        transactionId,
        // Label showing the provider and the amount, marked as simulated.
        gatewayLabel: `${provider} (Simulated — BDT ${Number(amount).toFixed(2)})`,
      };
    }
  }

  // Simple Factory: returns the right strategy for a method name. Any value other than 'online' falls back to cash.
  export function getPaymentStrategy(method) {
    // 'online' → the simulated gateway.
    if (method === 'online') {
      // A fresh strategy object (the classes keep no state, so a new one each time is cheap and safe).
      return new OnlinePaymentStrategy();
    }
    // Default → cash on delivery.
    return new CashPaymentStrategy();
  }
