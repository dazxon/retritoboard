---
actualizar_cuando: se suma o se saca un caso de uso, un servicio de afuera o una decisión de «A propósito»
manda: lo que decidió Agustin; si el código hace otra cosa, avisá antes de cambiar cualquiera de los dos
---

# Contexto

## Para qué sirve

Retrospectivas de equipo en tiempo real, como reemplazo gratis de MetroRetro: se crea una sala, se comparte el link y cada uno entra con su nombre.

## Casos de uso

| Área | Pantalla | Qué hace la persona |
| --- | --- | --- |
| Entrada | inicio | crea una sala o vuelve a una reciente |
| Escritura | sala oculta | escribe tarjetas sin ver las ajenas y marca «Estoy listo» |
| Discusión | sala revelada | reacciona, vota y arrastra tarjetas |
| Presentación | sala revelada | cada uno presenta sus tarjetas en ronda |
| Cierre | columna Accionables | anota acciones y las comparte como imagen |
| Admin | sala | revela, maneja el cronómetro y las columnas |
| Feedback | botón flotante | manda un comentario (se lee con `npm run feedback:list`) |

## Dónde corre y qué puede tocar

Sitio estático público en GitHub Pages; los datos están en Firebase (Firestore y login anónimo). El server lo compila, lo publica, despliega las reglas y lee la presencia para no publicar durante una retro ([deploy/README.md](deploy/README.md)).

## Datos y seguridad

- Firestore guarda nombres, tarjetas y feedback; nada de eso se copia al repo.
- Lo que se está escribiendo y las tarjetas sin confirmar quedan en el `localStorage` de cada uno (`src/lib/drafts.ts`) y se borran al llegar a Firestore. Firestore va sin caché en disco.
- La config web de Firebase en `src/lib/firebase.ts` es pública por diseño. La service account no entra al repo.

## Lo de afuera

- Firebase en plan gratis (Spark), región `southamerica-east1`: sin Cloud Functions, las salas no vencen solas (`97dcf25`, [README](README.md)).
- El iPad es el dispositivo objetivo y desde una sesión no se ve (`97dcf25`).

## A propósito

No romper sin avisar:

- `HashRouter` y base `/retritoboard/`: GitHub Pages no reescribe rutas (`97dcf25`).
- El creador de la sala es admin permanente; no se transfiere (`97dcf25`).
- Sin password de sala: el link es la única barrera (`97dcf25`).
- El ocultamiento de tarjetas es visual ([README, «Limitaciones conocidas»](README.md)).
- Antes de revelar, el admin tampoco ve las tarjetas ajenas (`594508e`).
- Antes de revelar, en tarjetas ajenas la búsqueda mira sólo el autor (`97dcf25`, `594508e`).
- Las reacciones se ven recién con la sala revelada (PR #27).
- El filtro por persona es de una sola: segundo click la saca (`594508e`).
- «Estoy listo» no bloquea Revelar, es una guía para el admin (PR #35).
- Los accionables no llevan responsable, fecha ni check (PR #33).
- Tema `system` por default, con elección manual guardada (`97dcf25`).
- Templates de columnas fuera del MVP: sólo defaults editables (`97dcf25`).
- App Check no está instalado; se agrega si aparece abuso real (`97dcf25`).
- Partir el bundle no es urgente: se decidió con unos 200 KB gzip (`97dcf25`); el 2026-12-24 el principal mide unos 297 KB.
- Sólo web: no lleva app aparte para el celular. Se puede agregar a la pantalla de inicio desde el navegador y abre con su ícono (decidido el 2026-12-30).
