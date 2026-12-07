import crypto from 'crypto';
import { env } from '../config/env';
import { AppError } from '../middleware/error';

export interface InitiatedGatewayOrder {
  gateway: 'DEVELOPMENT_SANDBOX' | 'RAZORPAY';
  gatewayOrderId: string;
  publicKey: string;
  amountInSubunits: number;
  currency: string;
  isSandbox: boolean;
  sandboxSignatureHelper?: string;
}

export interface VerifiedPaymentResult {
  verified: boolean;
  gateway: string;
  transactionId: string;
  gatewayOrderId: string;
  gatewayResponseReference: string;
}

function safeCompareHex(expectedHex: string, providedHex: string): boolean {
  try {
    const a = Buffer.from(expectedHex, 'hex');
    const b = Buffer.from(providedHex, 'hex');
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export const paymentService = {
  async createPaymentOrder(params: {
    bookingReference: string;
    amountInRupees: number;
    currency?: string;
  }): Promise<InitiatedGatewayOrder> {
    const currency = params.currency || env.PAYMENT_CURRENCY || 'INR';
    const amountInSubunits = Math.round(params.amountInRupees * 100);

    if (env.PAYMENT_GATEWAY === 'razorpay') {
      if (!env.PAYMENT_PUBLIC_KEY || !env.PAYMENT_SECRET_KEY) {
        throw new AppError(
          'Payment gateway credentials have not been configured yet. Please use Enquiry or configure merchant keys.',
          503,
          'PAYMENT_GATEWAY_NOT_CONFIGURED'
        );
      }

      const authHeader = Buffer.from(
        `${env.PAYMENT_PUBLIC_KEY}:${env.PAYMENT_SECRET_KEY}`
      ).toString('base64');

      const resp = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountInSubunits,
          currency,
          receipt: params.bookingReference,
        }),
      });

      if (!resp.ok) {
        throw new AppError('Unable to initialize payment gateway order.', 502, 'GATEWAY_ORDER_FAILED');
      }

      const orderJson = (await resp.json()) as { id: string };
      return {
        gateway: 'RAZORPAY',
        gatewayOrderId: orderJson.id,
        publicKey: env.PAYMENT_PUBLIC_KEY,
        amountInSubunits,
        currency,
        isSandbox: false,
      };
    }

    // Controlled Development Sandbox Gateway (clearly labeled, never used silently as live)
    const gatewayOrderId = `order_dev_${crypto.randomBytes(8).toString('hex')}`;
    return {
      gateway: 'DEVELOPMENT_SANDBOX',
      gatewayOrderId,
      publicKey: env.PAYMENT_PUBLIC_KEY || 'dev_sandbox_public_key',
      amountInSubunits,
      currency,
      isSandbox: true,
    };
  },

  /**
   * Computes server-side cryptographic signature for controlled sandbox checkout verification
   * (only available when PAYMENT_GATEWAY === 'development_sandbox' and NODE_ENV !== 'production').
   */
  signSandboxAuthorization(gatewayOrderId: string, paymentId: string): string {
    const secret = env.PAYMENT_SECRET_KEY || env.JWT_SECRET;
    return crypto
      .createHmac('sha256', secret)
      .update(`${gatewayOrderId}|${paymentId}`)
      .digest('hex');
  },

  verifyCheckoutSignature(params: {
    gatewayOrderId: string;
    paymentId: string;
    signature: string;
  }): VerifiedPaymentResult {
    const secret =
      env.PAYMENT_GATEWAY === 'razorpay'
        ? env.PAYMENT_SECRET_KEY
        : env.PAYMENT_SECRET_KEY || env.JWT_SECRET;

    if (!secret) {
      throw new AppError('Payment secret is not configured on the server.', 500);
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${params.gatewayOrderId}|${params.paymentId}`)
      .digest('hex');

    if (!safeCompareHex(expected, params.signature)) {
      throw new AppError(
        'Payment cryptographic signature verification failed.',
        400,
        'PAYMENT_SIGNATURE_INVALID'
      );
    }

    return {
      verified: true,
      gateway: env.PAYMENT_GATEWAY === 'razorpay' ? 'RAZORPAY' : 'DEVELOPMENT_SANDBOX',
      transactionId: params.paymentId,
      gatewayOrderId: params.gatewayOrderId,
      gatewayResponseReference: `SIG_VERIFIED:${params.signature.slice(0, 16)}`,
    };
  },

  verifyWebhookSignature(rawBody: string, signatureHeader: string): boolean {
    const webhookSecret = env.PAYMENT_WEBHOOK_SECRET;
    if (!webhookSecret || !signatureHeader) return false;

    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    return safeCompareHex(expected, signatureHeader);
  },
};
