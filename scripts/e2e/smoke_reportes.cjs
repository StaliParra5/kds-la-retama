// Smoke E2E de los reportes del Sprint 4: HU028 (despacho por canal), HU029 (preparación por plato y estación),
// HU035 (franjas horarias) y HU036 (anulaciones y mermas), con su exportación a Excel (API real).
// Crea pedidos de prueba, los lleva por cocina y compara cada reporte con lo ocurrido.
const { sleep, http, login, loginCompleto, despacharItems, asegurarClaveAdmin, API } = require('./lib.cjs');

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

(async () => {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push(ok);
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  };
  const creados = [];
  try {
    const admin = await loginCompleto('login-admin', { username: 'admin', password: 'admin123' });
    const mozo = await login('login-pin', { username: 'angie', pin: '1234' });
    const exp = await login('login-pin', { username: 'expedidor1', pin: '9012' });
    const clave = await asegurarClaveAdmin(admin.token);
    const canales = (await http('GET', '/canales', mozo)).data;
    const llevar = canales.find((c) => c.codigo === 'PARA_LLEVAR').id;
    const estaciones = (await http('GET', '/estaciones', admin.token)).data;
    const frios = estaciones.find((e) => e.codigo === 'FRIOS').id;
    const platos = (await http('GET', '/platos', mozo)).data.filter((p) => p.disponible && p.activo && p.estacionId === frios);
    const plato = platos[0];
    const cocFrios = await login('login-pin', { username: 'cocinero1', pin: '5678', estacionId: frios });
    const cliente = { clienteNombre: 'Prueba Reporte', clienteTelefono: '955555555' };
    const crear = async (items) => {
      const r = await http('POST', '/pedidos', mozo, { canalId: llevar, ...cliente, items });
      if (r.status !== 201) throw new Error(`pedido: ${r.status} ${r.data?.mensaje}`);
      creados.push(...r.data.items);
      return r.data;
    };
    const mover = (item, de, a, token = cocFrios) => http('PATCH', `/items/${item.id}/estado`, token, { estadoActual: de, estadoDestino: a, inicioAnticipado: true });
    const anular = (item, estadoActual, motivo, autorizacion) => http('POST', `/items/${item.id}/anulacion`, mozo, { estadoActual, motivo, autorizacion });
    const q = (extra = '') => `desde=${hoy()}&hasta=${hoy()}${extra}`;
    const reporte = async (ruta, extra) => (await http('GET', `/reportes/${ruta}?${q(extra)}`, admin.token));

    // Línea base del día (las pruebas anteriores dejan datos)
    const antes = {
      despacho: (await reporte('despacho-canal')).data,
      franjas: (await reporte('franjas')).data,
      anul: (await reporte('anulaciones')).data,
    };

    // Un pedido que se completa y se despacha (HU028, HU029, HU035)
    const p1 = await crear([{ platoId: plato.id, cantidad: 1 }]);
    const i1 = p1.items[0];
    await mover(i1, i1.estadoItem, 'EN_PREPARACION');
    await sleep(1200);
    await mover(i1, 'EN_PREPARACION', 'LISTO');
    const desp = await http('POST', `/pedidos/${p1.id}/despacho`, exp);
    check('El pedido de prueba se despacha', desp.status === 200, String(desp.status));

    // Un ítem anulado sin iniciar y una merma (HU036)
    const p2 = await crear([{ platoId: plato.id, cantidad: 1 }, { platoId: plato.id, cantidad: 1 }]);
    const [i2a, i2b] = p2.items;
    const an1 = await anular(i2a, i2a.estadoItem, 'ERROR_DIGITACION');
    check('Se anula un ítem sin iniciar (motivo Error de digitación)', an1.status === 200, `${an1.status} ${an1.data?.mensaje ?? ''}`);
    await mover(i2b, i2b.estadoItem, 'EN_PREPARACION');
    const an2 = await anular(i2b, 'EN_PREPARACION', 'PLATO_CON_DEFECTO', clave);
    check('Se anula un ítem iniciado (merma, Plato con defecto)', an2.status === 200, `${an2.status} ${an2.data?.mensaje ?? ''}`);
    await sleep(300);

    // ---- HU028
    const d = (await reporte('despacho-canal')).data;
    const filaAntes = antes.despacho.canales?.find((c) => c.canalCodigo === 'PARA_LLEVAR');
    const fila = d.canales.find((c) => c.canalCodigo === 'PARA_LLEVAR');
    check('HU028 el reporte incluye el canal con el pedido despachado', !!fila && fila.pedidos === (filaAntes?.pedidos ?? 0) + 1, `${filaAntes?.pedidos ?? 0} -> ${fila?.pedidos}`);
    check('HU028 trae promedio, SLA y porcentaje dentro del SLA', fila && fila.promedioMin >= 0 && fila.slaMinutos > 0 && fila.porcentajeSla >= 0 && fila.porcentajeSla <= 100, JSON.stringify(fila));
    check('HU028 Esc.5 no cuenta los pedidos anulados ni los activos', d.totalPedidos === (antes.despacho.totalPedidos ?? 0) + 1, `${antes.despacho.totalPedidos ?? 0} -> ${d.totalPedidos}`);
    const sinDatos = (await http('GET', '/reportes/despacho-canal?desde=2000-01-01&hasta=2000-01-02', admin.token)).data;
    check('HU028 Esc.2 un rango sin pedidos informa que no hay datos', sinDatos.sinDatos === true && !!sinDatos.mensaje);
    const invalido = await http('GET', '/reportes/despacho-canal?desde=2026-12-05&hasta=2026-12-01', admin.token);
    check('HU028 Esc.4 un rango con inicio posterior al fin se rechaza (400)', invalido.status === 400 && /inicio/i.test(invalido.data?.mensaje ?? ''), `${invalido.status} ${invalido.data?.mensaje}`);

    // ---- HU029
    const pr = (await reporte('preparacion')).data;
    const fp = pr.platos?.find((p) => p.platoId === plato.id);
    check('HU029 el plato aparece con su estación, tiempo real y estándar', !!fp && fp.estacion && fp.realMin >= 0 && fp.estandarMin > 0, JSON.stringify(fp));
    // 1,2 s de preparación son 0,02 min: el promedio redondeado a un decimal puede ser 0,0; el cálculo exacto lo cubre ReporteServiceTest
    check('HU029 Esc.3 el tiempo real se mide de En preparación a Listo y cuenta el ítem de prueba', fp && Number.isFinite(fp.realMin) && fp.items >= 1, JSON.stringify({ r: fp?.realMin, i: fp?.items }));
    check('HU029 Esc.1 informa el plato y la estación más lentos', !!pr.platoMasLento && !!pr.estacionMasLenta);
    const filtrada = (await reporte('preparacion', `&estacionId=${frios}`)).data;
    check('HU029 Esc.4 el filtro por estación solo trae esa estación', filtrada.platos.length > 0 && filtrada.platos.every((p) => p.estacionId === frios));
    const otraEst = estaciones.find((e) => e.id !== frios).id;
    const otra = (await reporte('preparacion', `&estacionId=${otraEst}`)).data;
    check('HU029 Esc.4 otra estación no incluye los platos de Fríos', !otra.platos.some((p) => p.estacionId === frios));
    check('HU029 Esc.5 la marca de "supera el estándar" corresponde a más de 20 % de desviación', pr.platos.every((p) => p.superaEstandar === (p.desviacionPct > 20)));
    check('HU029 Esc.6 un rango sin datos informa que no hay datos', (await http('GET', '/reportes/preparacion?desde=2000-01-01&hasta=2000-01-02', admin.token)).data.sinDatos === true);

    // ---- HU035
    const f = (await reporte('franjas')).data;
    check('HU035 devuelve siempre las 48 franjas de 30 minutos', f.franjas.length === 48 && f.franjas[0].etiqueta === '00:00–00:30');
    // Esc. 6: se crearon dos pedidos, pero el segundo quedó con todos sus ítems anulados y no se cuenta
    check('HU035 Esc.6 cuenta el pedido despachado y excluye el pedido anulado', f.totalPedidos === (antes.franjas.totalPedidos ?? 0) + 1, `${antes.franjas.totalPedidos ?? 0} -> ${f.totalPedidos}`);
    check('HU035 Esc.1 marca la franja pico con el máximo de pedidos', f.franjasPico.length > 0 && f.franjasPico.every((i) => f.franjas[i].pedidos === f.maximoPedidos));
    const conPedidos = f.franjas.find((x) => x.pedidos > 0);
    check('HU035 Esc.3 cada franja trae el conteo por canal', conPedidos.porCanal.reduce((s, c) => s + c.pedidos, 0) === conPedidos.pedidos);
    const otroDia = ((new Date().getDay() + 3) % 7) + 1; // un día distinto de hoy (1 = lunes)
    const hoyDia = new Date().getDay() === 0 ? 7 : new Date().getDay();
    const filtroDia = (await reporte('franjas', `&dia=${otroDia === hoyDia ? (otroDia % 7) + 1 : otroDia}`)).data;
    check('HU035 Esc.2 el filtro por un día distinto de hoy no trae los pedidos de hoy', filtroDia.totalPedidos === 0 && filtroDia.franjas.length === 48, String(filtroDia.totalPedidos));
    const delDia = (await reporte('franjas', `&dia=${hoyDia}`)).data;
    check('HU035 Esc.2 el filtro por el día de hoy conserva sus pedidos', delDia.totalPedidos === f.totalPedidos, `${delDia.totalPedidos} y ${f.totalPedidos}`);
    check('HU035 Esc.4 un rango inválido se rechaza (400)', (await http('GET', '/reportes/franjas?desde=2026-12-05&hasta=2026-12-01', admin.token)).status === 400);
    check('HU035 un día de la semana fuera de 1 a 7 se rechaza (400)', (await reporte('franjas', '&dia=9')).status === 400);

    // ---- HU036
    const a = (await reporte('anulaciones')).data;
    const m = (motivo) => a.porMotivo.find((x) => x.motivoCodigo === motivo);
    const mAntes = (motivo) => antes.anul.porMotivo?.find((x) => x.motivoCodigo === motivo);
    check('HU036 Esc.1 el motivo "Error de digitación" suma una anulación', (m('ERROR_DIGITACION')?.anulaciones ?? 0) === (mAntes('ERROR_DIGITACION')?.anulaciones ?? 0) + 1);
    check('HU036 Esc.3 "Plato con defecto" suma una merma, no una anulación', (m('PLATO_CON_DEFECTO')?.mermas ?? 0) === (mAntes('PLATO_CON_DEFECTO')?.mermas ?? 0) + 1);
    check('HU036 Esc.3 los totales separan anulaciones de mermas', a.totalAnulaciones === (antes.anul.totalAnulaciones ?? 0) + 1 && a.totalMermas === (antes.anul.totalMermas ?? 0) + 1, `${a.totalAnulaciones}/${a.totalMermas}`);
    check('HU036 Esc.2 los motivos van del más frecuente al menos frecuente', a.porMotivo.every((x, i, v) => i === 0 || v[i - 1].total >= x.total));
    check('HU036 Esc.1 el cruce incluye motivo y plato', a.cruce.some((c) => c.motivoCodigo === 'ERROR_DIGITACION' && c.plato === plato.nombre));
    const det = a.detalle.find((x) => x.itemId === i2b.id);
    check('HU036 Esc.5 el detalle trae plato, responsable, estado del ítem y hora', det && det.plato === plato.nombre && det.merma === true && det.estadoAlAnular === 'EN_PREPARACION' && det.responsable && det.fechaHora, JSON.stringify(det));
    check('HU036 Esc.4 un rango sin anulaciones informa que no hay datos', (await http('GET', '/reportes/anulaciones?desde=2000-01-01&hasta=2000-01-02', admin.token)).data.sinDatos === true);

    // ---- Excel (Esc. 6 de HU028, HU029, HU035 y HU036)
    for (const ruta of ['despacho-canal', 'preparacion', 'franjas', 'anulaciones']) {
      const res = await fetch(`${API}/reportes/${ruta}/exportar?${q()}`, { headers: { Authorization: `Bearer ${admin.token}` } });
      const bytes = new Uint8Array(await res.arrayBuffer());
      const esZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // un .xlsx es un zip: empieza con "PK"
      check(`Esc.6 exportar ${ruta} descarga un .xlsx`, res.status === 200 && esZip && /\.xlsx/.test(res.headers.get('content-disposition') ?? ''), `${res.status} ${bytes.length} bytes`);
    }

    // ---- Permisos
    check('Solo el administrador ve los reportes (mozo 403)', (await http('GET', '/reportes/despacho-canal', mozo)).status === 403);
    check('Solo el administrador ve los reportes (expedidor 403)', (await http('GET', '/reportes/anulaciones', exp)).status === 403);
    check('Sin sesión los reportes no se ven (401)', (await http('GET', '/reportes/franjas')).status === 401);
  } catch (e) {
    check('Ejecución sin excepciones', false, e.message);
  } finally {
    try { await despacharItems(creados); } catch { /* limpieza best-effort */ }
    process.exit(results.every(Boolean) ? 0 : 1);
  }
})();
