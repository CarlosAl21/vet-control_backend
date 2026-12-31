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
- Firma: XAdES-BES, esquema 1.3.2 (`http://uri.etsi.org/01903/v1.3.2#`), UTF-8, tipo
  *enveloped*; RSA-SHA1, clave de 2048 bits, archivo PKCS12 (`.p12`).

### Ambientes y web services

| Ambiente | Código | Recepción (SOAP) | Autorización (SOAP) |
|---|---|---|---|
| Pruebas o Certificación | `1` | `https://celcer.sri.gob.ec/comprobantes-electronicos-ws/RecepcionComprobantesOffline?wsdl` | `https://celcer.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline?wsdl` |
| Producción | `2` | `https://cel.sri.gob.ec/comprobantes-electronicos-ws/RecepcionComprobantesOffline?wsdl` | `https://cel.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline?wsdl` |

Operaciones: `validarComprobante` (recibe el XML firmado en base64) y
`autorizacionComprobante` (recibe la clave de acceso). Consulta en el portal:
https://srienlinea.sri.gob.ec → Facturación Electrónica → Pruebas / Producción.

### Clave de acceso (49 dígitos)

| # | Campo | Longitud | Valor del spike |
|---|---|---|---|
| 1 | Fecha de emisión (`ddmmaaaa`) | 8 | fecha del día |
| 2 | Tipo de comprobante | 2 | `01` factura |
| 3 | RUC del emisor | 13 | `SRI_RUC` |
| 4 | Ambiente | 1 | `1` pruebas |
| 5 | Serie (`estab` + `ptoEmi`) | 6 | `001001` |
| 6 | Secuencial | 9 | el del comprobante |
| 7 | Código numérico | 8 | aleatorio del emisor |
| 8 | Tipo de emisión | 1 | `1` normal |
| 9 | Dígito verificador (módulo 11) | 1 | calculado |

## Credenciales y dónde viven

- **RUC** del emisor (13 dígitos, con RUC vigente).
- **Certificado de firma electrónica** `.p12` y su contraseña, del titular del RUC.
  Para el spike se usa un RUC personal en ambiente de pruebas.
- Las credenciales viven **fuera del repositorio**: variables de entorno o `.env` local
  ignorado por git. Nunca se commitean, ni se imprimen, ni se devuelven por la API.
- El spike extrae la clave y el certificado del `.p12` con `openssl pkcs12` del sistema
  (requiere `openssl` instalado). La contraseña se pasa por variable de entorno, nunca por
  argumento de línea de comandos.
- La clave del **SRI en línea** solo se usa en el portal; los web services se autentican con el
  XML firmado.

Variables del spike (`scripts/sri-spike.ts`):

| Variable | Obligatoria | Descripción |
|---|---|---|
| `SRI_P12_PATH` | sí | ruta al certificado `.p12` |
| `SRI_P12_PASSWORD` | sí | contraseña del `.p12` |
| `SRI_RUC` | sí | RUC del emisor (13 dígitos) |
| `SRI_RAZON_SOCIAL` | sí | razón social |
| `SRI_NOMBRE_COMERCIAL` | no | nombre comercial |
| `SRI_DIR_MATRIZ` | sí | dirección de la matriz |
| `SRI_DIR_ESTABLECIMIENTO` | no | dirección del establecimiento (por defecto, la matriz) |
| `SRI_ESTAB` / `SRI_PTO_EMI` | no | establecimiento y punto de emisión (por defecto `001` / `001`) |
| `SRI_OBLIGADO_CONTABILIDAD` | no | `SI` / `NO` (por defecto `NO`) |
| `SRI_SECUENCIAL` | no | 9 dígitos (por defecto, aleatorio) |
| `SRI_AMBIENTE` | no | `1` pruebas (único permitido por el spike) |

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

## Estado del spike (2026-12-31)

Verificado de punta a punta en el **ambiente de pruebas** con un RUC personal y su certificado
vigente:

- Recepción: `RECIBIDA`
- Autorización: `AUTORIZADO` (ambiente `PRUEBAS`), con número y fecha de autorización
- XML firmado y comprobante autorizado guardados en `/tmp/sri-spike-out`

Siguientes pasos antes de producción: validar contra los XSD oficiales en la corrida real
(ya se hizo manualmente), decidir construir vs. proveedor, y definir cómo carga cada clínica
su certificado.

## Próximo paso

Spike acotado: generar, firmar y enviar una factura de prueba al ambiente de pruebas del SRI,
sin tocar las facturas internas del sistema.

```bash
# 1) Verificación local: genera el XML, firma y valida la firma (sin red)
npm run sri:spike -- --dry-run
# 0) Autoprueba de firma con clave efímera en memoria (no requiere credenciales)
npm run sri:spike -- --selftest-sign
# 2) Envío real al ambiente de pruebas: recepción y autorización
npm run sri:spike
```

El script está en `scripts/sri-spike.ts`. Guarda el XML firmado y, si el SRI autoriza, el
comprobante autorizado, en `--out` (por defecto `/tmp/sri-spike-out`). Antes de producción hay
que agregar validación contra los XSD oficiales y la gestión de reintentos y contingencia.
