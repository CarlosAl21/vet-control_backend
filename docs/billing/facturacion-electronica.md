# Facturación electrónica SRI — diseño y alcance

Hoy el sistema emite **facturas internas** (sin validez tributaria). Este documento define cómo
se integraría el SRI: quién emite en cada flujo, qué necesita cada clínica y cómo validar el
pipeline técnico en el **ambiente de pruebas del SRI** antes de producción.

**Decisión de alcance:** el MVP no incluye facturación electrónica. Se implementa cuando una
clínica fundadora necesite un comprobante con validez tributaria. Mientras tanto se puede
prototipar el flujo en pruebas con un RUC personal.

## Los dos frentes (no mezclarlos)

| Flujo | Emisor del comprobante | Cuándo | Estado |
|---|---|---|---|
| Suscripción UywaCare → clínica | UywaCare (su RUC) | Cuando se cobre la suscripción | Depende de validar precios y del PSP |
| Cobro de la clínica → dueño de mascota | La **clínica** (su RUC y su firma) | Cuando una clínica lo pida | Decisión abierta |

La factura de la clínica a su cliente la emite **la clínica**. UywaCare no puede emitir "a
nombre de" la clínica salvo que figure como su facturador electrónico o que use un proveedor
autorizado. Por eso, en producción, cada clínica necesita su propio certificado de firma
electrónica.

## Ruta rápida del spike (ambiente de pruebas SRI)

1. Elegir un RUC personal de prueba y su certificado de firma electrónica (`.p12` + contraseña,
   guardados **fuera del repo**).
2. Generar el XML de factura con los XSD oficiales del SRI (ver "Ficha técnica y esquemas").
3. Firmar el XML con XAdES-BES.
4. Enviar al web service de recepción del ambiente de pruebas y consultar la autorización.
5. Guardar el XML autorizado + RIDE/PDF y verificar la autorización en el portal del SRI.

**Verificación esperada:** el comprobante pasa recepción sin errores, obtiene número de
autorización y la consulta pública lo muestra en el ambiente de pruebas.

## Detalles

| Tema | Decisión / dato |
|---|---|
| Marco técnico | "Ficha Técnica de Comprobantes Electrónicos Esquema Off-line — Versión 2.35" y los XSD publicados por el SRI (revisar versión vigente al implementar) |
| Ambientes | **Pruebas o Certificación** y **Producción** |
| Comprobantes del MVP | Factura; luego nota de crédito (anulaciones) y comprobante de retención (si la clínica retiene) |
| Numeración | Establecer `establecimiento-punto de emisión-secuencial` por empresa; el secuencial no se repite |
| Clave de acceso | 49 dígitos, generada por el emisor según la regla del SRI |
| Firma | XAdES-BES con certificado de firma electrónica (.p12) |
| Envío | Web services SOAP de recepción y autorización; guardar estado y mensajes de error |
| Contingencia | Emisión fuera de línea y envío posterior (esquema off-line del SRI) |
| Respaldo | XML autorizado + RIDE; conservar según la normativa vigente (confirmar plazo con el contador) |
| Primer caso de uso | Spike en pruebas con un RUC personal y una factura de laboratorio |

### Ficha técnica y esquemas (SRI)

- Portal: https://www.sri.gob.ec/facturacion-electronica
- Ficha técnica: "Comprobantes Electrónicos Esquema Off-line — Versión 2.35"
- Esquemas XSD/XML descargables del mismo portal (factura, retención, remisión)
- Guía de autorización de emisión de comprobantes electrónicos y guía de anulación disponibles
  en el portal.

## Datos que necesita cada clínica en producción

- RUC, razón social, nombre comercial, dirección de la matriz y establecimientos.
- Obligado a llevar contabilidad, régimen y contribuyente especial (si aplica).
- Certificado de firma electrónica (`.p12`) y contraseña, o conexión con un proveedor autorizado.
- Correo para notificaciones.

**Seguridad:** el certificado y su contraseña son credenciales críticas. Guardarlas cifradas en
la base, nunca en el repositorio, ni en logs, ni en respuestas de la API. Solo el `admin` de la
empresa puede cargarlas.

## Arquitectura propuesta en el backend

- Módulo `facturacion-electronica` con: generador de XML, firmador XAdES-BES, cliente SOAP del
  SRI y orquestador de estados.
- Tablas:
  - `ComprobanteElectronico`: empresa, factura (opcional), tipo, estado
    (`borrador | firmado | enviado | autorizado | rechazado`), clave de acceso, número y fecha
    de autorización, XML, mensajes de error.
  - `EmpresaSriConfig`: empresa, RUC, establecimiento, punto de emisión, ambiente
    (`pruebas | produccion`), certificado cifrado y contraseña cifrada.
- Endpoints (solo `admin` de la empresa): configurar datos SRI, emitir comprobante de una
  factura, consultar estado, descargar XML/RIDE.
- La factura interna sigue siendo la fuente de la deuda; el comprobante electrónico es su
  representación tributaria. El pago (p. ej. webhook de Deuna) marca la factura pagada; no
  emite el comprobante.

## Decisiones abiertas

- ¿Construir la integración propia o contratar un proveedor de facturación electrónica?
- ¿Cuándo se habilita: por clínica que lo pida, o como feature del plan pago?
- ¿Cómo se factura la suscripción de UywaCare cuando exista RUC comercial propio?
- ¿La clínica puede retener? (define si el MVP necesita comprobante de retención)

## Checklist antes de producción

- [ ] Spike en ambiente de pruebas aprobado por el SRI (recepción + autorización)
- [ ] Decisión construir vs. proveedor tomada
- [ ] Certificados de cliente cifrados y auditados
- [ ] Nota de crédito y anulación definidas
- [ ] Prueba con una clínica fundadora real y su certificado

## Próximo paso

Spike acotado: generar, firmar y enviar una factura de prueba al ambiente de pruebas del SRI,
sin tocar las facturas internas del sistema. Antes de codear, confirmar con el SRI la versión
vigente de la ficha técnica y los datos del emisor de prueba.
