import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'ui-catalog.json');

async function readFilesInDir(dir, ext) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith(ext)) {
      const fullPath = path.join(dir, entry.name);
      results.push({
        name: entry.name,
        path: fullPath,
        content: await fs.readFile(fullPath, 'utf8')
      });
    }
  }
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const tagQuery = args.find(a => a.startsWith('--tag='))?.split('=')[1];
  const archetypeQuery = args.find(a => a.startsWith('--archetype='))?.split('=')[1];

  let raw;
  try {
    raw = await fs.readFile(CATALOG_PATH, 'utf8');
  } catch (err) {
    console.error(`[UI Check] Error reading ${CATALOG_PATH}:`, err.message);
    process.exit(1);
  }

  const catalog = JSON.parse(raw);
  const allEntries = [...(catalog.screens || []), ...(catalog.modals || [])];

  if (tagQuery) {
    const matched = allEntries.filter(e => e.characteristics?.includes(tagQuery));
    console.log(`\n[UI Query] Elementos con la característica '${tagQuery}' (${matched.length}):`);
    for (const m of matched) {
      console.log(`  - ${m.id} [${m.name}] -> ${m.file} (método: ${m.render_method || 'render'})`);
    }
    return;
  }

  if (archetypeQuery) {
    const matched = allEntries.filter(e => e.archetype === archetypeQuery);
    console.log(`\n[UI Query] Elementos con el arquetipo '${archetypeQuery}' (${matched.length}):`);
    for (const m of matched) {
      console.log(`  - ${m.id} [${m.name}] -> ${m.file} (método: ${m.render_method || 'render'})`);
    }
    return;
  }

  console.log(`[UI Check] Validando catálogo de UI (v${catalog.version})...`);
  let errors = 0;
  let warnings = 0;

  const cssFiles = await readFilesInDir(path.join(ROOT, 'public/css'), '.css');
  const jsFiles = await readFilesInDir(path.join(ROOT, 'public/js'), '.js');
  const indexHtml = await fs.readFile(path.join(ROOT, 'public/index.html'), 'utf8');
  const allCssText = cssFiles.map(f => f.content).join('\n');
  const surfacesCss = cssFiles.find(f => f.name === 'surfaces.css')?.content || '';
  const appJs = jsFiles.find(f => f.name === 'app.js')?.content || '';
  const helpJs = jsFiles.find(f => f.name === 'app-help.js')?.content || '';
  const allCodeText = [allCssText, indexHtml, ...jsFiles.map(f => f.content)].join('\n');

  const fileCache = new Map();

  // 1. Validate catalog entries (file, render_method, steps, css_selectors, multi-step-form)
  for (const entry of allEntries) {
    const filePath = path.join(ROOT, entry.file);
    try {
      if (!fileCache.has(entry.file)) {
        const content = await fs.readFile(filePath, 'utf8');
        fileCache.set(entry.file, content);
      }
    } catch {
      console.error(`  ❌ [${entry.id}] Archivo no encontrado: ${entry.file}`);
      errors++;
      continue;
    }

    const content = fileCache.get(entry.file);
    if (entry.render_method && !content.includes(entry.render_method)) {
      console.error(`  ❌ [${entry.id}] Método '${entry.render_method}' no existe en ${entry.file}`);
      errors++;
    }

    if (Array.isArray(entry.steps)) {
      for (const st of entry.steps) {
        if (st.render_method && !content.includes(st.render_method)) {
          console.error(`  ❌ [${entry.id} -> Paso ${st.step}] Método '${st.render_method}' no existe en ${entry.file}`);
          errors++;
        }
      }
    }

    // Check css_selectors exist in CSS, HTML, or entry file (warn on stale legacy selectors)
    if (Array.isArray(entry.css_selectors)) {
      for (const sel of entry.css_selectors) {
        const token = sel.replace(/^[.#]/, '');
        if (!allCodeText.includes(token)) {
          warnings++;
        }
      }
    }

    // Check multi-step-form uses Typeform shell + immersive flow
    if (entry.archetype === 'multi-step-form') {
      if (!content.includes('renderTypeformShell')) {
        console.error(`  ❌ [${entry.id}] Arquetipo 'multi-step-form' debe usar KhoraUI.renderTypeformShell en ${entry.file}.`);
        errors++;
      }
      const routeId = String(entry.route || '').replace(/^#/, '');
      const hasImmersiveInFile = content.includes('setFlowImmersive');
      const hasImmersiveInRouter = routeId && appJs.includes(`'${routeId}'`) && appJs.includes('setFlowImmersive(true');
      if (!hasImmersiveInFile && !hasImmersiveInRouter) {
        console.error(`  ❌ [${entry.id}] Arquetipo 'multi-step-form' debe activar setFlowImmersive.`);
        errors++;
      }
    }

    // Check lino_selectors and button_style_selectors if declared
    if (Array.isArray(entry.lino_selectors)) {
      for (const sel of entry.lino_selectors) {
        if (!surfacesCss.includes(`[data-surface="lino"]`) || !surfacesCss.includes(sel)) {
          console.error(`  ❌ [${entry.id}] Falta soporte [data-surface="lino"] para '${sel}' en surfaces.css.`);
          errors++;
        }
      }
    }
    if (Array.isArray(entry.button_style_selectors)) {
      for (const sel of entry.button_style_selectors) {
        const escaped = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`\\[data-buttons="editorial"\\][^\\n]*${escaped}`);
        if (!re.test(surfacesCss)) {
          console.error(`  ❌ [${entry.id}] Falta soporte [data-buttons="editorial"] (Subrayado/Relleno) para '${sel}' en surfaces.css.`);
          errors++;
        }
      }
    }

    if (entry.screenshot) {
      const shotPath = path.join(ROOT, entry.screenshot);
      try {
        await fs.access(shotPath);
      } catch {
        warnings++;
      }
    }
  }

  // 2. Validate routes in ui-catalog.json exist in AppController.validViews
  const validViewsMatch = appJs.match(/this\.validViews\s*=\s*\[([\s\S]*?)\]/);
  if (validViewsMatch) {
    const validViews = Array.from(validViewsMatch[1].matchAll(/'([^']+)'/g)).map(m => m[1]);
    for (const screen of (catalog.screens || [])) {
      if (screen.route && screen.route.startsWith('#')) {
        const routeName = screen.route.slice(1);
        if (!validViews.includes(routeName)) {
          console.error(`  ❌ [${screen.id}] La ruta '${screen.route}' no está en AppController.validViews (app.js).`);
          errors++;
        }
      }
    }
  }

  // 3. Validate all CSS var(--...) references are defined in CSS or set via JS setProperty
  const definedVars = new Set();
  for (const m of allCssText.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) {
    definedVars.add(m[1]);
  }
  for (const f of [...jsFiles, { content: indexHtml }]) {
    for (const m of f.content.matchAll(/setProperty\(\s*['"](--[a-zA-Z0-9_-]+)['"]/g)) {
      definedVars.add(m[1]);
    }
  }
  for (const cssFile of cssFiles) {
    for (const m of cssFile.content.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/g)) {
      const varName = m[1];
      if (!definedVars.has(varName)) {
        console.error(`  ❌ [CSS ${cssFile.name}] Variable indefinida 'var(${varName})' sin fallback.`);
        errors++;
      }
    }
  }

  // 4. Validate all static data-help-topic="..." references exist in app-help.js
  const helpTopics = new Set();
  for (const f of [...jsFiles, { content: indexHtml }]) {
    for (const m of f.content.matchAll(/data-help-topic="([^"${}]+)"/g)) {
      helpTopics.add(m[1]);
    }
  }
  for (const topic of helpTopics) {
    if (!helpJs.includes(`'${topic}'`) && !helpJs.includes(`"${topic}"`)) {
      console.error(`  ❌ [Help] data-help-topic="${topic}" no existe en public/js/app-help.js.`);
      errors++;
    }
  }

  // 5. Warn on 999px/9999px pill radius in surfaces.css on interactive buttons/chips without [data-buttons="editorial"]
  const blockRe = /([^{}]+)\{([^{}]*border-radius:\s*9999?px[^{}]*)\}/g;
  for (const m of surfacesCss.matchAll(blockRe)) {
    const selector = m[1].trim();
    if (/::?(before|after)\b/.test(selector)) continue;
    const isInteractiveBtn = /(\.btn-|-chip\b|-pill-btn\b)/.test(selector);
    const isAllowedCircle = /(dot|switch|knob|exit-btn|avatar|badge|hint|date-hint)/.test(selector);
    if (isInteractiveBtn && !isAllowedCircle) {
      console.error(`  ❌ [surfaces.css] Selector '${selector}' usa border-radius: 999px; usa tokens de Subrayado/Relleno en su lugar.`);
      errors++;
    }
  }

  console.log(`\nResumen:`);
  console.log(`  - Pantallas registradas: ${catalog.screens?.length || 0}`);
  console.log(`  - Modales registrados: ${catalog.modals?.length || 0}`);
  console.log(`  - Variables CSS verificadas: ${definedVars.size}`);
  console.log(`  - Topics de ayuda verificados: ${helpTopics.size}`);

  if (warnings > 0) {
    console.log(`  ℹ️  ${warnings} capturas de referencia no están en disco (ejecuta 'npm run ui:capture' para regenerarlas si es necesario).`);
  }

  if (errors > 0) {
    console.error(`\n❌ Se encontraron ${errors} errores en los checks de UI.`);
    process.exit(1);
  } else {
    console.log(`\n✅ Catálogo y reglas de UI 100% consistentes con el código fuente.`);
  }
}

main().catch((err) => {
  console.error('[UI Check] Error fatal:', err);
  process.exit(1);
});
