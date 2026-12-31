import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import Stripe from 'stripe';
import { PaymentSheetParams } from './types/stripe.types';
import { FacturasService } from 'src/facturas/facturas.service';
import { Requester } from 'src/auth/user-access';
import { CreatePaymentSheetDto } from './dto/create-payment-sheet.dto';
import { CreatePaymentIntentDto } from './dto/create-payment-intent.dto';
import { CreateCheckoutSessionDto } from './dto/create-checkout-session.dto';

@Injectable()
export class StripeService {
  private readonly stripe: Stripe;

  constructor(private readonly facturasService: FacturasService) {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      throw new Error('STRIPE_SECRET_KEY no está configurado');
    }
    this.stripe = new Stripe(secretKey, {
      apiVersion: '2025-04-30.basil',
    });
  }

  // Método principal para Payment Sheet - Compatible con Web y Expo
  async createPaymentSheet(
    dto: CreatePaymentSheetDto,
    requester: Requester,
  ): Promise<PaymentSheetParams> {
    const factura = await this.facturasService.findForPayment(dto.id_factura, requester);
    const amount = this.toCents(factura.total);
    const customerEmail = factura.cliente?.id_usuario?.email;
    const invoiceId = String(factura.id_factura);

    try {
      // 1. Resolve the Stripe Customer server-side from the factura owner's email.
      let customer: Stripe.Customer;
      if (customerEmail) {
        const existingCustomers = await this.stripe.customers.list({
          email: customerEmail,
          limit: 1,
        });
        if (existingCustomers.data.length > 0) {
          customer = existingCustomers.data[0];
        } else {
          customer = await this.stripe.customers.create({
            email: customerEmail,
          });
        }
      } else {
        // Create a temporary customer for the session when the factura has no owner email.
        customer = await this.stripe.customers.create();
      }

      // 2. Crear Ephemeral Key
      const ephemeralKey = await this.stripe.ephemeralKeys.create(
        { customer: customer.id },
        { apiVersion: '2025-04-30.basil' }
      );

      // 3. Crear PaymentIntent with the stored factura total
      const paymentIntent = await this.stripe.paymentIntents.create({
        amount,
        currency: dto.currency,
        customer: customer.id,
        automatic_payment_methods: {
          enabled: true,
        },
        metadata: {
          source: 'VetControl App',
          customerEmail: customerEmail || 'guest',
          timestamp: new Date().toISOString(),
          invoiceId,
        },
      });

      // 4. Retornar todos los datos necesarios
      return {
        paymentIntent: paymentIntent.client_secret || '',
        ephemeralKey: ephemeralKey.secret ?? '',
        customer: customer.id,
        publishableKey: process.env.STRIPE_PUBLIC_KEY || '',
      };
    } catch (error) {
      console.error('Error al crear Payment Sheet:', error);
      throw new InternalServerErrorException('No se pudo crear el payment sheet');
    }
  }

  // Método legacy para compatibilidad - Solo PaymentIntent
  async createPaymentIntent(dto: CreatePaymentIntentDto, requester: Requester) {
    const factura = await this.facturasService.findForPayment(dto.id_factura, requester);
    const amount = this.toCents(factura.total);
    try {
      return await this.stripe.paymentIntents.create({
        amount,
        currency: dto.currency,
        automatic_payment_methods: {
          enabled: true,
        },
        metadata: {
          source: 'VetControl Web',
          platform: 'web',
          invoiceId: String(factura.id_factura),
        }
      });
    } catch (error) {
      console.error('Error al crear Payment Intent:', error);
      throw new InternalServerErrorException('No se pudo crear el payment intent');
    }
  }

  // Método alternativo con customer (recomendado para producción)
  async createPaymentIntentWithCustomer(
    amount: number, 
    currency: string, 
    customerEmail?: string
  ) {
    try {
      let customerId: string | undefined;

      // Crear o encontrar customer si se proporciona email
      if (customerEmail) {
        const customers = await this.stripe.customers.list({
          email: customerEmail,
          limit: 1,
        });

        if (customers.data.length > 0) {
          customerId = customers.data[0].id;
        } else {
          const customer = await this.stripe.customers.create({
            email: customerEmail,
          });
          customerId = customer.id;
        }
      }

      return await this.stripe.paymentIntents.create({
        amount,
        currency,
        customer: customerId,
        automatic_payment_methods: {
          enabled: true,
        },
        metadata: {
          source: 'VetControl Mobile App',
          platform: 'react-native',
          customerEmail: customerEmail || 'guest'
        }
      });
    } catch (error) {
      console.error('Error al crear Payment Intent con customer:', error);
      throw new InternalServerErrorException('No se pudo crear el payment intent');
    }
  }

  // Método específico para aplicaciones web - Checkout Session
  async createCheckoutSession(dto: CreateCheckoutSessionDto, requester: Requester) {
    const factura = await this.facturasService.findForPayment(dto.id_factura, requester);
    const amount = this.toCents(factura.total);
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:4200';
    try {
      const session = await this.stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: dto.currency,
              product_data: { name: 'Pago VetControl' },
              unit_amount: amount,
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        success_url: dto.successUrl || `${frontendUrl}/success`,
        cancel_url: dto.cancelUrl || `${frontendUrl}/cancel`,
        metadata: {
          source: 'VetControl Web',
          platform: 'web',
          timestamp: new Date().toISOString(),
          invoiceId: String(factura.id_factura),
        },
      });
      return session;
    } catch (error) {
      console.error('Error al crear la sesión de Stripe:', error);
      throw new InternalServerErrorException('No se pudo crear la sesión de pago');
    }
  }

  // Método para validar webhook de Stripe
  validateWebhook(payload: Buffer, signature: string): Stripe.Event {
    try {
      const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;
      if (!endpointSecret) {
        throw new Error('STRIPE_WEBHOOK_SECRET no está configurado');
      }
      
      return this.stripe.webhooks.constructEvent(payload, signature, endpointSecret);
    } catch (error) {
      console.error('Error validando webhook:', error);
      throw new InternalServerErrorException('Webhook inválido');
    }
  }

  // Método para confirmar el pago (útil para casos especiales)
  async confirmPaymentIntent(paymentIntentId: string) {
    try {
      return await this.stripe.paymentIntents.confirm(paymentIntentId);
    } catch (error) {
      console.error('Error confirmando payment intent:', error);
      throw new InternalServerErrorException('No se pudo confirmar el pago');
    }
  }

  // Método para obtener información de un pago
  async getPaymentIntent(paymentIntentId: string) {
    try {
      return await this.stripe.paymentIntents.retrieve(paymentIntentId);
    } catch (error) {
      console.error('Error obteniendo payment intent:', error);
      throw new InternalServerErrorException('No se pudo obtener la información del pago');
    }
  }

  async handlePaymentSucceeded(paymentIntent: Stripe.PaymentIntent): Promise<void> {
    const invoiceId = paymentIntent.metadata?.invoiceId;
    if (!invoiceId) return;

    const id = parseInt(invoiceId, 10);
    if (isNaN(id)) return;

    await this.facturasService.markPaid(id, 'Stripe');
  }

  async handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
    const invoiceId = session.metadata?.invoiceId;
    if (!invoiceId) return;

    const id = parseInt(invoiceId, 10);
    if (isNaN(id)) return;

    await this.facturasService.markPaid(id, 'Stripe');
  }

  /** Stripe amounts are in the smallest currency unit; the factura total is in currency units. */
  private toCents(total: number): number {
    const cents = Math.round(Number(total) * 100);
    if (!Number.isFinite(cents) || cents <= 0) {
      throw new BadRequestException('El total de la factura debe ser mayor a 0');
    }
    return cents;
  }

  // Método para crear un customer permanente
  async createCustomer(email: string, name?: string, phone?: string) {
    try {
      return await this.stripe.customers.create({
        email,
        name,
        phone,
        metadata: {
          source: 'VetControl',
          createdAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      console.error('Error creando customer:', error);
      throw new InternalServerErrorException('No se pudo crear el customer');
    }
  }
}
