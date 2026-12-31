import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePaymentSheetDto } from './create-payment-sheet.dto';
import { CreatePaymentIntentDto } from './create-payment-intent.dto';
import { CreateCheckoutSessionDto } from './create-checkout-session.dto';
import { CreateCustomerDto } from './create-customer.dto';

describe('Stripe DTO validation', () => {
  it('accepts a payment sheet body with only id_factura and currency', async () => {
    const dto = plainToInstance(CreatePaymentSheetDto, { id_factura: 7, currency: 'mxn' });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('does not accept client amount, customerId, customerEmail or invoiceId on payment-sheet', async () => {
    const dto = plainToInstance(CreatePaymentSheetDto, {
      id_factura: 7,
      currency: 'mxn',
      amount: 1,
      customerId: 'cus_attacker',
      customerEmail: 'attacker@example.com',
      invoiceId: '999',
    });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.map((e) => e.property)).toEqual(
      expect.arrayContaining(['amount', 'customerId', 'customerEmail', 'invoiceId']),
    );
  });

  it('requires a positive integer id_factura and a currency on all payment DTOs', async () => {
    for (const Cls of [CreatePaymentSheetDto, CreatePaymentIntentDto, CreateCheckoutSessionDto]) {
      const missing = await validate(plainToInstance(Cls as any, {}) as object);
      expect(missing.map((e) => e.property)).toEqual(
        expect.arrayContaining(['id_factura', 'currency']),
      );
      const zero = await validate(plainToInstance(Cls as any, { id_factura: 0, currency: 'mxn' }) as object);
      expect(zero.map((e) => e.property)).toContain('id_factura');
    }
  });

  it('does not accept client amount or invoiceId on checkout-session', async () => {
    const dto = plainToInstance(CreateCheckoutSessionDto, {
      id_factura: 7,
      currency: 'mxn',
      amount: 1,
      invoiceId: '999',
    });
    const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.map((e) => e.property)).toEqual(expect.arrayContaining(['amount', 'invoiceId']));
  });

  it('validates the create-customer body', async () => {
    expect(await validate(plainToInstance(CreateCustomerDto, { email: 'a@b.com' }))).toHaveLength(0);
    const errors = await validate(plainToInstance(CreateCustomerDto, { email: '' }));
    expect(errors.map((e) => e.property)).toContain('email');
  });
});
