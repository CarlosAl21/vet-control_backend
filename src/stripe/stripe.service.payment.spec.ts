import { BadRequestException, NotFoundException } from '@nestjs/common';
import { StripeService } from './stripe.service';
import { FacturasService } from 'src/facturas/facturas.service';

describe('StripeService server-side payments', () => {
  const requester = { userId: 'u-staff', rol: 'admin', empresaId: 'emp-1' };
  const factura = () => ({
    id_factura: 7,
    total: 25.5,
    estado: 'pendiente',
    cliente: {
      id_cliente: 'c-1',
      id_usuario: { id_usuario: 'u-owner', email: 'owner@example.com' },
    },
    id_empresa: { id_empresa: 'emp-1' },
  });

  let findForPayment: jest.Mock;
  let service: StripeService;
  let stripe: any;

  beforeEach(() => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
    process.env.STRIPE_PUBLIC_KEY = 'pk_test_dummy';
    findForPayment = jest.fn().mockResolvedValue(factura());
    service = new StripeService({ findForPayment } as unknown as FacturasService);
    stripe = {
      customers: {
        retrieve: jest.fn(),
        list: jest.fn().mockResolvedValue({ data: [{ id: 'cus_existing' }] }),
        create: jest.fn().mockResolvedValue({ id: 'cus_new', email: 'owner@example.com' }),
      },
      ephemeralKeys: { create: jest.fn().mockResolvedValue({ secret: 'ek_1' }) },
      paymentIntents: { create: jest.fn().mockResolvedValue({ client_secret: 'pi_secret' }) },
      checkout: { sessions: { create: jest.fn().mockResolvedValue({ id: 'cs_1', url: 'url' }) } },
    };
    (service as any).stripe = stripe;
  });

  it('payment-sheet derives the amount from the stored factura and resolves the customer server-side', async () => {
    const result = await service.createPaymentSheet(
      {
        id_factura: 7,
        currency: 'usd',
        amount: 1,
        customerId: 'cus_attacker',
        customerEmail: 'attacker@example.com',
        invoiceId: '999',
      } as any,
      requester,
    );

    expect(findForPayment).toHaveBeenCalledWith(7, requester);
    expect(stripe.customers.retrieve).not.toHaveBeenCalled();
    expect(stripe.customers.list).toHaveBeenCalledWith({ email: 'owner@example.com', limit: 1 });
    expect(stripe.paymentIntents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 2550,
        currency: 'usd',
        customer: 'cus_existing',
        metadata: expect.objectContaining({ invoiceId: '7' }),
      }),
    );
    expect(result).toEqual({
      paymentIntent: 'pi_secret',
      ephemeralKey: 'ek_1',
      customer: 'cus_existing',
      publishableKey: 'pk_test_dummy',
    });
  });

  it('payment-sheet creates the Stripe customer from the factura owner email when none exists', async () => {
    stripe.customers.list.mockResolvedValue({ data: [] });

    await service.createPaymentSheet({ id_factura: 7, currency: 'usd' }, requester);

    expect(stripe.customers.create).toHaveBeenCalledWith({ email: 'owner@example.com' });
    expect(stripe.paymentIntents.create).toHaveBeenCalledWith(
      expect.objectContaining({ customer: 'cus_new', amount: 2550 }),
    );
  });

  it('checkout-session derives the amount and invoice metadata from the stored factura', async () => {
    await service.createCheckoutSession(
      { id_factura: 7, currency: 'usd', amount: 1, invoiceId: '999' } as any,
      requester,
    );

    expect(findForPayment).toHaveBeenCalledWith(7, requester);
    expect(stripe.checkout.sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: { name: 'Pago VetControl' },
              unit_amount: 2550,
            },
            quantity: 1,
          },
        ],
        metadata: expect.objectContaining({ invoiceId: '7' }),
      }),
    );
  });

  it('create-payment-intent derives the amount from the stored factura', async () => {
    await service.createPaymentIntent(
      { id_factura: 7, currency: 'usd', amount: 1 } as any,
      requester,
    );

    expect(findForPayment).toHaveBeenCalledWith(7, requester);
    expect(stripe.paymentIntents.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 2550,
        currency: 'usd',
        metadata: expect.objectContaining({ invoiceId: '7' }),
      }),
    );
  });

  it('rejects a foreign factura without calling Stripe', async () => {
    findForPayment.mockRejectedValue(new NotFoundException('Factura no encontrada'));

    await expect(
      service.createPaymentSheet({ id_factura: 7, currency: 'usd' }, requester),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(stripe.paymentIntents.create).not.toHaveBeenCalled();
  });

  it('rejects an already pagado factura without calling Stripe', async () => {
    findForPayment.mockRejectedValue(new BadRequestException('La factura ya está pagada'));

    await expect(
      service.createCheckoutSession({ id_factura: 7, currency: 'usd' }, requester),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });
});
