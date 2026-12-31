# Planes y política de suscripción — UywaCare

Documento de producto. Decide qué se regala, qué se cobra y qué pasa cuando una clínica
no paga. Las cifras marcadas como *hipótesis* se validan con clínicas reales antes de
publicarse en la app.

## 1. Modelo de negocio

Dos flujos de dinero distintos, con dos *merchant of record* distintos:

| Flujo | Quién cobra | Quién paga | Notas |
|---|---|---|---|
| **Suscripción** | UywaCare (empresa ecuatoriana, RUC propio) | Cada clínica | Ingreso propio. Un solo contrato con el PSP local. |
| **Cobro de la clínica a su cliente** | Cada clínica (su RUC y su cuenta) | Dueño de la mascota | La clínica es el comerciante; UywaCare no intermedia el dinero. |

Consecuencia de pagos: Stripe no opera con empresas ecuatorianas, así que el PSP tiene que
ser local (DEUNA, Payphone, Kushki, Datafast/Medianet). El flujo de suscripción es el
primero a implementar: un solo contrato y una sola entidad.

## 2. Los tres planes (página de precios)

Estructura de **ancla**: un plan alto caro hace que el del medio parezca razonable; el
del medio concentra lo que más se usa y es el que se vende; el gratis es el hook.

| | **Gratis** | **Pro** ⭐ *El más elegido* | **Clínica+** *(ancla)* |
|---|---|---|---|
| **Para quién es** | Para una veterinaria que atiende sola | Para equipos de hasta 3 personas | Para clínicas de 4+ personas o con varias sucursales |
| Precio mensual | USD 0 | **USD 25/mes** *(hipótesis: rango USD 20–30)* | **USD 199/mes** |
| Precio anual | — | **USD 250/año** → **ahorrás USD 50** (equivale a USD 20,83/mes) | **USD 1.990/año** → **ahorrás USD 398** (equivale a USD 165,83/mes) |
| Botón | *Empezar gratis* | *Elegir Pro* | *Hablar con ventas* |
| Debajo del botón | Sin permanencia. Cancelás en un clic. | Sin permanencia. Cancelás en un clic. | Sin permanencia. Cancelás en un clic. |

Notas de la página:

- **Toggle Mensual / Anual** arriba de las tarjetas; el anual muestra el ahorro **en números**
  ("ahorrás USD 50") y el equivalente mensual, no un porcentaje.
- El badge ⭐ **"El más elegido"** va sólo en Pro. Un solo destacado: si se destacan dos, no
  se destaca ninguno.
- El plan **Clínica+ tiene que ser real y vendible**, no un precio de vidriera: se sostiene
  con multi-sucursal, migración de datos, onboarding acompañado y soporte prioritario. Si
  esas cosas todavía no existen, el plan se publica cuando existan (o se vende con
  onboarding manual mientras tanto).
- El gratis no muestra precio tachado ni cuenta regresiva: es gratis para siempre.

### Matriz de features

Lo que más se usa va en el **medio (Pro)**; el alto agrega escala, marca y servicio.

| Feature | Gratis | **Pro** | Clínica+ |
|---|---|---|---|
| Usuarios staff (`admin`, `veterinario`, `recepcionista`) | 1 | **3** | ilimitados |
| Mascotas activas | 50 | **300** | ilimitadas |
| Agenda / citas | ✓ | ✓ | ✓ |
| Historia clínica + detalle de consulta | ✓ | ✓ | ✓ |
| Fotos de historial | 10 | **200** | ilimitadas |
| Portal del dueño (rol `usuario`) | ver mascotas y citas | **+ historia clínica** | + solicitar cita |
| Recetario con firmante | 1 firmante | **3 firmantes** | ilimitados + logo |
| Recordatorios | manuales, 20 activos | **automáticos por mail** | + plantillas |
| Facturación interna | — | **✓** | ✓ |
| Inventario: productos, lotes, proveedores | — | **✓** | ✓ + reportes de stock |
| Reportes / exportación | — | **básico** | completo |
| Multi-sucursal | — | — | **✓** |
| Migración de datos + onboarding | — | — | **✓** |
| Soporte | comunidad | email | **prioritario** |

### Reglas de reparto (por qué cada cosa cae donde cae)

1. **El hook es lo que se usa todos los días**: agenda + historia clínica + ficha de
   mascotas/clientes. Gratis para siempre, sin tarjeta.
2. **El techo es de capacidad, no de módulos a medias**: mascotas, usuarios, fotos y
   firmantes se limitan por número; eso convierte cuando la clínica crece.
3. **Lo que ahorra plata o tiempo es pago** — y va en el plan del medio, que es el que se
   vende: facturación, inventario, recordatorios automáticos, 3 usuarios.
4. **Lo que da confianza, marca o escala es del plan alto**: multi-sucursal, logo,
   firmantes ilimitados, migración, soporte.
5. **La facturación electrónica (SRI) no se promete en Pro hasta que exista**; hoy las
   facturas son internas.

## 3. Prueba y conversión

- Al crear la clínica: **14 días de Pro sin tarjeta**. Al vencer cae a Gratis; no se borra
  nada, sólo se aplican los límites.
- El límite se muestra en el momento en que se toca (crear mascota, invitar usuario,
  activar recordatorio automático), con el botón de upgrade.
- Upgrade inmediato con prorrateo; downgrade al final del ciclo.

## 4. Política de impago

| Días vencidos | Qué pasa |
|---|---|
| 0–7 | Aviso por mail + banner. Todo activo. |
| 8–14 | Banner rojo + aviso a los `admin` de la clínica. |
| 15–30 | **Solo lectura**: se consulta y se exporta, no se crea ni edita. |
| > 30 | Suspensión de acceso. Los datos se conservan **90 días** y se exportan a pedido. |

Nunca se borran datos por impago. Cada cobro genera **factura electrónica del SRI** a
nombre de la clínica (su RUC ya está en `Empresa`).

## 5. Segmento inicial (a quién le vendemos primero)

*Decisión pendiente.* Recomendación: **clínica de 1–2 veterinarios que ya tiene
recepcionista** como segmento de entrada, por tres razones: decide una sola persona, es la
mayoría del mercado ecuatoriano y el precio de entrada (USD 25) está pensado para ese
bolsillo. La clínica mediana y multi-sucursal entra después, empujada por el plan Clínica+.

Cómo conseguir las primeras clínicas sin red propia:

1. **Programa fundador**: las 10 primeras clínicas entran con Pro gratis 6 meses a cambio
   de feedback semanal y un testimonio. Precio congelado de por vida si se quedan.
2. **Visita presencial** en clínicas de la ciudad (5–10 por semana): mostrar la agenda y la
   historia clínica funcionando, no un pitch.
3. **Canal gremial**: Colegio de Veterinarios, facultades de veterinaria, grupos de
   WhatsApp/Facebook de veterinarios del Ecuador.
4. **Cada clínica fundadora es un caso**: se pide permiso para usar su nombre y números.

## 6. Decisiones tomadas (2026-12-31)

- Precio de entrada en el rango **USD 20–30**.
- **Sin facturación** en el plan Gratis.
- **Multi-sucursal** sólo en el plan alto.
- Recordatorios automáticos **solo por mail** por ahora (sin WhatsApp).
- Estructura de **ancla**: el plan alto caro (USD 199) hace razonable al medio (USD 25);
  el medio lleva el badge "El más elegido" y concentra las features más usadas.
- Cada tarjeta dice **para quién es** (sola / equipos de hasta 3 / 4+ personas o varias
  sucursales) y debajo del botón: **"Sin permanencia. Cancelás en un clic."**
- Pago mensual o anual; el anual muestra el **ahorro en números** y el equivalente mensual.
- Segmento inicial: **a definir**; hay pocos veterinarios para probar todavía.

## 7. Decisiones abiertas

- Nombre definitivo del plan alto ("Clínica+" es provisional) y su precio final de ancla.
- Si el anual ofrece 2 meses gratis o un porcentaje distinto.
- Segmento inicial confirmado y las 10 clínicas fundadoras.
- Cuándo entra la facturación electrónica SRI del flujo clínica→cliente.
- Qué de Clínica+ existe hoy y qué se entrega con onboarding manual.

## 8. Implicancia técnica (cuando pasemos a código)

- `Empresa.plan` (enum `gratis | pro | clinica`) y tabla `Suscripcion` (estado, ciclo,
  inicio, vencimiento) y `Pago` (para conciliar).
- Un `PlanPolicy` como única fuente de límites y flags:
  `canAddMascota(empresa)`, `canAddUsuario(empresa)`, `has(empresa, 'facturacion')`.
  Nada de `if (plan === 'pro')` repartido por los services.
- `GET /empresa/plan` expone plan, límites y uso actual para que el frontend muestre el
  upgrade en el momento justo.
- Multi-sucursal requiere modelo nuevo (hoy `Empresa` = una clínica).
