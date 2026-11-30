# AGENTS.md

## Versionado en PRs

- **Por defecto, no cortes versión** al preparar cambios o abrir una PR.
- Solo aplica un bump de versión cuando el usuario pida explícitamente cortar/subir versión. En ese caso:
  - `package.json` (`version`) es la única fuente de verdad (no edites versiones manualmente en `public/sw.js` ni `public/index.html`).
  - Aplica el bump de versión (SemVer) **siempre como último commit dedicado de la rama**, una vez terminados todos los cambios y antes de abrir/mergear la PR:
    - `minor`: nueva funcionalidad retrocompatible.
    - `patch`: bugfixes o ajustes menores.
    - `major`: cambios incompatibles (formato de datos/cifrado, SQLite o API).
    - Sin bump si la PR solo toca docs, tests o CI. (Si hay duda entre niveles, pregunta antes.)
  - Para aplicar el bump: actualiza `package.json`, ejecuta `npm run sync:version` y valida con `npm run check`.

## Reglas de UI y Superficies

- Consulta [ui-catalog.json](ui-catalog.json) antes de crear o modificar pantallas, modales o flujos, y valida cambios con `npm run ui:check`.
- **Flujos guiados multipaso**: usa `window.KhoraUI.renderTypeformShell({ ..., stepHtml, footerHtml })` (pasando `footerHtml` fuera del stage animado) junto con `window.app.setFlowImmersive(true, { onExit, label })` (no modales ad-hoc), y usa `.act-step-question` (o `.act-step-title`) en los encabezados de cada paso.
- **Tipografía editorial (`--font-serif`)**: todo encabezado principal de pantalla, tarjeta, modal o paso typeform debe usar `var(--font-serif)` (`font-weight: 500`) dentro de `/* Editorial Serif Hierarchy */` en `public/css/surfaces.css` (nunca heredar `--font-sans` ni pisar el peso con `font-weight` inline).
- **Separadores en listas editoriales**: los divisores (`1px solid var(--border-subtle)`) van solo *entre* elementos, nunca por encima del primero ni por debajo del último (`:first-child { border-top: none }` o `:last-child { border-bottom: none }`, sin bordes exteriores en el contenedor de la lista).
- **Pestañas internas (`.internal-tabs-bar`)**: van siempre en una única línea con scroll horizontal (`flex-wrap: nowrap; overflow-x: auto`), nunca con `flex-wrap: wrap` para que el subrayado activo no quede partido entre filas.
- **Cajas y temas (`editorial`, `lino` y `Subrayado`/`Relleno`)**: usa exclusivamente tokens definidos en `public/css/styles.css` (`--bg-surface`, `--bg-surface-elevated`, `--border-subtle`, `--border-focus`, `--sage-500`, `--text-primary`, `--text-muted`), envuelve los `:hover` de tarjetas en `@media (hover: hover)`, añade siempre reglas explícitas para `[data-surface="lino"]` en contenedores nuevos y adapta botones/chips a `[data-buttons="editorial"]` (*Relleno*) vs *Subrayado* por defecto.
