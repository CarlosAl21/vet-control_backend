import { Controller, Post, Body, InternalServerErrorException, Get, Param, Headers, RawBodyRequest, Req, UseGuards } from '@nestjs/common';
import { StripeService } from './stripe.service';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { Request } from 'express';
import { 
  PaymentSheetParams, 
  CreatePaymentSheetDto, 
  CreatePaymentIntentDto, 
  CreateCheckoutSessionDto
} from './types/stripe.types';

@Controller('stripe')
export class StripeController {
  constructor(private readonly stripeService: StripeService) {}

  // Endpoint principal para Payment Sheet (Expo/React Native)
  @UseGuards(JwtAuthGuard)
  @Post('payment-sheet')
  async createPaymentSheet(@Body() createPaymentSheetDto: CreatePaymentSheetDto): Promise<PaymentSheetParams> {
    const { amount, currency, customerEmail, customerId, invoiceId } = createPaymentSheetDto;

    if (!amount || !currency) {
      throw new InternalServerErrorException('Faltan parámetros requeridos: amount y currency');
    }

    if (amount <= 0) {
      throw new InternalServerErrorException('El monto debe ser mayor a 0');
    }

    try {
      return await this.stripeService.createPaymentSheet(amount, currency, customerEmail, customerId, invoiceId);
    } catch (error) {
      console.error('Error creando Payment Sheet:', error);
      throw new InternalServerErrorException('Error al crear el Payment Sheet');
    }
  }

  // Endpoint legacy para Payment Intent (compatibilidad)
  @UseGuards(JwtAuthGuard)
  @Post('create-payment-intent')
  async createPaymentIntent(@Body() createPaymentDto: CreatePaymentIntentDto) {
    const { amount, currency } = createPaymentDto;

    // Validación de los parámetros requeridos
    if (!amount || !currency) {
      return { error: 'Faltan parámetros requeridos.' };
    }

    try {
      const paymentIntent = await this.stripeService.createPaymentIntent(amount, currency);
      return { clientSecret: paymentIntent.client_secret };
    } catch (error) {
      console.error('Error creando el Payment Intent:', error);
      return { error: 'Error al crear el Payment Intent' };
    }
  }

  // Endpoint para Checkout Session (Web)
  @UseGuards(JwtAuthGuard)
  @Post('create-checkout-session')
  async createCheckoutSession(@Body() body: CreateCheckoutSessionDto) {
    try {
      const session = await this.stripeService.createCheckoutSession(body);
      return { 
        sessionId: session.id,
        url: session.url 
      };
    } catch (error) {
      console.error('Error creando la sesión:', error);
      throw new InternalServerErrorException('No se pudo crear la sesión de Stripe.');
    }
  }

  // Endpoint para obtener información de un pago
  @UseGuards(JwtAuthGuard)
  @Get('payment-intent/:id')
  async getPaymentIntent(@Param('id') paymentIntentId: string) {
    try {
      const paymentIntent = await this.stripeService.getPaymentIntent(paymentIntentId);
      return {
        id: paymentIntent.id,
        status: paymentIntent.status,
        amount: paymentIntent.amount,
        currency: paymentIntent.currency,
        metadata: paymentIntent.metadata,
      };
    } catch (error) {
      console.error('Error obteniendo payment intent:', error);
      throw new InternalServerErrorException('No se pudo obtener la información del pago');
    }
  }

  // Endpoint para crear un customer
  @UseGuards(JwtAuthGuard)
  @Post('create-customer')
  async createCustomer(@Body() body: { email: string; name?: string; phone?: string }) {
    const { email, name, phone } = body;

    if (!email) {
      throw new InternalServerErrorException('El email es requerido');
    }

    try {
      const customer = await this.stripeService.createCustomer(email, name, phone);
      return {
        customerId: customer.id,
        email: customer.email,
        name: customer.name,
      };
    } catch (error) {
      console.error('Error creando customer:', error);
      throw new InternalServerErrorException('No se pudo crear el customer');
    }
  }

  // Webhook endpoint para eventos de Stripe (sin JwtAuthGuard — firmado por Stripe)
  @Post('webhook')
  async handleWebhook(@Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') signature: string) {
    try {
      // Nest only fills rawBody when the app is created with { rawBody: true }.
      if (!req.rawBody) {
        throw new InternalServerErrorException('Error procesando webhook');
      }
      const event = this.stripeService.validateWebhook(req.rawBody, signature);

      switch (event.type) {
        case 'payment_intent.succeeded':
          await this.stripeService.handlePaymentSucceeded(event.data.object as any);
          break;
        case 'checkout.session.completed':
          await this.stripeService.handleCheckoutCompleted(event.data.object as any);
          break;
        case 'payment_intent.payment_failed':
          console.error('Payment failed:', (event.data.object as any).id);
          break;
        default:
          break;
      }

      return { received: true };
    } catch (error) {
      console.error('Error procesando webhook:', error);
      throw new InternalServerErrorException('Error procesando webhook');
    }
  }
}
