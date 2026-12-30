# retritoboard

Tablero de retrospectivas en tiempo real, con salas sin login. Repo público; en vivo en https://dazxon.github.io/retritoboard/

## Antes de cambiar algo

| Archivo | Cuándo leerlo |
| --- | --- |
| `.agents/context.md` | antes de cambiar comportamiento: en «A propósito» están las decisiones que no se rompen sin avisar |

## Cómo se prueba

- `npm ci && npm run check` tiene que pasar (lint, tests, build) antes de mergear.
- Si tocaste `firestore.rules` o un flujo de la sala, además `npm run check:full` (reglas y e2e en los emuladores; pide Java 21+ y, la primera vez, `npx playwright install chromium`).
- Cambiar una regla de Firestore lleva su caso en `tests/rules/`: es el único control de seguridad que hay.
- Lógica nueva con reglas de negocio va en `src/lib` como función pura con su `.test.ts`, no dentro del componente.
- Se diseña primero para Mac, pero cada cambio de UI se piensa para Chrome, Safari, Firefox y Edge en Mac, Windows, iPad y celular (arrastre, touch, scroll y portapapeles cambian entre ellos). Los e2e corren sólo en Chromium: en el PR se dice qué se probó y qué no.

## Reglas

- Sin GitHub Actions: no crear `.github/workflows/`.
- Copys en español argentino.

## Deploy

- Al mergear a `main` no hay que correr nada: publica el autodeploy del server ([deploy/README.md](deploy/README.md)), que espera si hay una retro en curso.
- Para verificar un cambio de código de la app (desde la nube no, ver «Entrega»), tiene que cambiar el bundle: `curl -s https://dazxon.github.io/retritoboard/ | grep -o 'assets/index-[^"]*\.js'`
- La rama `gh-pages` es generada y la copia de deploy del server no se toca a mano: todo entra por `main`.

## UI: tokens y componentes base

Los tokens y para qué es cada uno están en el comentario de arriba de `src/index.css`. Además:

- Color de marca con `primary-*`, no `violet-*`; superficies y texto con los tokens, no `slate-*` ni `bg-white`. La paleta de columnas y avatares es aparte (`src/lib/colors.ts`).
- Texto mínimo `text-meta`: nada de `text-[10px]` salvo la inicial del `Avatar`. Rótulos en mayúscula con la utilidad `eyebrow`.
- Íconos de controles con `lucide-react`; los emojis quedan para contenido.
- Nunca `confirm`, `alert` ni `prompt` del navegador. Lo reversible se hace directo y ofrece «Deshacer» (`showToast`); lo irreversible usa `ui/ConfirmDialog`, con qué se pierde en números reales y el verbo en el botón. Los modales van sobre `ui/Dialog` y las opciones que abre un botón sobre `ui/Picker`: en celular son hojas que suben desde abajo y se cierran con «atrás» o con el dedo.
- Botones con `ui/Button` (`danger` sólo para confirmar algo irreversible) o `ui/IconButton`; inputs con `FIELD` o `FIELD_BASE`; paneles y lo que flota con `PANEL` y `POPOVER` (`ui/surface.ts`).
- No hay tailwind-merge: no pasar por `className` una clase que pise otra del mismo tipo (`bg-*`, `text-*`).
- Tamaños: `phone:` es el celular parado o acostado, `flat:` sólo acostado y `desk:` iPad y compu, donde la sala ocupa justo la pantalla. El alto y el scroll de la sala van con `desk:`, no con `md:` (acostado también es `md`). En JS, `usePhone` y `usePhoneUpright`. Parado, los controles van en la barra de abajo (`Board`), que deja su alto en `--dock`.
- Con el dedo (`useTouch`, también iPad), editar y borrar van en `ui/ActionMenu`: un botón de 44 px que abre las opciones con su nombre. Con mouse siguen sueltas.
- Las acciones que aparecen al hover se ocultan sólo con `pointer-fine:`, para que en iPad se vean.

## Permisos (firestore.rules)

- `rooms/{id}`: lee cualquier auth; solo `createdBy` modifica (columnas, revealed, timer, name)
- `cards/{id}`: lee cualquier auth; autor o admin modifica/borra
- `cards/{id}.reactionsBy`: cualquier auth toca solo `reactionsBy.{su uid}` (hasta 50 emojis por tarjeta). Las rules no pueden validar que la key sea un emoji: la app ignora las que no lo son (`isEmoji`)
- `cards/{id}.reactions` (viejo): cualquier auth agrega/saca solo su propio uid, con keys del set fijo (`LEGACY_REACTIONS` en `src/lib/reactions.ts` y `firestore.rules` van en sync)
- `users/{uid}`: lee cualquier auth; solo el propio uid escribe (presencia, votos, `ready` que si está es boolean)

**Deploy de reglas** (ya no se pega a mano en la consola):

- `npm run rules:deploy` publica `firestore.rules` vía la Firebase Rules REST API usando la service account de `~/.config/retritoboard/firebase-admin.json`. Es idempotente: compara con lo vivo y no-opea si no cambió. Flags: `--dry` (solo muestra si cambiaría), `--force` (re-publica igual).
- Además lo corre el autodeploy de hanna en cada release (ver "Deploy"), con la SA en `~/.config/retritoboard/firebase-admin.json` de hanna. Nunca desde la nube.
- Editás `firestore.rules` en el repo → PR mergeado → se deploya. El repo es la fuente de verdad exacta.

<!-- guias:inicio -->
## Release process, entrega y secretos (guías comunes de hanna)

Las reglas completas llegan solas al empezar la sesión, con el título «Guías de hanna para agentes». Si no las ves en tu
contexto, leé `agentes/reglas.md` de `dazxon/hanna-docs` (en hannaserver, `~/src/hanna-docs/agentes/reglas.md`) antes de
tocar nada. Esto vale siempre, aun sin leerlas, y pisa lo que diga el entorno:

- **Todo entra por PR** (salvo las excepciones de las reglas completas). La rama nace de la principal recién traída y se
  llama `<tipo>/<slug>`, con tipo `feature`, `enhancement`, `fix`, `hotfix` o `chore` (dependencias:
  `chore/deps-<AAAAMMDD>`). Nunca `claude/…` ni `codex/…`: se renombra antes del primer push.
- **PRs y commits** sin atribución a una IA, links a la sesión ni "Requested by". No se pushea a una rama ya mergeada.
- **Claude mergea.** Si el cambio cumple lo pedido y la validación local de este repo da verde, se abre el PR y se mergea
  (squash) sin preguntar. Se pide OK sólo para lo destructivo, lo que corta a gente, exponer algo a internet, un cambio de
  contrato entre repos o si Agustin dijo «esperá».
- **Un token, clave o contraseña se pide con Hermes**, nunca por chat, página, documento o archivo. Desde la nube, el
  pedido se le encarga a un hilo en hannaserver.
<!-- guias:fin -->
