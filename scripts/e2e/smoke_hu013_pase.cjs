// Smoke E2E D9, HU026 y HU027: pantalla de pase con todos los ítems del pedido, completitud y despacho en tiempo real
const path = require('path');
const FRONT = path.resolve(__dirname, '../../frontend');
const puppeteer = require(path.join(FRONT, 'node_modules/puppeteer-core'));
const { sleep, http, login, loginCompleto, vaciarCola, despacharItems } = require('./lib.cjs');

const BASE = 'http://localhost:5173';
const OUT = process.env.E2E_OUT || require('os').tmpdir();

async function esperar(page, fn, arg, ms = 3000) {
  try {
    await page.waitForFunction(fn, { timeout: ms, polling: 100 }, arg);
    return true;
  } catch {
    return false;
  }
}

// HU024: un ítem puede nacer En espera; se parte del estado que trae y se confirma el inicio anticipado
const listo = (token, item) => http('PATCH', `/items/${item.id}/estado`, token, { estadoActual: item.estadoItem, estadoDestino: 'EN_PREPARACION', inicioAnticipado: true })
  .then(() => http('PATCH', `/items/${item.id}/estado`, token, { estadoActual: 'EN_PREPARACION', estadoDestino: 'LISTO' }));

(async () => {
  const results = [];
  const check = (name, ok, detail = '') => results.push({ name, ok, detail });
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
  });
  const errors = [];

  try {
    const mozo = await login('login-pin', { username: 'angie', pin: '1234' });
    const estaciones = (await http('GET', '/estaciones', mozo)).data;
    const id = (codigo) => estaciones.find((e) => e.codigo === codigo).id;
    const platos = (await http('GET', '/platos', mozo)).data.filter((p) => p.disponible);
    const platoDe = (codigo, n = 0) => platos.filter((p) => p.estacionId === id(codigo))[n];
    const cocFrios = await login('login-pin', { username: 'cocinero1', pin: '5678', estacionId: id('FRIOS') });
    const cocPlancha = await login('login-pin', { username: 'cocinero1', pin: '5678', estacionId: id('PLANCHA') });
    const expedidor = await login('login-pin', { username: 'expedidor1', pin: '9012' });

    // Punto de partida limpio: sin pendientes en Fríos/Plancha y nada listo en el pase
    await vaciarCola(id('FRIOS'), cocFrios);
    await vaciarCola(id('PLANCHA'), cocPlancha);
    // Las pruebas anteriores pueden dejar pedidos a medias en el pase: se llevan a Listo y se despachan completos
    for (const p of (await http('GET', '/pase', expedidor)).data) {
      await despacharItems(p.items.map((i) => ({ id: i.id, estadoItem: i.estado, estacionId: i.estacionId })));
      await http('POST', `/pedidos/${p.pedidoId}/despacho`, expedidor);
    }
    check('D9 solo expedidor y admin consultan el pase (cocinero 403)', (await http('GET', '/pase', cocFrios)).status === 403);

    // --- El expedidor entra con su PIN y llega al pase
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 860 });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'networkidle0' });
    for (const d of '9012') {
      await page.evaluate((digito) => Array.from(document.querySelectorAll('button')).find((x) => x.textContent.trim() === digito)?.click(), d);
    }
    check('Login por PIN del expedidor redirige a /pase', await esperar(page, () => location.pathname === '/pase', null, 5000), page.url());
    check('D7 el pase se conecta en tiempo real', await esperar(page, () => document.body.innerText.toUpperCase().includes('EN VIVO'), null, 5000));
    check('Sin pedidos listos muestra "Sin pedidos por despachar"', await esperar(page, () => document.body.innerText.includes('Sin pedidos por despachar')));

    // --- Pedido de dos estaciones: el ítem de Fríos queda listo primero
    const pedido = await http('POST', '/pedidos', mozo, { canalId: 3, items: [{ platoId: platoDe('FRIOS').id, cantidad: 1 }, { platoId: platoDe('PLANCHA').id, cantidad: 2 }] });
    const codigo = pedido.data.codigoCorrelativo;
    const itFrios = pedido.data.items.find((i) => i.estacionId === id('FRIOS'));
    const itPlancha = pedido.data.items.find((i) => i.estacionId === id('PLANCHA'));
    await listo(cocFrios, itFrios);
    const aparece = await esperar(page, (c) => !!document.querySelector(`article[data-pedido="${c}"]`), codigo);
    check('D9 el pedido con un ítem Listo aparece en el pase sin recargar', aparece);
    const estado1 = await page.$eval(`article[data-pedido="${codigo}"] [data-completitud]`, (p) => p.innerText).catch(() => '');
    check('HU027 Esc.1 indica cuántos ítems están listos y cuántos faltan', estado1.includes('1 de 2 listos') && estado1.includes('faltan 1'), estado1);
    check('HU027 Esc.1 muestra todos los ítems del pedido, resaltando el que falta', await page.evaluate((c, listoId, faltaId) => document.querySelector(`article[data-pedido="${c}"] li[data-item="${listoId}"]`)?.dataset.listo === 'true' && document.querySelector(`article[data-pedido="${c}"] li[data-item="${faltaId}"]`)?.dataset.listo === 'false', codigo, itFrios.id, itPlancha.id));
    check('HU027 Esc.3 el pedido incompleto no se puede despachar (botón deshabilitado)', await page.$eval(`[data-despachar-pedido="${pedido.data.id}"]`, (b) => b.disabled).catch(() => false));
    await listo(cocPlancha, itPlancha);
    check('HU026 Esc.6 al quedar todo listo el pedido figura completo sin recargar', await esperar(page, (c) => document.querySelector(`article[data-pedido="${c}"] [data-completitud]`)?.innerText.includes('Pedido completo') && document.querySelectorAll(`article[data-pedido="${c}"] li`).length === 2, codigo));
    await page.screenshot({ path: path.join(OUT, 'pase.png') });

    // --- Confirmar el despacho del pedido completo (Esc. 2 y 4)
    await page.$eval(`[data-despachar-pedido="${pedido.data.id}"]`, (b) => b.click());
    check('HU027 Esc.2 pide confirmar el despacho', await esperar(page, () => !!document.querySelector('[data-confirmar-despacho]')));
    await page.$eval('[data-confirmar-despacho]', (b) => b.click());
    check('HU027 Esc.4 al confirmar el pedido sale del pase', await esperar(page, (c) => !document.querySelector(`article[data-pedido="${c}"]`), codigo));
    await sleep(300);
    const despachado = (await http('GET', `/pedidos/${pedido.data.id}`, mozo)).data;
    check('HU013 el pedido queda Despachado con su hora de despacho', despachado.estado === 'DESPACHADO' && !!despachado.fechaDespacho, despachado.estado);
    check('HU027 Esc.4 todos sus ítems quedan Despachados', despachado.items.every((i) => i.estadoItem === 'DESPACHADO'));

    // --- Dos ítems de Fríos listos: el pedido se despacha de una vez
    const otro = await http('POST', '/pedidos', mozo, { canalId: 3, items: [{ platoId: platoDe('FRIOS').id, cantidad: 1 }, { platoId: platoDe('FRIOS', 1).id, cantidad: 1 }] });
    for (const item of otro.data.items) await listo(cocFrios, item);
    await esperar(page, (c) => document.querySelectorAll(`article[data-pedido="${c}"] li`).length === 2 && document.querySelector(`article[data-pedido="${c}"] [data-completitud]`)?.innerText.includes('Pedido completo'), otro.data.codigoCorrelativo);
    await page.$eval(`[data-despachar-pedido="${otro.data.id}"]`, (b) => b.click());
    await esperar(page, () => !!document.querySelector('[data-confirmar-despacho]'));
    await page.$eval('[data-confirmar-despacho]', (b) => b.click());
    check('Confirmar despacha todo el pedido y sale del pase', await esperar(page, (c) => !document.querySelector(`article[data-pedido="${c}"]`), otro.data.codigoCorrelativo));
    await sleep(300);
    check('El servidor registra ambos ítems despachados', (await http('GET', `/pedidos/${otro.data.id}`, mozo)).data.items.every((i) => i.estadoItem === 'DESPACHADO'));

    // --- RBAC: el cocinero que abre /pase vuelve a su pantalla
    const coc = await loginCompleto('login-pin', { username: 'cocinero1', pin: '5678', estacionId: id('FRIOS') });
    const ctx = await browser.createBrowserContext();
    const pCoc = await ctx.newPage();
    await pCoc.goto(`${BASE}/login`, { waitUntil: 'networkidle0' });
    await pCoc.evaluate((t, u) => { localStorage.setItem('kds_token', t); localStorage.setItem('kds_user', JSON.stringify(u)); }, coc.token, coc.user);
    await pCoc.goto(`${BASE}/pase`, { waitUntil: 'networkidle0' });
    check('HU002 el cocinero que abre /pase vuelve a /cocina', await esperar(pCoc, () => location.pathname === '/cocina'), pCoc.url());
    check('Sin errores de JavaScript', errors.length === 0, errors.join(' | '));
  } catch (e) {
    check('Ejecución sin excepciones', false, e.message);
  } finally {
    await browser.close();
    for (const r of results) console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${r.name}${r.detail ? ` (${r.detail})` : ''}`);
    process.exit(results.every((r) => r.ok) ? 0 : 1);
  }
})();
