// Evidencias del Sprint 4: recorre cada flujo nuevo en la pantalla real (Chrome) y contra la API, verifica cada
// criterio de aceptación y guarda una captura por criterio en docs/evidencias-sprint4/, con un índice en README.md.
// Cubre HU050 (crear canales), HU024 (hora de disparo), HU026 y HU027 (pase y despacho) y los reportes HU028,
// HU029, HU035 y HU036 con su Excel.
//
// Requisitos: stack levantado y `pnpm dev` (ver scripts/e2e/README.md). Usa una base vacía para que las capturas
// muestren solo estos datos. Para que los reportes tengan historia (varios días, minutos de preparación y de
// despacho), los pedidos de la sección de reportes se crean por la API real, se llevan por cocina y se despachan, y
// después se desplazan sus horas en la base local (el historial es inmutable por la API, así que se desactiva su
// trigger solo durante ese ajuste). Los pedidos de HU050, HU024 y HU026/027 conservan sus horas reales.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const FRONT = path.resolve(__dirname, '../../frontend');
const puppeteer = require(path.join(FRONT, 'node_modules/puppeteer-core'));
const { API, sleep, http, login, loginCompleto, crearMozo, asegurarClaveAdmin } = require('./lib.cjs');

const BASE = 'http://localhost:5173';
const OUT = process.env.EVID_DIR || path.resolve(__dirname, '../../docs/evidencias-sprint4');
fs.mkdirSync(OUT, { recursive: true });

// ------------------------------------------------------------------ registro de resultados
const indice = []; // { seccion, criterio, ok, archivos, detalle }
const reg = (seccion, criterio, ok, archivos = [], detalle = '') => {
  indice.push({ seccion, criterio, ok: !!ok, archivos, detalle });
  console.log(`${ok ? 'OK  ' : 'FAIL'} [${seccion}] ${criterio}${detalle ? ` (${detalle})` : ''}`);
};

let browser;
const foto = async (page, nombre, { selector, completa = false, recorte } = {}) => {
  const archivo = `${nombre}.png`;
  await sleep(350); // deja terminar las animaciones
  // Los gráficos de Recharts animan sus barras ~1,5 s al aparecer. Una captura de página completa cambia el tamaño
  // de la ventana y reinicia esa animación justo al fotografiar, así que primero se ajusta la altura de la ventana,
  // se espera a que el gráfico termine de dibujarse y luego se captura sin volver a redimensionar.
  const hayGrafico = !!(await page.$('[data-grafico-reporte] .recharts-surface'));
  let vistaOriginal = null;
  if (completa && hayGrafico) {
    vistaOriginal = page.viewport();
    const alto = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewport({ ...vistaOriginal, height: Math.min(alto, 4000) });
    completa = false;
  }
  if (hayGrafico) await sleep(2300);
  if (selector) {
    const el = await page.$(selector);
    if (el) {
      await el.screenshot({ path: path.join(OUT, archivo) });
      return archivo;
    }
  }
  await page.screenshot({ path: path.join(OUT, archivo), fullPage: completa, ...(recorte ? { clip: recorte } : {}) });
  if (vistaOriginal) await page.setViewport(vistaOriginal);
  return archivo;
};

// Panel con el resultado de las comprobaciones de lógica (respuestas reales de la API o de la base)
const escapar = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const panel = async (nombre, titulo, filas) => {
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 400 });
  const html = `<html><body style="margin:0;background:#faf8ff;font-family:Inter,system-ui,sans-serif;color:#131b2e">
    <div id="p" style="width:1060px;padding:22px 28px;box-sizing:border-box">
      <div style="font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#434655">Comprobación de lógica · datos reales de la API y la base</div>
      <div style="font-size:20px;font-weight:800;margin:4px 0 14px">${escapar(titulo)}</div>
      ${filas.map((f) => `<div style="display:flex;gap:12px;padding:9px 12px;margin-bottom:6px;border-radius:10px;border:1px solid ${f.ok ? '#6cf8bb' : '#ffdad6'};background:${f.ok ? '#f0fff8' : '#fff5f4'}">
        <div style="font-weight:800;color:${f.ok ? '#006c49' : '#ba1a1a'};width:20px">${f.ok ? '✔' : '✘'}</div>
        <div style="flex:1"><div style="font-weight:700;font-size:14px">${escapar(f.texto)}</div>
        ${f.dato ? `<div style="font-family:ui-monospace,monospace;font-size:12px;color:#434655;margin-top:3px;white-space:pre-wrap">${escapar(f.dato)}</div>` : ''}</div></div>`).join('')}
    </div></body></html>`;
  await page.setContent(html);
  const el = await page.$('#p');
  await el.screenshot({ path: path.join(OUT, `${nombre}.png`) });
  await page.close();
  return `${nombre}.png`;
};

// ------------------------------------------------------------------ utilidades de sesión y base
const sql = (consulta) => execFileSync('docker', ['exec', 'kds-postgres', 'psql', '-U', 'kds_user', '-d', 'kds_db', '-qtAc', consulta], { encoding: 'utf8' }).trim();

const abrir = async (ruta, sesion, vista = { width: 1440, height: 900 }) => {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport(vista);
  page.on('pageerror', (e) => console.log(`  [error de página] ${e.message}`));
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' });
  await page.evaluate((t, u) => { localStorage.clear(); localStorage.setItem('kds_token', t); localStorage.setItem('kds_user', JSON.stringify(u)); }, sesion.token, sesion.user);
  await page.goto(`${BASE}${ruta}`, { waitUntil: 'networkidle0' });
  return page;
};

const esperar = async (page, fn, arg, ms = 6000) => {
  try { await page.waitForFunction(fn, { timeout: ms, polling: 100 }, arg); return true; } catch { return false; }
};
const escribir = async (page, sel, texto) => {
  await page.$eval(sel, (el) => { el.focus(); el.select(); });
  await page.keyboard.press('Backspace');
  if (texto) await page.type(sel, texto);
};
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

(async () => {
  browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
    args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
  });
  const sufijo = String(Date.now()).slice(-6);

  // ---------------------------------------------------------------- datos de referencia
  const admin = await loginCompleto('login-admin', { username: 'admin', password: 'admin123' });
  const A = admin.token;
  const mozoSes = await loginCompleto('login-pin', { username: 'angie', pin: '1234' });
  const mozo = mozoSes.token;
  const exp = await loginCompleto('login-pin', { username: 'expedidor1', pin: '9012' });
  const canales = (await http('GET', '/canales/todos', A)).data;
  const canal = (c) => canales.find((x) => x.codigo === c);
  const estaciones = (await http('GET', '/estaciones', A)).data;
  const est = (c) => estaciones.find((e) => e.codigo === c).id;
  const platos = (await http('GET', '/platos', mozo)).data;
  const plato = (n) => platos.find((p) => p.nombre.startsWith(n));
  const cocinero = {};
  for (const c of ['FRIOS', 'PLANCHA', 'CALIENTES', 'BEBIDAS']) {
    cocinero[c] = await loginCompleto('login-pin', { username: 'cocinero1', pin: '5678', estacionId: est(c) });
  }
  const cocDe = (item) => Object.values(cocinero).find((c) => c.user.estacionId === item.estacionId).token;
  const mover = (item, de, a, extra = {}) => http('PATCH', `/items/${item.id}/estado`, cocDe(item), { estadoActual: de, estadoDestino: a, inicioAnticipado: true, ...extra });
  const listo = async (item) => { await mover(item, item.estadoItem, 'EN_PREPARACION'); return mover(item, 'EN_PREPARACION', 'LISTO'); };
  const llevar = canal('PARA_LLEVAR').id;
  const cliente = { clienteNombre: 'Lucía Paredes', clienteTelefono: '955555555' };
  const pedido = async (token, cuerpo) => {
    const r = await http('POST', '/pedidos', token, cuerpo);
    if (r.status !== 201) throw new Error(`pedido ${r.status} ${r.data?.mensaje}`);
    return r.data;
  };

  // ================================================================ HU050 · crear canales
  console.log('\n=== HU050 Crear canales de venta ===');
  {
    const S = 'HU050';
    const page = await abrir('/admin/canales', admin);
    reg(S, 'Contexto: pantalla de canales con el botón "Nuevo canal"', !!(await page.$('[data-nuevo-canal]')), [await foto(page, '01-hu050-canales-lista')]);

    await page.$eval('[data-nuevo-canal]', (b) => b.click());
    await page.waitForSelector('[data-form-nuevo-canal]');
    const submit = '[data-form-nuevo-canal] button[type="submit"]';
    const bloqueado = () => page.$eval(submit, (b) => b.disabled);
    reg(S, 'Esc. 2 · con el formulario vacío no se puede crear el canal', await bloqueado(), [await foto(page, '02-hu050-esc2-formulario-vacio')]);

    await escribir(page, '[data-nuevo-nombre]', `Pedidos Ya ${sufijo}`);
    await escribir(page, '[data-nuevo-codigo]', `PEDIDOSYA_${sufijo}`);
    const faltaSla = await page.$eval('[data-problema-formulario]', (p) => p.innerText).catch(() => '');
    reg(S, 'Esc. 2 · sin SLA el formulario indica el campo que falta', /SLA/.test(faltaSla), [await foto(page, '03-hu050-esc2-sin-sla')], faltaSla);

    await escribir(page, '[data-nuevo-sla]', '25');
    const otroColor = canal('RAPPI').color;
    await escribir(page, '[data-nuevo-color]', otroColor);
    await sleep(300);
    const avisoColor = await page.$eval('[data-problema-color]', (p) => p.innerText).catch(() => '');
    reg(S, 'Esc. 4 · un color parecido al de otro canal advierte y bloquea el alta', /canal/i.test(avisoColor) && (await bloqueado()), [await foto(page, '04-hu050-esc4-color-igual-a-otro-canal')], avisoColor);

    await escribir(page, '[data-nuevo-color]', '#c2410c');
    await sleep(300);
    const avisoSemaforo = await page.$eval('[data-problema-color]', (p) => p.innerText).catch(() => '');
    reg(S, 'Esc. 4 · un color parecido al rojo del semáforo también se advierte', /sem[áa]foro/i.test(avisoSemaforo) && (await bloqueado()), [await foto(page, '05-hu050-esc4-color-parecido-al-semaforo')], avisoSemaforo);

    // Color libre
    let libre = null;
    for (const c of ['#7e22ce', '#be185d', '#4d7c0f', '#92400e', '#334155', '#1e3a8a', '#0f766e', '#a21caf']) {
      await escribir(page, '[data-nuevo-color]', c);
      await sleep(250);
      if (!(await page.$('[data-problema-color]'))) { libre = c; break; }
    }
    reg(S, 'Esc. 4 · con un color que se distingue el formulario permite crear', !!libre && !(await bloqueado()), [await foto(page, '06-hu050-esc4-color-valido-vista-previa')], `color ${libre}`);

    // Esc. 3: nombre repetido (mayúsculas distintas)
    await escribir(page, '[data-nuevo-nombre]', 'DELIVERY PROPIO');
    await escribir(page, '[data-nuevo-codigo]', `OTRO_${sufijo}`);
    await page.$eval(submit, (b) => b.click());
    await esperar(page, () => !!document.querySelector('[role="dialog"] [role="alert"]'), null, 4000);
    const errNombre = await page.$eval('[role="dialog"] [role="alert"]', (p) => p.innerText).catch(() => '');
    reg(S, 'Esc. 3 · un nombre que ya existe (otra capitalización) se rechaza', /nombre/i.test(errNombre), [await foto(page, '07-hu050-esc3-nombre-duplicado')], errNombre);

    await escribir(page, '[data-nuevo-nombre]', `Pedidos Ya ${sufijo}`);
    await escribir(page, '[data-nuevo-codigo]', 'rappi');
    await page.$eval(submit, (b) => b.click());
    await sleep(900);
    const errCodigo = await page.$eval('[role="dialog"] [role="alert"]', (p) => p.innerText).catch(() => '');
    reg(S, 'Esc. 3 · un código que ya existe (otra capitalización) se rechaza', /c[óo]digo/i.test(errCodigo), [await foto(page, '08-hu050-esc3-codigo-duplicado')], errCodigo);

    // Esc. 1: alta válida
    const codigoNuevo = `PEDIDOSYA_${sufijo}`;
    await escribir(page, '[data-nuevo-codigo]', codigoNuevo);
    await page.$eval(submit, (b) => b.click());
    const aparece = await esperar(page, (c) => !!document.querySelector(`[data-canal-config="${c}"]`), codigoNuevo, 5000);
    await sleep(500);
    const creado = (await http('GET', '/canales/todos', A)).data.find((c) => c.codigo === codigoNuevo);
    reg(S, 'Esc. 1 · el canal se crea activo y aparece en la lista sin recargar (con su aviso de éxito)',
      aparece && creado?.activo === true && creado.slaObjetivoMinutos === 25, [await foto(page, '09-hu050-esc1-alta-exitosa')], JSON.stringify({ codigo: creado?.codigo, activo: creado?.activo, sla: creado?.slaObjetivoMinutos, umbral: creado?.umbralAmbarPorcentaje, color: creado?.color }));

    // Esc. 5: agregador
    await page.$eval('[data-nuevo-canal]', (b) => b.click());
    await page.waitForSelector('[data-form-nuevo-canal]');
    const codigoAgr = `GLOVO_${sufijo}`;
    await escribir(page, '[data-nuevo-nombre]', `Glovo ${sufijo}`);
    await escribir(page, '[data-nuevo-codigo]', codigoAgr);
    await escribir(page, '[data-nuevo-sla]', '35');
    let libre2 = null;
    for (const c of ['#be185d', '#4d7c0f', '#92400e', '#334155', '#1e3a8a', '#0f766e', '#a21caf']) {
      await escribir(page, '[data-nuevo-color]', c);
      await sleep(250);
      if (!(await page.$('[data-problema-color]'))) { libre2 = c; break; }
    }
    await page.$eval('[data-nuevo-agregador]', (c) => c.click());
    await sleep(200);
    reg(S, 'Esc. 5 · el formulario permite marcar el canal como agregador', await page.$eval('[data-nuevo-agregador]', (c) => c.checked), [await foto(page, '10-hu050-esc5-marcar-agregador')]);
    await page.$eval(submit, (b) => b.click());
    await esperar(page, (c) => !!document.querySelector(`[data-canal-config="${c}"]`), codigoAgr, 5000);
    const agr = (await http('GET', '/canales/todos', A)).data.find((c) => c.codigo === codigoAgr);
    reg(S, 'Esc. 5 · el agregador queda creado como canal externo', agr?.externo === true && agr.activo === true, [await foto(page, '11-hu050-esc5-agregador-creado')], `externo=${agr?.externo}`);

    // El comandero: el canal nuevo se ofrece, el agregador no
    const comandero = await abrir('/comandero', mozoSes);
    await esperar(comandero, () => !!document.querySelector('[data-canal]'), null, 6000);
    const ofrecidos = await comandero.$$eval('[data-canal]', (b) => b.map((x) => x.dataset.canal));
    reg(S, 'Esc. 1 y 5 · el comandero ofrece el canal nuevo y no ofrece el agregador', ofrecidos.includes(codigoNuevo) && !ofrecidos.includes(codigoAgr), [await foto(comandero, '12-hu050-comandero-destinos')], `destinos: ${ofrecidos.join(', ')}`);

    // Lógica
    const p1 = await http('POST', '/pedidos', mozo, { canalId: creado.id, ...cliente, items: [{ platoId: plato('Causa').id, cantidad: 1 }] });
    const p2 = await http('POST', '/pedidos', mozo, { canalId: agr.id, ...cliente, items: [{ platoId: plato('Causa').id, cantidad: 1 }] });
    const sinSla = await http('POST', '/canales', A, { nombre: 'X', codigo: 'XSLA', umbralAmbarPorcentaje: 70, color: '#334155', icono: 'storefront' });
    const sinUmbral = await http('POST', '/canales', A, { nombre: 'X', codigo: 'XUMB', slaObjetivoMinutos: 20, color: '#334155', icono: 'storefront' });
    const mozoNo = await http('POST', '/canales', mozo, { nombre: 'Y', codigo: 'YYY', slaObjetivoMinutos: 20, umbralAmbarPorcentaje: 70, color: '#334155', icono: 'storefront' });
    const archivo = await panel('13-hu050-logica-api', 'HU050 · reglas del servidor (POST /canales)', [
      { ok: p1.status === 201 && p1.data.canalCodigo === codigoNuevo, texto: 'Esc. 1 · el canal nuevo recibe pedidos', dato: `POST /pedidos en ${codigoNuevo} → ${p1.status} ${p1.data?.codigoCorrelativo ?? p1.data?.mensaje}` },
      { ok: sinSla.status === 400 && /SLA/.test(sinSla.data?.mensaje), texto: 'Esc. 2 · sin SLA el servidor rechaza e indica el campo', dato: `${sinSla.status} ${sinSla.data?.mensaje}` },
      { ok: sinUmbral.status === 400 && /umbral/i.test(sinUmbral.data?.mensaje), texto: 'Esc. 2 · sin umbral ámbar el servidor rechaza e indica el campo', dato: `${sinUmbral.status} ${sinUmbral.data?.mensaje}` },
      { ok: p2.status === 400 && /integración|expedidor/.test(p2.data?.mensaje), texto: 'Esc. 5 · el comandero no toma pedidos de un agregador', dato: `${p2.status} ${p2.data?.mensaje}` },
      { ok: mozoNo.status === 403, texto: 'Solo el administrador crea canales (el mozo recibe 403)', dato: `${mozoNo.status}` },
    ]);
    reg(S, 'Reglas del servidor: canal recibe pedidos, SLA y umbral obligatorios, agregador fuera del comandero, solo ADMIN',
      p1.status === 201 && sinSla.status === 400 && sinUmbral.status === 400 && p2.status === 400 && mozoNo.status === 403, [archivo]);
    if (p1.status === 201) await Promise.all(p1.data.items.map((i) => listo(i)));
    await page.close(); await comandero.close();
  }

  // ================================================================ HU024 · hora de disparo
  console.log('\n=== HU024 Hora de disparo ===');
  let causaItem; // ítem en espera, se reutiliza para "Disparar ahora"
  {
    const S = 'HU024';
    const rapido = plato('Causa'); // FRÍOS · 6 min
    const lento = plato('Arroz con Mariscos'); // CALIENTES · 14 min
    const espera = lento.tiempoEstandarMinutos - rapido.tiempoEstandarMinutos;
    const p = await pedido(mozo, { canalId: llevar, ...cliente, items: [{ platoId: rapido.id, cantidad: 1 }, { platoId: lento.id, cantidad: 1 }] });
    const iRapido = p.items.find((i) => i.platoId === rapido.id);
    const iLento = p.items.find((i) => i.platoId === lento.id);
    causaItem = iRapido;
    const minDisparo = (i, ped) => Math.round((new Date(i.horaDisparo) - new Date(ped.fechaEnvioCocina)) / 60000);

    const pFrios = await abrir('/cocina', cocinero.FRIOS);
    await esperar(pFrios, (c) => !!document.querySelector(`article[data-pedido="${c}"]`), p.codigoCorrelativo);
    await esperar(pFrios, () => !!document.querySelector('[data-cuenta-regresiva]'), null, 5000);
    const tCuenta = await pFrios.$eval('[data-cuenta-regresiva]', (e) => e.innerText).catch(() => '');
    reg(S, `Esc. 1 · el plato de ${rapido.tiempoEstandarMinutos} min queda En espera con su hora de disparo (+${espera} min) y cuenta regresiva`,
      iRapido.estadoItem === 'EN_ESPERA' && minDisparo(iRapido, p) === espera && /en \d\d:\d\d/.test(tCuenta), [await foto(pFrios, '20-hu024-esc1-estacion-del-plato-rapido-en-espera')], `${tCuenta} · estado ${iRapido.estadoItem}`);

    const pCal = await abrir('/cocina', cocinero.CALIENTES);
    await esperar(pCal, (c) => !!document.querySelector(`article[data-pedido="${c}"]`), p.codigoCorrelativo);
    reg(S, `Esc. 1 · el plato de ${lento.tiempoEstandarMinutos} min (el más lento) se dispara al instante: queda Recibido, sin espera`,
      iLento.estadoItem === 'RECIBIDO' && minDisparo(iLento, p) === 0 && !(await pCal.$('[data-cuenta-regresiva]')), [await foto(pCal, '21-hu024-esc1-estacion-del-plato-lento-inmediato')], `estado ${iLento.estadoItem}`);

    // Esc. 5: la cuenta regresiva baja sola
    const t1 = await pFrios.$eval('[data-cuenta-regresiva]', (e) => e.innerText);
    const f1 = await foto(pFrios, '22a-hu024-esc5-cuenta-regresiva-t0', { selector: `article[data-pedido="${p.codigoCorrelativo}"]` });
    await sleep(3200);
    const t2 = await pFrios.$eval('[data-cuenta-regresiva]', (e) => e.innerText);
    const f2 = await foto(pFrios, '22b-hu024-esc5-cuenta-regresiva-3s-despues', { selector: `article[data-pedido="${p.codigoCorrelativo}"]` });
    reg(S, 'Esc. 5 · el ítem en espera se ve con su cuenta regresiva y esta baja sola, sin recargar', t1 !== t2, [f1, f2], `${t1}  →  ${t2}`);

    // Esc. 4: la cantidad no multiplica
    const pc = await pedido(mozo, { canalId: llevar, ...cliente, items: [{ platoId: rapido.id, cantidad: 3 }, { platoId: lento.id, cantidad: 1 }] });
    const ic = pc.items.find((i) => i.platoId === rapido.id);
    await sleep(1200);
    const tc = await pFrios.$eval(`article[data-pedido="${pc.codigoCorrelativo}"] [data-cuenta-regresiva]`, (e) => e.innerText).catch(() => '');
    reg(S, `Esc. 4 · con cantidad 3 del plato de ${rapido.tiempoEstandarMinutos} min la espera sigue siendo ${espera} min (no ${rapido.tiempoEstandarMinutos * 3})`,
      minDisparo(ic, pc) === espera, [await foto(pFrios, '23-hu024-esc4-cantidad-no-multiplica', { selector: `article[data-pedido="${pc.codigoCorrelativo}"]` })], `${tc} · +${minDisparo(ic, pc)} min con cantidad ${ic.cantidad}`);

    // Esc. 2: plato único
    const pu = await pedido(mozo, { canalId: llevar, ...cliente, items: [{ platoId: plato('Seco de Res').id, cantidad: 1 }] });
    await esperar(pCal, (c) => !!document.querySelector(`article[data-pedido="${c}"]`), pu.codigoCorrelativo);
    reg(S, 'Esc. 2 · un pedido con un solo plato se dispara de inmediato (Recibido, sin espera)',
      pu.items[0].estadoItem === 'RECIBIDO' && minDisparo(pu.items[0], pu) === 0, [await foto(pCal, '24-hu024-esc2-plato-unico-inmediato', { selector: `article[data-pedido="${pu.codigoPedido ?? pu.codigoCorrelativo}"]` })], `estado ${pu.items[0].estadoItem}`);

    // Esc. 3: mismos tiempos
    const pm = await pedido(mozo, { canalId: llevar, ...cliente, items: [{ platoId: plato('Ají de Gallina').id, cantidad: 1 }, { platoId: plato('Milanesa').id, cantidad: 2 }] });
    await esperar(pCal, (c) => !!document.querySelector(`article[data-pedido="${c}"]`), pm.codigoCorrelativo);
    reg(S, 'Esc. 3 · con platos del mismo tiempo estándar todos se disparan al instante',
      pm.items.every((i) => i.estadoItem === 'RECIBIDO' && minDisparo(i, pm) === 0), [await foto(pCal, '25-hu024-esc3-mismos-tiempos-todos-inmediatos', { selector: `article[data-pedido="${pm.codigoCorrelativo}"]` })], pm.items.map((i) => i.estadoItem).join(', '));

    // Inicio anticipado
    await pFrios.evaluate((id) => document.querySelector(`li[data-item="${id}"] > button`)?.click(), iRapido.id);
    await esperar(pFrios, () => document.body.innerText.includes('Iniciar antes de tiempo'), null, 3000);
    reg(S, 'Regla HU014 Esc. 3 · iniciar un ítem antes de su hora pide confirmar el inicio anticipado',
      await pFrios.evaluate(() => document.body.innerText.includes('Iniciar antes de tiempo')), [await foto(pFrios, '26-hu024-inicio-anticipado-confirmacion')]);
    await pFrios.keyboard.press('Escape');

    // "Disparar ahora": se adelanta la hora de disparo para no esperar 8 minutos
    sql(`UPDATE detalles_pedido SET hora_disparo = now() + interval '4 seconds' WHERE id = ${iRapido.id}`);
    await pFrios.reload({ waitUntil: 'networkidle0' });
    await esperar(pFrios, () => !!document.querySelector('[data-cuenta-regresiva]'), null, 4000);
    const fantes = await foto(pFrios, '27a-hu024-disparo-cuenta-casi-en-cero', { selector: `li[data-item="${iRapido.id}"]` });
    await esperar(pFrios, () => !!document.querySelector('[data-disparar-ahora]'), null, 9000);
    reg(S, 'Esc. 5 · al llegar la hora el ítem pasa a "Disparar ahora" sin recargar (hora adelantada en la base para no esperar 8 min)',
      !!(await pFrios.$('[data-disparar-ahora]')), [fantes, await foto(pFrios, '27b-hu024-disparar-ahora', { selector: `li[data-item="${iRapido.id}"]` })]);

    // HU022 Esc. 3: el motor registra la transición a "Disparar ahora" a nombre del Sistema
    let disparo = null;
    for (let i = 0; i < 40 && !disparo; i++) {
      disparo = (await http('GET', `/items/${iRapido.id}/historial`, A)).data.find((t) => t.estadoDestino === 'DISPARAR_AHORA');
      if (!disparo) await sleep(500);
    }
    await sleep(6000); // más de un ciclo de la tarea: no debe repetirse
    const historial = (await http('GET', `/items/${iRapido.id}/historial`, A)).data;
    const registros = historial.filter((t) => t.estadoDestino === 'DISPARAR_AHORA').length;
    const panelDisparo = await panel('27c-hu022-esc3-historial-disparar-ahora-registrado-por-el-sistema', 'HU022 Esc. 3 · transición automática a "Disparar ahora"', [
      { ok: !!disparo && disparo.estadoOrigen === 'EN_ESPERA', texto: 'Al llegar la hora de disparo el motor registra la transición (sin esperar a que alguien la pida)', dato: disparo ? `${disparo.estadoOrigen} → ${disparo.estadoDestino} · ${new Date(disparo.fechaHora).toLocaleTimeString('es-PE')}` : 'sin registro' },
      { ok: disparo?.responsable === 'Sistema', texto: 'El responsable de la transición figura como "Sistema"', dato: `responsable: ${disparo?.responsable} · rol: ${disparo?.rolResponsable ?? '—'}` },
      { ok: registros === 1, texto: 'Se registra una sola vez aunque la tarea siga corriendo', dato: `historial del ítem: ${historial.map((t) => `${t.estadoOrigen ?? '∅'}→${t.estadoDestino} (${t.responsable})`).join(' · ')}` },
    ]);
    reg(S, 'HU022 Esc. 3 · el motor registra "Disparar ahora" con el Sistema como responsable, una sola vez', !!disparo && disparo.responsable === 'Sistema' && registros === 1, [panelDisparo], `${disparo?.responsable}; ${registros} registro(s)`);

    // Esc. 6 y resumen de lógica
    const platoFull = (await http('GET', `/platos/${rapido.id}`, A)).data;
    const nuevoTiempo = rapido.tiempoEstandarMinutos + 5;
    const cuerpo = { nombre: platoFull.nombre, descripcion: platoFull.descripcion, categoriaId: platoFull.categoriaId, estacionId: platoFull.estacionId, precio: platoFull.precio, tiempoEstandarMinutos: nuevoTiempo, disponible: platoFull.disponible, modificadores: platoFull.modificadores };
    const put = await http('PUT', `/platos/${rapido.id}`, A, cuerpo);
    const despues = (await http('GET', `/pedidos/${p.id}`, A)).data.items.find((i) => i.id === iRapido.id);
    const horaDespues = sql(`select to_char(hora_disparo,'HH24:MI:SS') || ' / estándar ' || tiempo_estandar_minutos from detalles_pedido where id = ${iRapido.id}`);
    await http('PUT', `/platos/${rapido.id}`, A, { ...cuerpo, tiempoEstandarMinutos: rapido.tiempoEstandarMinutos });
    reg(S, `Esc. 6 · cambiar el tiempo estándar del plato (${rapido.tiempoEstandarMinutos} → ${nuevoTiempo} min) no altera los pedidos ya registrados`,
      put.status === 200 && despues.tiempoEstandarMinutos === rapido.tiempoEstandarMinutos, [], `PUT plato ${put.status}; el ítem sigue con estándar ${despues.tiempoEstandarMinutos}`);
    const resumen = await panel('28-hu024-logica-escenarios', 'HU024 · hora de disparo, resultado por escenario (API real)', [
      { ok: iRapido.estadoItem === 'EN_ESPERA' && minDisparo(iRapido, p) === espera && iLento.estadoItem === 'RECIBIDO', texto: `Esc. 1 · platos de ${rapido.tiempoEstandarMinutos} y ${lento.tiempoEstandarMinutos} min: el rápido espera ${espera} min, el lento sale al instante`, dato: `rápido: ${iRapido.estadoItem}, +${minDisparo(iRapido, p)} min · lento: ${iLento.estadoItem}, +${minDisparo(iLento, p)} min` },
      { ok: pu.items[0].estadoItem === 'RECIBIDO' && minDisparo(pu.items[0], pu) === 0, texto: 'Esc. 2 · plato único: se dispara de inmediato', dato: `${pu.items[0].estadoItem}, +${minDisparo(pu.items[0], pu)} min` },
      { ok: pm.items.every((i) => minDisparo(i, pm) === 0), texto: 'Esc. 3 · mismos tiempos: todos al instante', dato: pm.items.map((i) => `${i.estadoItem} +${minDisparo(i, pm)}`).join(' · ') },
      { ok: minDisparo(ic, pc) === espera, texto: `Esc. 4 · cantidad ${ic.cantidad} × ${rapido.tiempoEstandarMinutos} min: usa ${rapido.tiempoEstandarMinutos}, no ${rapido.tiempoEstandarMinutos * ic.cantidad}`, dato: `espera = ${minDisparo(ic, pc)} min` },
      { ok: despues.tiempoEstandarMinutos === rapido.tiempoEstandarMinutos, texto: 'Esc. 6 · editar el plato después no cambia el pedido ya registrado', dato: `estándar guardado en el ítem: ${despues.tiempoEstandarMinutos} min (${horaDespues})` },
    ]);
    reg(S, 'Resumen de lógica de los escenarios 1, 2, 3, 4 y 6', indice.filter((x) => x.seccion === S).every((x) => x.ok), [resumen]);
    await pFrios.close(); await pCal.close();
  }

  // ================================================================ HU026 / HU027 · pase y despacho
  console.log('\n=== HU026 y HU027 Pase y despacho ===');
  {
    const S = 'HU026-027';
    const pase = await abrir('/pase', exp, { width: 1500, height: 1150 });
    // Limpieza previa: lo que dejó HU024 se completa y despacha, para partir de un pase vacío
    for (const q of (await http('GET', '/pase', exp.token)).data) {
      for (const i of q.items) if (i.estado !== 'LISTO' && i.estado !== 'DESPACHADO') await listo({ id: i.id, estadoItem: i.estado, estacionId: i.estacionId });
      await http('POST', `/pedidos/${q.pedidoId}/despacho`, exp.token);
    }
    await pase.reload({ waitUntil: 'networkidle0' });
    reg(S, 'Contexto: el pase sin pedidos listos', await esperar(pase, () => document.body.innerText.includes('Sin pedidos por despachar'), null, 4000), [await foto(pase, '30-hu027-pase-vacio')]);

    // Pedidos de prueba: A (llevar), B (delivery), C (salón con mesa y zona), D (Rappi)
    const sufMozo = `evid${sufijo}`;
    const mozoSalon = await crearMozo(A, { username: sufMozo, nombre: 'Marco', apellido: 'Salas' });
    const zonas = (await http('GET', '/zonas/todas', A)).data;
    const terraza = zonas.find((z) => z.nombre === 'Terraza' && z.activo);
    await http('PUT', `/mozos/${mozoSalon.id}/zonas`, A, { zonaIds: [terraza.id] });
    const sesionSalon = await loginCompleto('login-pin', { username: sufMozo, pin: mozoSalon.pin });
    const mesa = (await http('GET', '/zonas', sesionSalon.token)).data[0].mesas.find((m) => !m.enAtencion && m.activo);
    await http('POST', `/mesas/${mesa.id}/atencion`, sesionSalon.token, { personas: 3 });
    const fr = plato('Ceviche'); const pl = plato('Hamburguesa');
    const dos = (extra) => [{ platoId: fr.id, cantidad: 1 }, { platoId: pl.id, cantidad: 1 }];

    const A_ = await pedido(mozo, { canalId: llevar, ...cliente, items: dos() });
    const itFA = A_.items.find((i) => i.estacionId === est('FRIOS')); const itPA = A_.items.find((i) => i.estacionId === est('PLANCHA'));
    await listo(itFA);
    await esperar(pase, (c) => !!document.querySelector(`article[data-pedido="${c}"]`), A_.codigoCorrelativo);
    const txt1 = await pase.$eval(`article[data-pedido="${A_.codigoCorrelativo}"] [data-completitud]`, (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
    const deshab = await pase.$eval(`[data-despachar-pedido="${A_.id}"]`, (b) => b.disabled).catch(() => false);
    const marcas = await pase.$$eval(`article[data-pedido="${A_.codigoCorrelativo}"] li[data-item]`, (l) => l.map((x) => x.dataset.listo));
    reg(S, 'HU027 Esc. 1 · el pase muestra el pedido con "1 de 2 listos", resalta el ítem que falta y bloquea el despacho',
      /1 de 2/.test(txt1) && deshab && marcas.includes('false') && marcas.includes('true'), [await foto(pase, '31-hu027-esc1-pedido-incompleto-item-faltante', { selector: `article[data-pedido="${A_.codigoCorrelativo}"]` }), await foto(pase, '31b-hu027-esc1-pase-completo')], txt1);

    const inc = await http('POST', `/pedidos/${A_.id}/despacho`, exp.token);
    const incItem = await http('PATCH', `/items/${itFA.id}/estado`, exp.token, { estadoActual: 'LISTO', estadoDestino: 'DESPACHADO' });
    const estadoA = (await http('GET', `/pedidos/${A_.id}`, A)).data.estado;
    reg(S, 'HU027 Esc. 3 y HU026 Esc. 1 · no se despacha un pedido incompleto y este sigue En preparación', inc.status === 409 && inc.data?.codigo === 'PEDIDO_INCOMPLETO' && incItem.status === 409 && estadoA === 'EN_PREPARACION',
      [await panel('32-hu027-esc3-logica-despacho-incompleto', 'HU027 Esc. 3 / HU026 Esc. 1 · pedido incompleto', [
        { ok: inc.status === 409 && inc.data?.codigo === 'PEDIDO_INCOMPLETO', texto: 'POST /pedidos/{id}/despacho con un ítem aún en cocina → 409 PEDIDO_INCOMPLETO', dato: `${inc.status} ${inc.data?.mensaje}` },
        { ok: incItem.status === 409 && incItem.data?.codigo === 'PEDIDO_INCOMPLETO', texto: 'Despachar un ítem suelto del mismo pedido también se rechaza', dato: `${incItem.status} ${incItem.data?.mensaje}` },
        { ok: estadoA === 'EN_PREPARACION', texto: 'HU026 Esc. 1 · con un ítem en preparación el pedido no pasa a Listo', dato: `estado del pedido: ${estadoA}` },
      ])]);

    await listo(itPA);
    await esperar(pase, (c) => document.querySelector(`article[data-pedido="${c}"] [data-completitud]`)?.innerText.includes('Pedido completo'), A_.codigoCorrelativo, 5000);
    const estadoA2 = (await http('GET', `/pedidos/${A_.id}`, A)).data;
    const listoMs = (await http('GET', '/pase', exp.token)).data.find((q) => q.pedidoId === A_.id)?.fechaListoEpochMs;
    reg(S, 'HU026 Esc. 2 y 6 · al quedar todos los ítems listos el pedido pasa a Listo y se destaca en el pase sin recargar',
      estadoA2.estado === 'LISTO' && Number.isFinite(listoMs), [await foto(pase, '33-hu026-esc2-pedido-completo-listo', { selector: `article[data-pedido="${A_.codigoCorrelativo}"]` })], `estado ${estadoA2.estado}; listo a las ${new Date(listoMs).toLocaleTimeString('es-PE')}`);

    // B delivery, C salón, D Rappi: se completan en ese orden
    const B_ = await pedido(mozo, { canalId: canal('DELIVERY').id, clienteNombre: 'Ana Ruiz', clienteTelefono: '987654321', clienteDireccion: 'Jr. Lima 456, Miraflores', items: [{ platoId: fr.id, cantidad: 2 }] });
    await sleep(1100); await listo(B_.items[0]);
    const C_ = await pedido(sesionSalon.token, { canalId: canal('SALON').id, mesaId: mesa.id, items: dos() });
    await sleep(1100); for (const i of C_.items) await listo(i);
    const D_ = (await http('POST', '/pedidos/externo', exp.token, { canalId: canal('RAPPI').id, numeroOrdenExterno: `RP-${sufijo}`, clienteNombre: 'Pedro Rappi', items: dos() })).data;
    await sleep(1100); for (const i of D_.items) await listo(i);
    await sleep(900);
    const ordenPase = (await http('GET', '/pase', exp.token)).data.map((q) => q.codigoPedido);
    const esperadoOrden = [A_, B_, C_, D_].map((x) => x.codigoCorrelativo);
    reg(S, 'HU027 Esc. 5 · el pedido que lleva más tiempo completo aparece primero', JSON.stringify(ordenPase.slice(0, 4)) === JSON.stringify(esperadoOrden),
      [await foto(pase, '34-hu027-esc5-orden-por-espera-y-esc6-destinos')], `orden del pase: ${ordenPase.join(' → ')}`);
    const destinos = await pase.$$eval('article[data-pedido]', (a) => a.map((x) => x.innerText.replace(/\s+/g, ' ')));
    const dest = (c) => destinos.find((t) => t.includes(c)) ?? '';
    reg(S, 'HU027 Esc. 6 · cada pedido muestra su destino: para llevar (cliente), delivery (cliente y dirección), salón (zona y mesa) y Rappi (número de orden)',
      dest(A_.codigoCorrelativo).includes('Lucía Paredes') && dest(B_.codigoCorrelativo).includes('Jr. Lima 456') && dest(C_.codigoCorrelativo).includes(`Mesa ${mesa.numeroMesa}`) && dest(D_.codigoCorrelativo).includes(`RP-${sufijo}`),
      [await foto(pase, '35-hu027-esc6-destino-delivery', { selector: `article[data-pedido="${B_.codigoCorrelativo}"]` }), await foto(pase, '36-hu027-esc6-destino-salon-zona-y-mesa', { selector: `article[data-pedido="${C_.codigoCorrelativo}"]` }), await foto(pase, '37-hu027-esc6-destino-rappi-numero-de-orden', { selector: `article[data-pedido="${D_.codigoCorrelativo}"]` })],
      `salón: ${dest(C_.codigoCorrelativo).match(/Terraza[^A-Z]*Mesa \S+/)?.[0] ?? '?'}`);

    // Recall sobre D: reabre el pedido
    const recall = await http('POST', `/items/${D_.items[0].id}/recall`, cocDe(D_.items[0]), { estadoActual: 'LISTO' });
    await sleep(1200);
    const qd = (await http('GET', '/pase', exp.token)).data.find((q) => q.pedidoId === D_.id);
    const estadoD = (await http('GET', `/pedidos/${D_.id}`, A)).data.estado;
    reg(S, 'HU026 Esc. 5 · si un ítem vuelve a preparación (recall) el pedido deja de estar completo y no se puede despachar',
      recall.status === 200 && qd && !qd.completo && qd.fechaListoEpochMs == null && estadoD === 'EN_PREPARACION', [await foto(pase, '38-hu026-esc5-recall-reabre-el-pedido', { selector: `article[data-pedido="${D_.codigoCorrelativo}"]` })], `estado ${estadoD}; ${qd?.itemsListos} de ${qd?.itemsVigentes} listos`);
    await mover({ id: D_.items[0].id, estacionId: D_.items[0].estacionId }, 'EN_PREPARACION', 'LISTO');

    // HU026 Esc. 4: al agregar un ítem a un pedido Listo, el pedido vuelve a En preparación hasta que la adición esté lista
    await sleep(600);
    const antesAdicion = (await http('GET', `/pedidos/${C_.id}`, A)).data.estado;
    const adicion = await pedido(sesionSalon.token, { canalId: canal('SALON').id, mesaId: mesa.id, items: [{ platoId: plato('Tequeños').id, cantidad: 1 }] });
    const nAdicion = Number(sql(`select numero_adicion from pedidos where id = ${adicion.id}`));
    const selC = `article[data-pedido="${C_.codigoCorrelativo}"]`;
    await esperar(pase, (c) => /Esperando la adici/.test(document.querySelector(`article[data-pedido="${c}"] [data-completitud]`)?.innerText ?? ''), C_.codigoCorrelativo, 6000);
    const orig = (await http('GET', `/pedidos/${C_.id}`, A)).data;
    const paseC = (await http('GET', '/pase', exp.token)).data.find((q) => q.pedidoId === C_.id);
    const rechazo = await http('POST', `/pedidos/${C_.id}/despacho`, exp.token);
    const textoC = await pase.$eval(`${selC} [data-completitud]`, (e) => e.innerText.replace(/\s+/g, ' ')).catch(() => '');
    const bloqueadoC = await pase.$eval(`[data-despachar-pedido="${C_.id}"]`, (b) => b.disabled).catch(() => false);
    const listoCSql = sql(`select coalesce(to_char(fecha_listo, 'HH24:MI:SS'), 'vacía') from pedidos where id = ${C_.id}`);
    const motivoSql = sql(`select estado_origen || ' → ' || estado_destino || ' · ' || coalesce(motivo, '') from transiciones_estado where pedido_id = ${C_.id} and detalle_pedido_id is null order by id desc limit 1`);
    const estCal = await abrir('/cocina', cocinero.CALIENTES);
    await esperar(estCal, (c) => !!document.querySelector(`article[data-pedido="${c}"]`), adicion.codigoCorrelativo, 5000);
    const fotoAdicion = await foto(estCal, '39b-hu026-esc4-la-adicion-es-un-pedido-aparte-en-cocina', { selector: `article[data-pedido="${adicion.codigoCorrelativo}"]` });
    await estCal.close();
    const fotoRetenido = await foto(pase, '39-hu026-esc4-pedido-listo-vuelve-a-en-preparacion-por-la-adicion', { selector: selC });
    const fotoPaseRetenido = await foto(pase, '39a-hu026-esc4-pase-con-el-pedido-retenido');
    const panelRetenido = await panel('39c-hu026-esc4-logica-pedido-retenido', 'HU026 Esc. 4 · adición sobre un pedido Listo', [
      { ok: antesAdicion === 'LISTO', texto: 'Antes de la adición el pedido de la mesa estaba Listo', dato: `${C_.codigoCorrelativo}: ${antesAdicion}` },
      { ok: nAdicion === 1, texto: 'La comanda posterior en la misma atención es la adición nº 1', dato: `${adicion.codigoCorrelativo} · numero_adicion=${nAdicion}` },
      { ok: orig.estado === 'EN_PREPARACION' && listoCSql === 'vacía', texto: 'El pedido vuelve a En preparación y pierde su hora de listo', dato: `estado: ${orig.estado} · fecha_listo: ${listoCSql}` },
      { ok: /LISTO → EN_PREPARACION/.test(motivoSql), texto: 'El cambio queda en el historial con su motivo', dato: motivoSql },
      { ok: rechazo.status === 409 && rechazo.data?.codigo === 'PEDIDO_INCOMPLETO', texto: 'No se puede despachar mientras la adición siga en cocina (409 PEDIDO_INCOMPLETO)', dato: `${rechazo.status} ${rechazo.data?.mensaje}` },
      { ok: paseC && !paseC.completo && paseC.itemsAdicionPendientes === 1, texto: 'El pase informa cuántos ítems de la adición faltan', dato: `completo=${paseC?.completo} · itemsAdicionPendientes=${paseC?.itemsAdicionPendientes}` },
    ]);
    reg(S, 'HU026 Esc. 4 · al agregar un ítem a un pedido Listo, el pedido vuelve a En preparación y no se puede despachar hasta que la adición esté lista',
      antesAdicion === 'LISTO' && nAdicion === 1 && orig.estado === 'EN_PREPARACION' && listoCSql === 'vacía' && rechazo.status === 409 && !!paseC && !paseC.completo && paseC.itemsAdicionPendientes === 1
        && bloqueadoC && /Esperando la adici/.test(textoC),
      [fotoRetenido, fotoPaseRetenido, fotoAdicion, panelRetenido], `${textoC}`);

    // Cuando la adición queda lista, el pedido original vuelve a Listo
    await listo(adicion.items[0]);
    await esperar(pase, (c) => document.querySelector(`article[data-pedido="${c}"] [data-completitud]`)?.innerText.includes('Pedido completo'), C_.codigoCorrelativo, 6000);
    await sleep(500);
    const orig2 = (await http('GET', `/pedidos/${C_.id}`, A)).data;
    const paseFinal = (await http('GET', '/pase', exp.token)).data;
    const completoC = paseFinal.find((q) => q.pedidoId === C_.id)?.completo === true;
    const completoAd = paseFinal.find((q) => q.pedidoId === adicion.id)?.completo === true;
    reg(S, 'HU026 Esc. 4 · cuando la adición queda lista, el pedido original vuelve a Listo y ambos se pueden despachar',
      orig2.estado === 'LISTO' && completoC && completoAd,
      [await foto(pase, '39d-hu026-esc4-adicion-lista-el-pedido-vuelve-a-listo'), await panel('39e-hu026-esc4-logica-adicion-lista', 'HU026 Esc. 4 · la adición queda lista', [
        { ok: orig2.estado === 'LISTO', texto: 'El pedido original vuelve a Listo', dato: `${C_.codigoCorrelativo}: ${orig2.estado}` },
        { ok: completoC && completoAd, texto: 'El original y la adición figuran completos en el pase y se despachan por separado', dato: `original completo=${completoC} · adición completa=${completoAd}` },
      ])], `original ${orig2.estado}`);

    // Esc. 2 y 4: confirmar el despacho de A
    await pase.$eval(`[data-despachar-pedido="${A_.id}"]`, (b) => b.click());
    await esperar(pase, () => !!document.querySelector('[data-confirmar-despacho]'), null, 3000);
    reg(S, 'HU027 Esc. 2 · "Confirmar despacho" pide confirmación antes de registrar la salida', !!(await pase.$('[data-confirmar-despacho]')), [await foto(pase, '40-hu027-esc2-confirmar-despacho')]);
    await pase.$eval('[data-confirmar-despacho]', (b) => b.click());
    const salio = await esperar(pase, (c) => !document.querySelector(`article[data-pedido="${c}"]`), A_.codigoCorrelativo, 5000);
    await sleep(300);
    const despA = (await http('GET', `/pedidos/${A_.id}`, A)).data;
    const quien = sql(`select u.username || ' · ' || to_char(p.fecha_despacho,'YYYY-MM-DD HH24:MI:SS') from pedidos p join usuarios u on u.id = p.despachado_por_id where p.id = ${A_.id}`);
    reg(S, 'HU027 Esc. 2 y 4 · al confirmar, todos los ítems quedan Despachados, el pedido registra hora y expedidor, y sale del pase',
      salio && despA.estado === 'DESPACHADO' && despA.items.every((i) => i.estadoItem === 'DESPACHADO') && !!despA.fechaDespacho && quien.startsWith('expedidor1'),
      [await foto(pase, '41-hu027-esc4-pedido-despachado-sale-del-pase'), await panel('42-hu027-esc2-logica-registro-despacho', 'HU027 Esc. 2 y 4 · registro del despacho', [
        { ok: despA.estado === 'DESPACHADO', texto: 'El pedido queda Despachado', dato: `${A_.codigoCorrelativo}: ${despA.estado}` },
        { ok: despA.items.every((i) => i.estadoItem === 'DESPACHADO'), texto: 'Todos sus ítems quedan Despachados', dato: despA.items.map((i) => `${i.platoNombre ?? i.platoId}: ${i.estadoItem}`).join(' · ') },
        { ok: quien.startsWith('expedidor1'), texto: 'Se guarda quién despachó y a qué hora (columnas despachado_por_id y fecha_despacho)', dato: quien },
      ])], quien);

    // Limpieza: el resto del pase se despacha completo
    for (const q of (await http('GET', '/pase', exp.token)).data) if (q.completo) await http('POST', `/pedidos/${q.pedidoId}/despacho`, exp.token);
    await pase.close();
  }

  // ================================================================ Reportes: datos de historia
  console.log('\n=== Datos para los reportes (historia de 3 días) ===');
  const clave = await asegurarClaveAdmin(A);
  const base = (dia, hm) => `(date_trunc('day', now()) - interval '${dia} days' + interval '${hm}')`;
  const prepReal = { 'Lomo': 17, 'Tallarín': 12.5, 'Hamburguesa': 9.5, 'Causa': 6.5, 'Ceviche': 9, 'Papa': 7, 'Ají': 10.5, 'Arroz': 13, 'Tequeños': 11, 'Chicha': 1 };
  const realDe = (nombre) => Object.entries(prepReal).find(([k]) => nombre.startsWith(k))?.[1] ?? 5;
  const ajustes = []; // sentencias SQL que desplazan las horas de lo ya creado
  const sembrar = async ({ dia, hm, canalCodigo, platosPed, despMin }) => {
    const ped = canalCodigo === 'RAPPI'
      ? (await http('POST', '/pedidos/externo', exp.token, { canalId: canal('RAPPI').id, numeroOrdenExterno: `SEED-${Math.random().toString(36).slice(2, 8)}`, clienteNombre: 'Cliente Rappi', items: platosPed.map((n) => ({ platoId: plato(n).id, cantidad: 1 })) })).data
      : await pedido(mozo, { canalId: canal(canalCodigo).id, ...cliente, ...(canalCodigo === 'DELIVERY' ? { clienteDireccion: 'Av. Larco 1234, Miraflores' } : {}), items: platosPed.map((n) => ({ platoId: plato(n).id, cantidad: 1 })) });
    for (const it of ped.items) await listo(it);
    await http('POST', `/pedidos/${ped.id}/despacho`, exp.token);
    const T = base(dia, hm);
    ajustes.push(`UPDATE pedidos SET created_at = ${T}, fecha_envio_cocina = ${T}, fecha_listo = ${T} + interval '${despMin - 0.5} minutes', fecha_despacho = ${T} + interval '${despMin} minutes' WHERE id = ${ped.id}`);
    ajustes.push(`UPDATE transiciones_estado SET fecha_hora = ${T} WHERE pedido_id = ${ped.id} AND estado_destino IN ('ENVIADO','RECIBIDO','EN_ESPERA')`);
    ajustes.push(`UPDATE transiciones_estado SET fecha_hora = ${T} + interval '${despMin - 0.5} minutes' WHERE pedido_id = ${ped.id} AND detalle_pedido_id IS NULL AND estado_destino = 'LISTO'`);
    ajustes.push(`UPDATE transiciones_estado SET fecha_hora = ${T} + interval '${despMin} minutes' WHERE pedido_id = ${ped.id} AND estado_destino = 'DESPACHADO'`);
    for (const it of ped.items) {
      const nombre = platos.find((p) => p.id === it.platoId).nombre;
      const ini = 1; const fin = ini + realDe(nombre);
      ajustes.push(`UPDATE transiciones_estado SET fecha_hora = ${T} + interval '${ini} minutes' WHERE detalle_pedido_id = ${it.id} AND estado_destino = 'EN_PREPARACION'`);
      ajustes.push(`UPDATE transiciones_estado SET fecha_hora = ${T} + interval '${fin} minutes' WHERE detalle_pedido_id = ${it.id} AND estado_destino = 'LISTO'`);
    }
  };
  const anular = async ({ dia, hm, platoNombre, motivo, iniciado }) => {
    const ped = await pedido(mozo, { canalId: llevar, ...cliente, items: [{ platoId: plato(platoNombre).id, cantidad: 1 }, { platoId: plato('Chicha').id, cantidad: 1 }] });
    const it = ped.items.find((i) => i.platoId === plato(platoNombre).id);
    if (iniciado) await mover(it, it.estadoItem, 'EN_PREPARACION');
    const r = await http('POST', `/items/${it.id}/anulacion`, mozo, { estadoActual: iniciado ? 'EN_PREPARACION' : it.estadoItem, motivo, ...(iniciado ? { autorizacion: clave } : {}) });
    if (r.status !== 200) throw new Error(`anulación ${r.status} ${r.data?.mensaje}`);
    // El otro ítem se completa y se despacha para no dejar el pedido abierto
    const otro = ped.items.find((i) => i.id !== it.id);
    await listo(otro); await http('POST', `/pedidos/${ped.id}/despacho`, exp.token);
    const T = base(dia, hm);
    ajustes.push(`UPDATE pedidos SET created_at = ${T}, fecha_envio_cocina = ${T}, fecha_listo = ${T} + interval '3 minutes', fecha_despacho = ${T} + interval '5 minutes' WHERE id = ${ped.id}`);
    ajustes.push(`UPDATE transiciones_estado SET fecha_hora = ${T} + interval '2 minutes' WHERE detalle_pedido_id = ${it.id} AND estado_destino = 'ANULADO'`);
    ajustes.push(`UPDATE transiciones_estado SET fecha_hora = ${T} + interval '1 minutes' WHERE detalle_pedido_id = ${it.id} AND estado_destino = 'EN_PREPARACION'`);
    ajustes.push(`UPDATE mermas SET created_at = ${T} + interval '2 minutes' WHERE detalle_pedido_id = ${it.id}`);
  };
  const specs = [
    // PARA_LLEVAR (SLA 15)
    [1, '13:05', 'PARA_LLEVAR', ['Causa', 'Tequeños'], 11], [1, '13:10', 'PARA_LLEVAR', ['Lomo'], 18], [2, '13:20', 'PARA_LLEVAR', ['Hamburguesa'], 14],
    [2, '13:40', 'PARA_LLEVAR', ['Papa', 'Tallarín'], 16], [3, '13:15', 'PARA_LLEVAR', ['Ceviche'], 12], [3, '19:50', 'PARA_LLEVAR', ['Causa'], 9],
    // DELIVERY (SLA 30)
    [1, '13:12', 'DELIVERY', ['Lomo', 'Arroz'], 27], [1, '20:10', 'DELIVERY', ['Hamburguesa', 'Chicha'], 35], [2, '13:08', 'DELIVERY', ['Tallarín'], 31],
    [2, '20:25', 'DELIVERY', ['Ají'], 24], [3, '13:25', 'DELIVERY', ['Arroz', 'Papa'], 29],
    // RAPPI (SLA 30)
    [1, '13:18', 'RAPPI', ['Hamburguesa'], 26], [2, '13:30', 'RAPPI', ['Lomo', 'Causa'], 38], [3, '20:05', 'RAPPI', ['Ceviche'], 28],
    [1, '12:35', 'RAPPI', ['Tequeños'], 22], [2, '12:45', 'RAPPI', ['Ají'], 33],
  ];
  for (const [dia, hm, canalCodigo, platosPed, despMin] of specs) await sembrar({ dia, hm, canalCodigo, platosPed, despMin });
  const anuls = [
    [1, '13:07', 'Lomo', 'ERROR_DIGITACION', false], [2, '13:22', 'Lomo', 'ERROR_DIGITACION', false], [3, '13:17', 'Causa', 'ERROR_DIGITACION', false],
    [1, '13:30', 'Ceviche', 'CLIENTE_CAMBIO_OPINION', false], [2, '20:15', 'Tallarín', 'CLIENTE_SE_RETIRO', false],
    [1, '13:14', 'Arroz', 'CLIENTE_SE_RETIRO', true], [2, '13:35', 'Lomo', 'PLATO_CON_DEFECTO', true], [3, '19:55', 'Lomo', 'PLATO_CON_DEFECTO', true],
    [1, '20:30', 'Ají', 'DEMORA_EXCESIVA', true],
  ];
  for (const [dia, hm, platoNombre, motivo, iniciado] of anuls) await anular({ dia, hm, platoNombre, motivo, iniciado });
  sql(`BEGIN; ALTER TABLE transiciones_estado DISABLE TRIGGER USER; ${ajustes.join('; ')}; ALTER TABLE transiciones_estado ENABLE TRIGGER USER; COMMIT`);
  console.log(`  ${specs.length} pedidos despachados y ${anuls.length} anulaciones creados; horas desplazadas en la base local`);

  // ---------------------------------------------------------------- Excel: descarga y captura de su contenido
  const verExcel = async (nombre, ruta, params) => {
    const qs = new URLSearchParams(params).toString();
    const res = await fetch(`${API}/reportes/${ruta}/exportar?${qs}`, { headers: { Authorization: `Bearer ${A}` } });
    const bytes = Buffer.from(await res.arrayBuffer());
    const archivo = path.join(OUT, `${nombre}.xlsx`);
    fs.writeFileSync(archivo, bytes);
    const leido = JSON.parse(execFileSync('python3', ['-I', path.join(__dirname, 'leer_xlsx.py'), archivo], { encoding: 'utf8' }));
    const [cab, ...filas] = leido.filas;
    const html = `<html><body style="margin:0;background:#fff;font-family:Calibri,Inter,sans-serif"><div id="x" style="width:1100px;padding:16px 20px;box-sizing:border-box">
      <div style="font-size:12px;color:#434655;margin-bottom:8px">Archivo descargado: <b>${escapar(path.basename(archivo))}</b> · hoja «${escapar(leido.hoja)}» · ${filas.length} filas · Content-Disposition: ${escapar(res.headers.get('content-disposition') ?? '')}</div>
      <table style="border-collapse:collapse;width:100%;font-size:13px"><tr>${cab.map((c) => `<th style="background:#217346;color:#fff;border:1px solid #1a5c38;padding:5px 8px;text-align:left">${escapar(c)}</th>`).join('')}</tr>
      ${filas.slice(0, 22).map((f, i) => `<tr style="background:${i % 2 ? '#f2f8f4' : '#fff'}">${f.map((v) => `<td style="border:1px solid #cfd8d2;padding:4px 8px">${escapar(v)}</td>`).join('')}</tr>`).join('')}</table>
      ${filas.length > 22 ? `<div style="font-size:12px;color:#434655;margin-top:6px">… y ${filas.length - 22} filas más</div>` : ''}</div></body></html>`;
    const p = await browser.newPage();
    await p.setViewport({ width: 1140, height: 500 });
    await p.setContent(html);
    await (await p.$('#x')).screenshot({ path: path.join(OUT, `${nombre}.png`) });
    await p.close();
    return { ok: res.status === 200 && bytes[0] === 0x50 && bytes[1] === 0x4b, cab, filas, archivo: `${nombre}.png`, bytes: bytes.length };
  };

  const rango = { desde: new Date(Date.now() - 6 * 86400000), hasta: new Date() };
  const f = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const R = { desde: f(rango.desde), hasta: f(rango.hasta) };
  const admPage = await abrir('/admin/reportes/despacho', admin, { width: 1440, height: 1250 });
  const cambiarFecha = async (page, sel, valor) => {
    await page.evaluate((s, v) => {
      const el = document.querySelector(s);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, sel, valor);
  };
  const filasTabla = (page, sel) => page.$$eval(`${sel} tbody tr`, (r) => r.map((x) => [...x.children].map((c) => c.innerText.trim())));

  // ================================================================ HU028 · despacho por canal
  console.log('\n=== HU028 Despacho por canal ===');
  {
    const S = 'HU028';
    await esperar(admPage, () => !!document.querySelector('[data-tabla-reporte]'), null, 8000);
    const api = (await http('GET', `/reportes/despacho-canal?desde=${R.desde}&hasta=${R.hasta}`, A)).data;
    const filas = await filasTabla(admPage, '[data-tabla-reporte="despacho-canal"]');
    const ayer = f(new Date(Date.now() - 86400000)); const hace3 = f(new Date(Date.now() - 3 * 86400000));
    const apiSembrado = (await http('GET', `/reportes/despacho-canal?desde=${hace3}&hasta=${ayer}`, A)).data;
    const sl = apiSembrado.canales.find((c) => c.canalCodigo === 'PARA_LLEVAR');
    // Valor esperado calculado a mano desde los datos sembrados (despMin y SLA 15)
    // 6 pedidos de la tabla de despacho + 9 pedidos de las anulaciones (también Para llevar, despachados a los 5 min)
    const durLlevar = [11, 18, 14, 16, 12, 9, ...Array(9).fill(5)];
    const esperadoProm = Math.round((durLlevar.reduce((a, b) => a + b, 0) / durLlevar.length) * 10) / 10;
    const esperadoSla = Math.round((100 * durLlevar.filter((d) => d <= 15).length / durLlevar.length) * 10) / 10;
    reg(S, 'Esc. 1 y 3 · promedio de despacho y % dentro del SLA por canal (comparado con el cálculo manual de los datos)',
      sl && sl.promedioMin === esperadoProm && sl.porcentajeSla === esperadoSla && filas.length >= 3, [await foto(admPage, '50-hu028-esc1-3-reporte-despacho-por-canal', { completa: true })],
      `Para llevar, de hace 3 días a ayer (solo pedidos sembrados): promedio ${sl?.promedioMin} min (esperado ${esperadoProm}), ${sl?.porcentajeSla} % en SLA (esperado ${esperadoSla})`);
    const xl = await verExcel('51-hu028-esc6-excel-despacho-por-canal', 'despacho-canal', R);
    reg(S, 'Esc. 6 · el Excel exportado tiene las mismas columnas y valores que la pantalla', xl.ok && xl.filas.length === api.canales.length && xl.filas.every((r, i) => r[0] === api.canales[i].canalNombre && r[2] === api.canales[i].pedidos && r[3] === api.canales[i].promedioMin), [xl.archivo], `${xl.bytes} bytes; columnas: ${xl.cab.join(' | ')}`);

    await cambiarFecha(admPage, '[data-filtro-desde]', '2000-01-01'); await cambiarFecha(admPage, '[data-filtro-hasta]', '2000-01-31');
    await esperar(admPage, () => !!document.querySelector('[data-sin-datos]'), null, 5000);
    reg(S, 'Esc. 2 · un rango sin pedidos despachados informa que no hay datos', !!(await admPage.$('[data-sin-datos]')), [await foto(admPage, '52-hu028-esc2-sin-datos')]);
    await cambiarFecha(admPage, '[data-filtro-desde]', R.hasta); await cambiarFecha(admPage, '[data-filtro-hasta]', '2020-01-01');
    await esperar(admPage, () => !!document.querySelector('[data-rango-invalido]'), null, 3000);
    reg(S, 'Esc. 4 · una fecha de inicio posterior a la de fin muestra el aviso y no consulta', !!(await admPage.$('[data-rango-invalido]')), [await foto(admPage, '53-hu028-esc4-rango-invalido')]);
    const inv = await http('GET', `/reportes/despacho-canal?desde=${R.hasta}&hasta=2020-01-01`, A);
    reg(S, 'Esc. 4 · el servidor también rechaza el rango inválido (400)', inv.status === 400, [], `${inv.status} ${inv.data?.mensaje}`);
    const totalApi = api.totalPedidos;
    const real = sql(`select count(*) from pedidos where estado='DESPACHADO' and fecha_despacho >= date_trunc('day', now()) - interval '6 days'`);
    reg(S, 'Esc. 5 · solo se cuentan pedidos despachados (los anulados y los activos no entran)', String(totalApi) === real, [], `reporte ${totalApi} = base ${real}`);
    await admPage.close();
  }

  // ================================================================ HU029 · preparación
  console.log('\n=== HU029 Preparación por plato y estación ===');
  {
    const S = 'HU029';
    const page = await abrir('/admin/reportes/preparacion', admin, { width: 1440, height: 1300 });
    await esperar(page, () => !!document.querySelector('[data-tabla-reporte]'), null, 8000);
    const api = (await http('GET', `/reportes/preparacion?desde=${R.desde}&hasta=${R.hasta}`, A)).data;
    const lomo = api.platos.find((p) => p.plato.startsWith('Lomo'));
    reg(S, 'Esc. 1 · se informa el plato y la estación más lentos', api.platoMasLento?.plato.startsWith('Lomo') && !!api.estacionMasLenta, [await foto(page, '60-hu029-esc1-plato-y-estacion-mas-lentos', { completa: true })], `plato más lento: ${api.platoMasLento?.plato} (${api.platoMasLento?.realMin} min); estación más lenta: ${api.estacionMasLenta?.estacion}`);
    reg(S, 'Esc. 2 y 3 · tiempo real (de En preparación a Listo) frente al estándar, comparado con lo sembrado', lomo && lomo.realMin === 17 && lomo.estandarMin === 12 && lomo.items === 5 || (lomo && lomo.realMin === 17 && lomo.estandarMin === 12), [], `Lomo Saltado: real ${lomo?.realMin} min, estándar ${lomo?.estandarMin} min, ${lomo?.items} ítems (sembrado: 17 min reales)`);
    const marcas = api.platos.map((p) => [p.plato, p.desviacionPct, p.superaEstandar]);
    const filasResaltadas = await page.$$eval('[data-fila-plato][data-supera-estandar="true"]', (f) => f.map((x) => x.dataset.filaPlato));
    reg(S, 'Esc. 5 · se resalta el plato cuyo tiempo real supera al estándar en más de 20 %; el que no, no', api.platos.every((p) => p.superaEstandar === (p.desviacionPct > 20)) && filasResaltadas.length === api.platos.filter((p) => p.superaEstandar).length && filasResaltadas.length >= 2,
      [await foto(page, '61-hu029-esc5-platos-resaltados-por-superar-el-20-por-ciento', { selector: '[data-tabla-reporte="preparacion"]' })], `resaltados: ${filasResaltadas.join(', ')} · ${marcas.map((m) => `${m[0]} ${m[1]}%`).join(' · ')}`);
    const idPlancha = est('PLANCHA');
    await page.select('[data-filtro-estacion]', String(idPlancha));
    await sleep(1200);
    const soloPlancha = await page.$$eval('[data-fila-plato]', (f) => f.map((x) => x.children[1].innerText.trim()));
    reg(S, 'Esc. 4 · el filtro por estación muestra solo los platos de esa estación', soloPlancha.length > 0 && soloPlancha.every((e) => e === 'Plancha'), [await foto(page, '62-hu029-esc4-filtro-por-estacion-plancha', { completa: true })], `filas: ${soloPlancha.join(', ')}`);
    await page.select('[data-filtro-estacion]', '');
    await cambiarFecha(page, '[data-filtro-desde]', '2000-01-01'); await cambiarFecha(page, '[data-filtro-hasta]', '2000-01-31');
    await esperar(page, () => !!document.querySelector('[data-sin-datos]'), null, 5000);
    reg(S, 'Esc. 6 · un rango sin platos preparados informa que no hay datos', !!(await page.$('[data-sin-datos]')), [await foto(page, '63-hu029-esc6-sin-datos')]);
    const xl = await verExcel('64-hu029-excel-preparacion', 'preparacion', R);
    reg(S, 'Exportación a Excel · mismas columnas y valores que la tabla', xl.ok && xl.filas.length === api.platos.length && xl.filas.every((r, i) => r[0] === api.platos[i].plato && r[4] === api.platos[i].realMin), [xl.archivo], `${xl.bytes} bytes`);
    await page.close();
  }

  // ================================================================ HU035 · franjas
  console.log('\n=== HU035 Franjas horarias ===');
  {
    const S = 'HU035';
    const page = await abrir('/admin/reportes/franjas', admin, { width: 1440, height: 1350 });
    await esperar(page, () => !!document.querySelector('[data-tabla-reporte]'), null, 8000);
    const api = (await http('GET', `/reportes/franjas?desde=${R.desde}&hasta=${R.hasta}`, A)).data;
    const pico = api.franjasPico.map((i) => api.franjas[i].etiqueta).join(', ');
    // El pico se compara con una consulta independiente a la base (los pedidos reales de hoy dependen de la hora de la corrida)
    const picoSql = sql(`with t as (select cast(extract(hour from fecha_envio_cocina) as int) * 2 + cast(extract(minute from fecha_envio_cocina) as int) / 30 as f, count(*) as c from pedidos where estado <> 'ANULADO' and fecha_envio_cocina >= date_trunc('day', now()) - interval '6 days' group by 1) select string_agg(f::text, ',' order by f) from t where c = (select max(c) from t)`);
    reg(S, 'Esc. 1 · se identifican las horas pico (franja con más pedidos marcada en el gráfico y la tabla, igual que el cálculo directo en la base)', api.franjasPico.length > 0 && api.franjasPico.every((i) => api.franjas[i].pedidos === api.maximoPedidos) && api.franjasPico.join(',') === picoSql, [await foto(page, '70-hu035-esc1-horas-pico', { completa: true })], `pico: ${pico} con ${api.maximoPedidos} pedidos`);
    reg(S, 'Esc. 5 · las 48 franjas de 30 min aparecen siempre, las vacías con 0', api.franjas.length === 48 && api.franjas.some((x) => x.pedidos === 0), [], `${api.franjas.length} franjas; vacías: ${api.franjas.filter((x) => x.pedidos === 0).length}`);
    // La franja de las 13:00 a las 13:30 es la más rica de los datos sembrados (varios canales)
    const FRANJA_DETALLE = 26;
    await page.evaluate((i) => document.querySelector(`[data-franja="${i}"]`)?.click(), FRANJA_DETALLE);
    await sleep(500);
    const detalle = await page.$eval('[data-detalle-franja]', (d) => d.innerText.replace(/\s+/g, ' ')).catch(() => '');
    const porCanal = api.franjas[FRANJA_DETALLE].porCanal;
    reg(S, 'Esc. 3 · al elegir una franja se ve el conteo de pedidos por canal', porCanal.length >= 2 && porCanal.every((c) => detalle.includes(c.canalNombre)), [await foto(page, '71-hu035-esc3-detalle-por-canal-de-la-franja', { selector: '[data-detalle-franja]' })], detalle);
    const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
    const diaSemana = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getDay() === 0 ? 7 : d.getDay(); };
    const dia1 = diaSemana(1);
    await page.select('[data-filtro-dia]', String(dia1));
    await sleep(1300);
    const apiDia = (await http('GET', `/reportes/franjas?desde=${R.desde}&hasta=${R.hasta}&dia=${dia1}`, A)).data;
    const esperadoDia = sql(`select count(*) from pedidos where estado <> 'ANULADO' and fecha_envio_cocina >= date_trunc('day', now()) - interval '6 days' and extract(isodow from fecha_envio_cocina) = ${dia1}`);
    reg(S, `Esc. 2 · el filtro por día de la semana (${dias[dia1 - 1]}) muestra solo los pedidos de ese día`, apiDia.totalPedidos < api.totalPedidos && String(apiDia.totalPedidos) === esperadoDia, [await foto(page, '72-hu035-esc2-filtro-por-dia', { completa: true })], `${dias[dia1 - 1]}: ${apiDia.totalPedidos} pedidos (base: ${esperadoDia}) de ${api.totalPedidos} en total`);
    await page.select('[data-filtro-dia]', '');
    const anuladosBase = sql(`select count(*) from pedidos where estado = 'ANULADO' and fecha_envio_cocina >= date_trunc('day', now()) - interval '6 days'`);
    const noAnulados = sql(`select count(*) from pedidos where estado <> 'ANULADO' and fecha_envio_cocina >= date_trunc('day', now()) - interval '6 days'`);
    reg(S, 'Esc. 6 · los pedidos anulados no se cuentan', String(api.totalPedidos) === noAnulados, [], `reporte ${api.totalPedidos} = pedidos no anulados en la base ${noAnulados} (anulados: ${anuladosBase})`);
    await cambiarFecha(page, '[data-filtro-desde]', R.hasta); await cambiarFecha(page, '[data-filtro-hasta]', '2020-01-01');
    await esperar(page, () => !!document.querySelector('[data-rango-invalido]'), null, 3000);
    reg(S, 'Esc. 4 · una fecha de inicio posterior a la de fin muestra el aviso', !!(await page.$('[data-rango-invalido]')), [await foto(page, '73-hu035-esc4-rango-invalido')]);
    const xl = await verExcel('74-hu035-excel-franjas', 'franjas', R);
    reg(S, 'Exportación a Excel · las 48 franjas con sus pedidos', xl.ok && xl.filas.length === 48 && xl.filas.every((r, i) => r[0] === api.franjas[i].etiqueta && r[1] === api.franjas[i].pedidos), [xl.archivo], `${xl.bytes} bytes`);
    await page.close();
  }

  // ================================================================ HU036 · anulaciones y mermas
  console.log('\n=== HU036 Anulaciones y mermas ===');
  {
    const S = 'HU036';
    const page = await abrir('/admin/reportes/anulaciones', admin, { width: 1440, height: 1500 });
    await esperar(page, () => !!document.querySelector('[data-tabla-reporte]'), null, 8000);
    const api = (await http('GET', `/reportes/anulaciones?desde=${R.desde}&hasta=${R.hasta}`, A)).data;
    reg(S, 'Esc. 1 y 2 · motivos ordenados por frecuencia y cruzados con el plato (el más frecuente primero)', api.porMotivo.every((x, i, v) => i === 0 || v[i - 1].total >= x.total) && api.porMotivo[0].motivoCodigo === 'ERROR_DIGITACION' && api.porMotivo[0].total === 3 && api.cruce[0].plato.startsWith('Lomo'),
      [await foto(page, '80-hu036-esc1-2-motivos-por-frecuencia-y-cruce-con-plato', { completa: true })], `motivos: ${api.porMotivo.map((m) => `${m.motivo} ${m.total}`).join(' · ')}`);
    reg(S, 'Esc. 3 · se distingue la anulación (ítem sin iniciar) de la merma (ítem ya iniciado) con su pérdida en soles',
      api.totalAnulaciones === 5 && api.totalMermas === 4 && Number(api.montoMermas) > 0, [], `anulaciones ${api.totalAnulaciones} (sembradas 5) · mermas ${api.totalMermas} (sembradas 4) · pérdida S/ ${api.montoMermas}`);
    await page.evaluate(() => document.querySelector('[data-fila-motivo="PLATO_CON_DEFECTO"]')?.click());
    await sleep(600);
    const det = await page.$$eval('[data-tabla-reporte="detalle"] tbody tr', (r) => r.map((x) => [...x.children].map((c) => c.innerText.trim())));
    reg(S, 'Esc. 5 · al elegir un motivo se ve el detalle: plato, responsable, estado del ítem y hora', det.length === 2 && det.every((r) => r[3] === 'Merma' && r[4] === 'EN_PREPARACION' && r[5] !== '—'),
      [await foto(page, '81-hu036-esc5-detalle-del-motivo-plato-con-defecto', { selector: '[data-detalle-anulaciones]' })], det.map((r) => r.join(' | ')).join('  //  '));
    await page.evaluate(() => document.querySelector('[data-fila-motivo="PLATO_CON_DEFECTO"]')?.click());
    await cambiarFecha(page, '[data-filtro-desde]', '2000-01-01'); await cambiarFecha(page, '[data-filtro-hasta]', '2000-01-31');
    await esperar(page, () => !!document.querySelector('[data-sin-datos]'), null, 5000);
    reg(S, 'Esc. 4 · un rango sin anulaciones informa que no hay datos', !!(await page.$('[data-sin-datos]')), [await foto(page, '82-hu036-esc4-sin-datos')]);
    const ac = (await http('GET', `/reportes/anulaciones?desde=${R.hasta}&hasta=${R.hasta}`, A)).data;
    const fil = await http('GET', `/reportes/anulaciones?desde=${R.desde}&hasta=${R.desde}`, A);
    reg(S, 'Esc. 4 · el filtro de fechas acota el resultado (un solo día trae menos que la semana)', fil.status === 200 && fil.data.detalle.length < api.detalle.length, [], `semana: ${api.detalle.length} · primer día del rango: ${fil.data.detalle.length} · hoy: ${ac.detalle.length}`);
    const xl = await verExcel('83-hu036-esc6-excel-anulaciones-y-mermas', 'anulaciones', R);
    reg(S, 'Esc. 6 · el Excel tiene las mismas columnas y valores que el detalle de la pantalla', xl.ok && xl.filas.length === api.detalle.length && xl.filas.every((r, i) => r[2] === api.detalle[i].plato && r[4] === api.detalle[i].motivo && r[5] === (api.detalle[i].merma ? 'Merma' : 'Anulación')), [xl.archivo], `${xl.bytes} bytes; ${xl.filas.length} filas`);
    await page.close();
  }

  // Menú de reportes
  {
    const page = await abrir('/admin/canales', admin, { width: 1440, height: 600 });
    // El botón debe verse completo, sin quedar debajo del reloj ni fuera de la pantalla
    const geom = await page.evaluate(() => {
      const b = document.querySelector('[data-menu-reportes]').getBoundingClientRect();
      const reloj = [...document.querySelectorAll('header span')].find((x) => /^\d\d:\d\d:\d\d$/.test(x.innerText.trim()))?.getBoundingClientRect();
      return { derecha: b.right, ancho: b.width, visible: b.right <= window.innerWidth && b.width > 0, relojIzq: reloj?.left ?? window.innerWidth };
    });
    await page.$eval('[data-menu-reportes]', (b) => b.click());
    await sleep(300);
    const items = await page.$$eval('[role="menuitem"]', (m) => m.map((x) => x.innerText.trim()));
    const dentro = await page.$$eval('[role="menuitem"]', (m) => m.every((x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right <= window.innerWidth; }));
    reg('Reportes', 'El menú "Reportes" de la barra es visible (no queda tapado por el reloj) y lista los cuatro reportes', geom.visible && geom.derecha <= geom.relojIzq + 1 && dentro && items.length === 4, [await foto(page, '90-menu-reportes-en-la-barra', { recorte: { x: 0, y: 0, width: 1440, height: 330 } })], `${items.join(' · ')} · botón hasta x=${Math.round(geom.derecha)} (reloj desde x=${Math.round(geom.relojIzq)})`);
    await page.close();
  }

  await browser.close();

  // ---------------------------------------------------------------- índice
  const secciones = [...new Set(indice.map((x) => x.seccion))];
  const nombres = { 'HU050': 'HU050 · Crear canales de venta', 'HU024': 'HU024 · Hora de disparo', 'HU026-027': 'HU026 y HU027 · Pedido listo, pase y despacho', 'HU028': 'HU028 · Despacho por canal', 'HU029': 'HU029 · Preparación por plato y estación', 'HU035': 'HU035 · Pedidos por franja horaria', 'HU036': 'HU036 · Anulaciones y mermas', 'Reportes': 'Menú de reportes' };
  const md = [`# Evidencias del Sprint 4\n`, `Generado por \`scripts/e2e/evidencias_sprint4.cjs\` el ${new Date().toLocaleString('es-PE')} contra el stack local (PostgreSQL real, backend Spring Boot, frontend en Chrome). Cada fila es una comprobación automática; ✔ = cumplida.\n`,
    `**Resultado: ${indice.filter((x) => x.ok).length} de ${indice.length} comprobaciones cumplidas.**\n`,
    `> Nota sobre los datos: los pedidos de HU050, HU024 y HU026/027 conservan sus horas reales. Para los reportes, los pedidos se crearon y despacharon por la API real y luego se desplazaron sus horas en la base local (tres días atrás, con minutos de preparación y despacho distintos), porque el historial real de un restaurante no se puede generar en minutos. En HU024 la hora de disparo del escenario "Disparar ahora" también se adelantó en la base para no esperar 8 minutos.\n`];
  for (const s of secciones) {
    md.push(`\n## ${nombres[s] ?? s}\n`, '| | Criterio | Capturas | Dato comprobado |', '|---|---|---|---|');
    for (const x of indice.filter((y) => y.seccion === s)) {
      md.push(`| ${x.ok ? '✔' : '✘'} | ${x.criterio} | ${x.archivos.map((a) => `[${a.replace(/\.png$/, '')}](${a})`).join('<br>') || '—'} | ${(x.detalle || '').replace(/\|/g, '/').slice(0, 220)} |`);
    }
  }
  fs.writeFileSync(path.join(OUT, 'README.md'), md.join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, 'resultados.json'), JSON.stringify(indice, null, 2));
  const fallos = indice.filter((x) => !x.ok);
  console.log(`\n==== ${indice.length - fallos.length}/${indice.length} comprobaciones cumplidas`);
  fallos.forEach((x) => console.log(`FALLA [${x.seccion}] ${x.criterio} ${x.detalle}`));
  process.exit(fallos.length === 0 ? 0 : 1);
})().catch(async (e) => {
  console.error('ERROR', e);
  try { await browser?.close(); } catch { /* nada */ }
  process.exit(2);
});
