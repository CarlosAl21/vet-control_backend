# Guion de entrevistas para validar precios y límites — UywaCare

Objetivo: validar con clínicas veterinarias reales el precio del plan Pro (hipótesis
USD 20–30), los límites del plan Gratis y el orden de las features.

Duración: **25 minutos** por entrevista. Muestra: **10 a 15 clínicas** de la ciudad,
mitad de 1–2 veterinarios y mitad con equipo y recepción.

Dos reglas que no se negocian:

1. **No se pregunta por el futuro** ("¿usaría esto?", "¿pagaría por esto?"): todo el mundo
   contesta que sí. Se pregunta por lo que ya hizo: "la última vez que…".
2. **Primero el dolor, después el precio.** Sin la historia del problema, cualquier precio
   parece caro.

> Nota de idioma: todo el material para Ecuador (guiones, correos, pantallas) se escribe
> en **español neutro**, sin voseo: "cancela en un clic", no "cancelás en un clic".

## Antes de salir

- **A quién invitar**: dueño o veterinario encargado de la clínica (quien decide), no un
  empleado. Pedir 20 minutos presenciales o por videollamada.
- **Cómo presentarse**: "Estamos construyendo un sistema para clínicas veterinarias y
  necesitamos entender cómo trabajan hoy. No venimos a vender."
- **Registrar**: con permiso, grabar; si no, llenar la planilla de la sección 7 durante la
  llamada.

## 1. Apertura (2 min)

> "Soy [nombre], estoy construyendo UywaCare con [Carlos], un sistema para clínicas
> veterinarias. Hoy no vengo a vender: quiero entender cómo trabajan hoy —agenda, historia
> clínica, cómo cobran—. ¿Le parece si le hago unas preguntas durante 20 minutos? ¿Le
> molesta si grabamos la conversación?"

## 2. Radiografía de la clínica (5 min) — datos duros

- ¿Cuántos veterinarios trabajan aquí? ¿Hay alguien en recepción?
- ¿Cuántas mascotas activas manejan, más o menos?
- ¿Cuántas consultas atienden por semana?
- ¿Cuánto facturan por mes, en un rango? (Si no quieren dar el dato: "¿menos de 5 mil,
  entre 5 y 15 mil, más de 15 mil?")

## 3. Cómo trabajan hoy (7 min) — el dolor, en pasado

Nunca "¿le gustaría?": siempre "¿qué hizo la última vez?".

- ¿Cómo llevan hoy la agenda? ¿Y la historia clínica: papel, Word, Excel, otro sistema?
- **Describa la última vez que atendió una mascota nueva**: qué hicieron paso a paso,
  desde que entró hasta que se fue.
- **La última vez que cobraron**: ¿cómo hicieron la factura? ¿Es la factura interna o va
  al SRI? ¿Quién la hace?
- **La última vez que se perdió una historia clínica o un dato**: ¿qué pasó?
- ¿Cómo se acuerdan de las vacunas y desparasitaciones que vencen? ¿Envían recordatorios?
  ¿Cómo?
- ¿Controlan el stock de vacunas y medicamentos? ¿Cómo saben cuándo comprar?

## 4. Gasto actual (3 min) — el mejor predictor

- ¿Pagan hoy algún software o servicio para la clínica? ¿Cuánto por mes?
- ¿Cuánto pagaron la última vez que contrataron algo y lo dejaron? ¿Por qué lo dejaron?
- ¿Cuánto cuesta aproximadamente una hora del tiempo de un veterinario?

## 5. Precio (6 min) — recién aquí

### a) Las cuatro preguntas de sensibilidad (Van Westendorp)

En este orden y sin dar pistas:

1. "¿A qué precio **mensual** le parecería **tan caro** que no lo consideraría, sin
   importar lo bueno que fuera?"
2. "¿A qué precio le parecería **caro, pero lo consideraría**?"
3. "¿A qué precio le parecería **barato, pero razonable**?"
4. "¿A qué precio le parecería **una ganga**, tan barato que dudaría de la calidad?"

### b) La pregunta de compra (la más importante)

> "Si UywaCare Pro costara **USD 25 al mes**, ¿lo contrataría hoy? **Sí o no**."

Anotar el **por qué**. Un "lo voy a pensar" se registra como **no**.

### c) Comparación de planes

Mostrar las tres tarjetas del documento de planes:

> "Si el Pro costara USD 25 y el plan de clínicas con varias sucursales USD 199, ¿cuál
> elegiría y por qué?"

### d) El techo

> "¿Qué tendría que tener UywaCare para que valga **USD 50 al mes**?"

## 6. Cierre (2 min)

- "¿Me presentaría a dos colegas que tengan este mismo problema?"
- "¿Puedo escribirle en dos semanas para contarle en qué quedó esto?"
- Ofrecer el **programa fundador**: Pro gratis 6 meses a cambio de retroalimentación
  semanal y un testimonio; precio congelado de por vida si se quedan.

## 7. Planilla de registro

Una fila por entrevista:

| Campo | Valores |
|---|---|
| fecha | AAAA-MM-DD |
| ciudad | |
| clínica | nombre (uso interno) |
| n.º de veterinarios | número |
| recepción | sí / no |
| mascotas activas | número aproximado |
| facturación mensual | rango |
| herramienta actual | papel / Excel / software / mixto |
| gasto actual en software | USD/mes |
| dolor n.º 1 | texto corto |
| precio "tan caro" | USD |
| precio "caro pero lo consideraría" | USD |
| precio "barato pero razonable" | USD |
| precio "ganga" | USD |
| ¿contrataría a USD 25? | sí / no |
| motivo | texto corto |
| plan elegido | Gratis / Pro / Clínica+ |
| objeción principal | texto corto |
| referidos | nombres o cantidad |

## 8. Cómo se lee después de 10 entrevistas

- **Van Westendorp**: el precio aceptable cae entre el promedio de "barato pero razonable"
  y el promedio de "caro pero lo consideraría". Si el promedio de "tan caro" queda por
  debajo de USD 25, el precio está alto; si "ganga" queda por encima de USD 25, se está
  regalando.
- **Pregunta de compra**: si **6 de 10** dicen "sí, lo contrataría hoy" a USD 25, el precio
  está validado. Si dicen "sí" con peros, la objeción es de producto, no de precio.
- **Plan elegido**: si nadie elige Clínica+ es esperable (es el ancla); si **todos** eligen
  Gratis, el Pro no está ofreciendo lo que duele.
- **Gasto actual**: si ya pagan por otro software y están conformes, USD 25 resulta
  barato; si no pagan nada, hay que construir el argumento de valor.

## 9. Errores que arruinan la entrevista

1. **Vender durante la entrevista** (mostrar el sistema antes de entender el dolor):
   contamina todo lo que se diga después sobre el precio.
2. **Preguntar por el futuro** ("¿usaría?", "¿pagaría?"): todos contestan que sí.
3. **Preguntar el precio antes del dolor**: sin la historia, USD 25 le parecerá caro a
   cualquiera.
4. **Entrevistar solo a conocidos**: se sesga hacia el "sí" por simpatía.

## 10. Versión corta para WhatsApp

Para clínicas que no dan entrevista:

1. ¿Cuántos veterinarios hay en la clínica?
2. ¿Cómo llevan hoy la historia clínica y la agenda?
3. ¿Cómo hacen las facturas y los recordatorios de vacunas?
4. ¿Pagan algún software hoy? ¿Cuánto?
5. Si un sistema les resolviera historia clínica, agenda y facturación, ¿cuánto le parece
   razonable por mes?
