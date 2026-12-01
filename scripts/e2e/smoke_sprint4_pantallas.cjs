// Smoke E2E de las pantallas del Sprint 4 con Chrome real: formulario "Nuevo canal" (HU050), cuenta regresiva de
// un ítem en espera (HU024) y las cuatro pantallas de reportes (HU028, HU029, HU035, HU036) con su botón de Excel.
const path = require('path');
const FRONT = path.resolve(__dirname, '../../frontend');
const puppeteer = require(path.join(FRONT, 'node_modules/puppeteer-core'));
const { sleep, http, login, loginCompleto, despacharItems, borrarCanalesDePrueba } = require('./lib.cjs');

const BASE = 'http://localhost:5173';
const OUT = process.env.E2E_OUT || require('os').tmpdir();

async function esperar(page, fn, arg, ms = 5000) {
  try {
    await page.waitForFunction(fn, { timeout: ms, polling: 100 }, arg);
    return true;
  } catch {
    return false;
  }
}

(async () => {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push(ok);
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  };
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  });
  const errors = [];
  const creados = [];
  let canalCreado = null;
  const admin = await loginCompleto('login-admin', { username: 'admin', password: 'admin123' });

  try {
    const mozo = await login('login-pin', { username: 'angie', pin: '1234' });
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' });
    await page.evaluate((t, u) => { localStorage.setItem('kds_token', t); localStorage.setItem('kds_user', JSON.stringify(u)); }, admin.token, admin.user);

    // ---------------- HU050: formulario "Nuevo canal"
    await page.goto(`${BASE}/admin/canales`, { waitUntil: 'networkidle0' });
    await page.$eval('[data-nuevo-canal]', (b) => b.click());
    check('HU050 el botón "Nuevo canal" abre el formulario', await esperar(page, () => !!document.querySelector('[data-form-nuevo-canal]')));
    const escribir = async (sel, texto) => {
      await page.$eval(sel, (el) => { el.focus(); el.select(); });
      await page.keyboard.press('Backspace');
      await page.type(sel, texto);
    };
    const guardarDeshabilitado = () => page.$eval('[data-form-nuevo-canal] button[type="submit"]', (b) => b.disabled);
    check('HU050 Esc.2 con el formulario vacío no se puede crear', await guardarDeshabilitado());
    const sufijo = String(Date.now()).slice(-6);
    await escribir('[data-nuevo-nombre]', `Canal UI ${sufijo}`);
    await escribir('[data-nuevo-codigo]', `UI_${sufijo}`);
    check('HU050 Esc.2 sin SLA el formulario indica el campo faltante', (await page.$eval('[data-problema-formulario]', (p) => p.innerText).catch(() => '')).includes('SLA'));
    await escribir('[data-nuevo-sla]', '22');
    // Esc. 4: un color igual al de otro canal activo se advierte y bloquea el alta
    const otro = (await http('GET', '/canales', mozo)).data.find((c) => c.color);
    await escribir('[data-nuevo-color]', otro.color);
    check('HU050 Esc.4 un color igual al de otro canal advierte y bloquea el alta', await esperar(page, () => !!document.querySelector('[data-problema-color]')) && await guardarDeshabilitado());
    // Un color libre: se prueba con varios hasta que la pantalla no advierta
    let libre = false;
    for (const c of ['#7e22ce', '#0e7490', '#be185d', '#4d7c0f', '#92400e', '#334155', '#1e3a8a', '#0f766e', '#a21caf']) {
      await escribir('[data-nuevo-color]', c);
      await sleep(250); // React vuelve a dibujar el aviso de color
      if (!(await page.$('[data-problema-color]'))) { libre = true; break; }
    }
    const aviso = await page.evaluate(() => [...document.querySelectorAll('[data-problema-color],[data-problema-formulario]')].map((e) => e.innerText).join(' | '));
    check('HU050 con un color distinguible el formulario permite crear', libre && !(await guardarDeshabilitado()), `${aviso} | color=${await page.$eval('[data-nuevo-color]', (i) => i.value)}`);
    await page.screenshot({ path: path.join(OUT, 'nuevo-canal.png') });
    await page.$eval('[data-form-nuevo-canal] button[type="submit"]', (b) => b.click());
    check('HU050 Esc.1 el canal creado aparece en la pantalla sin recargar', await esperar(page, (c) => !!document.querySelector(`[data-canal-config="${c}"]`), `UI_${sufijo}`));
    canalCreado = (await http('GET', '/canales/todos', admin.token)).data.find((c) => c.codigo === `UI_${sufijo}`);
    check('HU050 Esc.1 el servidor lo guarda activo', canalCreado?.activo === true);

    // ---------------- HU024: cuenta regresiva en la estación
    const estaciones = (await http('GET', '/estaciones', admin.token)).data;
    const platos = (await http('GET', '/platos', mozo)).data.filter((p) => p.disponible && p.activo);
    const ordenados = [...platos].sort((a, b) => a.tiempoEstandarMinutos - b.tiempoEstandarMinutos);
    const rapido = ordenados[0];
    const lento = ordenados[ordenados.length - 1];
    const llevar = (await http('GET', '/canales', mozo)).data.find((c) => c.codigo === 'PARA_LLEVAR').id;
    const pedido = await http('POST', '/pedidos', mozo, { canalId: llevar, clienteNombre: 'Prueba UI', clienteTelefono: '955555555', items: [{ platoId: rapido.id, cantidad: 1 }, { platoId: lento.id, cantidad: 1 }] });
    creados.push(...pedido.data.items);
    const itRapido = pedido.data.items.find((i) => i.platoId === rapido.id);
    const est = estaciones.find((e) => e.id === itRapido.estacionId);
    const cocinero = await loginCompleto('login-pin', { username: 'cocinero1', pin: '5678', estacionId: est.id });
    const ctx = await browser.createBrowserContext();
    const pc = await ctx.newPage();
    await pc.setViewport({ width: 1280, height: 900 });
    pc.on('pageerror', (e) => errors.push(e.message));
    await pc.goto(`${BASE}/login`, { waitUntil: 'networkidle0' });
    await pc.evaluate((t, u) => { localStorage.setItem('kds_token', t); localStorage.setItem('kds_user', JSON.stringify(u)); }, cocinero.token, cocinero.user);
    await pc.goto(`${BASE}/cocina`, { waitUntil: 'networkidle0' });
    check('HU024 Esc.5 el ítem en espera muestra su cuenta regresiva', await esperar(pc, (id) => !!document.querySelector(`[data-item="${id}"] [data-cuenta-regresiva], [data-cuenta-regresiva]`), itRapido.id, 8000));
    const texto1 = await pc.$eval('[data-cuenta-regresiva]', (p) => p.innerText).catch(() => '');
    await new Promise((r) => setTimeout(r, 2200));
    const texto2 = await pc.$eval('[data-cuenta-regresiva]', (p) => p.innerText).catch(() => '');
    check('HU024 Esc.5 la cuenta regresiva baja sola cada segundo', texto1 !== '' && texto1 !== texto2, `${texto1} -> ${texto2}`);
    await pc.screenshot({ path: path.join(OUT, 'cuenta-regresiva.png') });

    // ---------------- Reportes: las cuatro pantallas
    const hoy = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    for (const [ruta, titulo] of [['despacho', 'Despacho por canal'], ['preparacion', 'Preparación por plato'], ['franjas', 'Pedidos por franja'], ['anulaciones', 'Anulaciones y mermas']]) {
      await page.goto(`${BASE}/admin/reportes/${ruta}`, { waitUntil: 'networkidle0' });
      const cargo = await esperar(page, () => !!document.querySelector('[data-tabla-reporte], [data-sin-datos]'), null, 8000);
      check(`Reporte ${ruta}: la pantalla carga con su tabla o el aviso de sin datos`, cargo && (await page.evaluate((t) => document.body.innerText.includes(t), titulo)));
      const conDatos = !!(await page.$('[data-tabla-reporte]'));
      if (conDatos) check(`Reporte ${ruta}: muestra su gráfico`, !!(await page.$('[data-grafico-reporte] svg')));
      check(`Reporte ${ruta}: tiene el botón Exportar a Excel`, !!(await page.$('[data-exportar-excel]')));
      if (ruta === 'despacho') {
        // Esc. de rango inválido: el aviso aparece y no se consulta
        await page.evaluate((v) => {
          const el = document.querySelector('[data-filtro-desde]');
          const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true }));
        }, '2999-01-01');
        check('Reporte despacho: un inicio posterior al fin muestra el aviso', await esperar(page, () => !!document.querySelector('[data-rango-invalido]')));
      }
      if (ruta === 'franjas') {
        const filas = await page.$$eval('[data-franja]', (f) => f.length).catch(() => 0);
        check('Reporte franjas: lista las 48 franjas', filas === 48 || !!(await page.$('[data-sin-datos]')), String(filas));
      }
    }
    // Menú Reportes de la barra
    await page.goto(`${BASE}/admin/canales`, { waitUntil: 'networkidle0' });
    await page.$eval('[data-menu-reportes]', (b) => b.click());
    check('El menú "Reportes" de la barra lista los cuatro reportes', (await page.$$eval('[role="menuitem"]', (m) => m.length)) === 4);
    check('Sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  } catch (e) {
    check('Ejecución sin excepciones', false, e.message);
  } finally {
    await browser.close();
    if (canalCreado) await http('PATCH', `/canales/${canalCreado.id}/estado`, admin.token, { activo: false });
    borrarCanalesDePrueba(['UI_']);
    try { await despacharItems(creados); } catch { /* limpieza best-effort */ }
    process.exit(results.every(Boolean) ? 0 : 1);
  }
})();
