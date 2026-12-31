# Consulta a Deuna (Banco Pichincha) — integración de pagos

Borrador de correo para `USRPDUEM@pichincha.com` (contacto que figura en el formulario de
afiliación de https://www.deuna.ec/negocios/empresas). Canales oficiales: formulario de
afiliación, ese correo y https://soporte.deunaapp.com/hc/es-419

> Nota: la documentación en `docs.deuna.com` pertenece a DEUNA USA LLC y no se toma como
> válida para `deuna.ec` hasta que Pichincha confirme.

**Para:** USRPDUEM@pichincha.com
**Asunto:** Consulta comercial y técnica — Integración de Deuna para plataforma de gestión veterinaria (UywaCare)

---

Buenos días,

Mi nombre es [nombre del contacto] y escribo en representación de [razón social], empresa
ecuatoriana con RUC [RUC], dedicada a un software de gestión para clínicas veterinarias
(SaaS).

Estamos evaluando integrar Deuna como medio de cobro para que las clínicas veterinarias que
usan nuestra plataforma cobren a sus clientes (dueños de mascotas), y para entender qué
opciones existen pensando en el modelo de afiliación de comercios. Antes de completar el
formulario de afiliación, agradeceríamos su ayuda con las siguientes consultas:

1. **Modelo de integración.** Entendemos que cada empresa con RUC se afilia como comercio.
   Si tenemos varias clínicas usando nuestra plataforma y cada una debe recibir directamente
   el dinero en su propia cuenta, ¿es correcto que cada clínica se afilie por separado y
   obtenga sus propias credenciales de API? ¿O existe un modelo de partner/plataforma en el
   que UywaCare se integra una sola vez y da de alta subcomercios con el RUC y la cuenta de
   cada clínica? En ese caso, ¿cómo funciona la dispersión de fondos y quién asume la
   comisión?

2. **Cobro recurrente.** ¿Deuna ofrece cobro recurrente o suscripciones (cargo automático
   mensual/anual con tarjeta guardada) para que plataformas como la nuestra cobren su
   suscripción a las clínicas? ¿O únicamente pagos puntuales mediante QR, link de cobro o
   código único?

3. **Notificaciones y webhooks.** ¿Existe notificación automática de pago exitoso hacia
   nuestro backend? ¿Se configura por comercio? ¿Cómo se verifica la autenticidad de la
   notificación (firma, secreto compartido, lista de IPs permitidas) y manejan reintentos
   ante fallos?

4. **Documentación y pruebas.** ¿Cuentan con documentación de la API de solicitud de pagos,
   consulta de estado, devoluciones/anulaciones y conciliación por rango de fechas? ¿Hay
   ambiente de pruebas (sandbox) y credenciales para desarrolladores?

5. **Costos.** El formulario indica una comisión de 2% + IVA. ¿Aplica a todo tipo de cobro,
   incluidos pagos recurrentes? ¿Existen cargos fijos mensuales, costo de afiliación o costo
   por devolución?

6. **Requisitos de la cuenta.** ¿La cuenta transaccional de Banco Pichincha es obligatoria
   para cada comercio afiliado, o puede ser una cuenta de otra entidad bancaria?

7. **Datos del formulario.** Para un servicio 100% en línea, ¿cómo deben interpretarse
   "¿Cuántas sucursales tiene tu empresa?" y "¿Cuántos puntos de cobro tiene tu empresa?" ¿Y
   es posible solicitar afiliación sin material físico (QR, sticker, banderola)?

8. **Liquidación.** ¿En cuánto tiempo se acreditan los fondos a la cuenta de la clínica y
   bajo qué condiciones se retienen?

9. **Tipo de RUC.** ¿Se puede afiliar con un RUC de persona natural (persona natural con
   actividad económica) para un servicio de software, o exigen RUC de persona jurídica?
   ¿Se requiere facturación electrónica activa o ser agente de retención?

Quedo atento a su respuesta y disponible para una reunión o llamada si es más conveniente.

Saludos cordiales,
[nombre del contacto]
[celular]
[correo]
[razón social] — UywaCare
