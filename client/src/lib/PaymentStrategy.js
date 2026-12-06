/**
 * Strategy Pattern for Bookopedia Checkout Payments:
 * - CashPaymentStrategy: Cash on Delivery (pending payment until delivered)
 * - OnlinePaymentStrategy: Simulated SSLCommerz / Mobile Banking / Card Gateway
 */

class CashPaymentStrategy {
    async pay() {
      return {
        paymentMethod: 'cash',
        paymentStatus: 'pending',
        transactionId: null,
        gatewayLabel: 'Cash on Delivery (COD)',
      };
    }
  }
  
  class OnlinePaymentStrategy {
    async pay({ amount, provider = 'SSLCommerz Sandbox', accountNumber = '' }) {
      const cleaned = String(accountNumber).replace(/\s+/g, '');
      if (cleaned.length < 6) {
        throw new Error('Please enter a valid card number or mobile wallet number (min 6 digits).');
      }
  
      // Simulate payment gateway API handshake
      await new Promise((resolve) => setTimeout(resolve, 1400));
  
      // Optional deterministic failure trigger for demo/testing (ending in 0000)
      if (cleaned.endsWith('0000')) {
        throw new Error('Simulated gateway declined the transaction. Try another test number.');
      }
  
      const randomRef = Math.random().toString(36).substring(2, 8).toUpperCase();
      const transactionId = `SIM-${Date.now().toString().slice(-6)}-${randomRef}`;
  
      return {
        paymentMethod: 'online',
        paymentStatus: 'paid',
        transactionId,
        gatewayLabel: `${provider} (Simulated — BDT ${Number(amount).toFixed(2)})`,
      };
    }
  }
  
  export function getPaymentStrategy(method) {
    if (method === 'online') {
      return new OnlinePaymentStrategy();
    }
    return new CashPaymentStrategy();
  }