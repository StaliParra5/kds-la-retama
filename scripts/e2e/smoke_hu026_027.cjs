// Smoke E2E HU026 y HU027: pedido listo por completitud, vista de pase y despacho del pedido (API real)
// Cubre: completitud 1 de 2, despacho incompleto rechazado (pedido e ítem), pedido completo con su hora,
// orden por espera, destino (cliente y dirección), recall que reabre el pedido, despacho con hora y expedidor,
// adición a la mesa (el pedido Listo vuelve a En preparación), permisos y salida del pase.
const { sleep, http, login, loginCompleto, despacharItems, crearMozo, cerrarMesa } = require('./lib.cjs');

(async () => {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push(ok);
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  };
  const creados = [];
  try {
    const mozo = await login('login-pin', { username: 'angie', pin: '1234' });
    const exp = await loginCompleto('login-pin', { username: 'expedidor1', pin: '9012' });
    const admin = await login('login-admin', { username: 'admin', password: 'admin123' });
    const canales = (await http('GET', '/canales', mozo)).data;
    const llevar = canales.find((c) => c.codigo === 'PARA_LLEVAR').id;
    const delivery = canales.find((c) => c.codigo === 'DELIVERY').id;
    const estaciones = (await http('GET', '/estaciones', admin)).data;
    const id = (codigo) => estaciones.find((e) => e.codigo === codigo).id;
    const platos = (await http('GET', '/platos', mozo)).data.filter((p) => p.disponible && p.activo);
    const platoDe = (codigo, n = 0) => platos.filter((p) => p.estacionId === id(codigo))[n];
    const cocFrios = await login('login-pin', { username: 'cocinero1', pin: '5678', estacionId: id('FRIOS') });
    const cocPlancha = await login('login-pin', { username: 'cocinero1', pin: '5678', estacionId: id('PLANCHA') });
    const coc = (item) => (item.estacionId === id('FRIOS') ? cocFrios : cocPlancha);

    const crear = async (canalId, extra, items) => {
      const r = await http('POST', '/pedidos', mozo, { canalId, ...extra, items });
      if (r.status !== 201) throw new Error(`pedido: ${r.status} ${r.data?.mensaje}`);
      creados.push(...r.data.items);
      return r.data;
    };
    const mover = (item, de, a) => http('PATCH', `/items/${item.id}/estado`, coc(item), { estadoActual: de, estadoDestino: a, inicioAnticipado: true });
    // HU024: un ítem puede nacer En espera si su plato es más rápido que otro del pedido
    const listo = async (item) => { await mover(item, item.estadoItem, 'EN_PREPARACION'); return mover(item, 'EN_PREPARACION', 'LISTO'); };
    const enPase = async (pedido) => (await http('GET', '/pase', exp.token)).data.find((p) => p.pedidoId === pedido.id);
    const cliente = { clienteNombre: 'Prueba Pase', clienteTelefono: '955555555' };

    // --- Esc. 1 de HU027 y Esc. 1-2 de HU026: completitud
    const a = await crear(llevar, cliente, [{ platoId: platoDe('FRIOS').id, cantidad: 1 }, { platoId: platoDe('PLANCHA').id, cantidad: 1 }]);
    const [a1, a2] = [a.items.find((i) => i.estacionId === id('FRIOS')), a.items.find((i) => i.estacionId === id('PLANCHA'))];
    check('Un pedido sin ítems listos no aparece en el pase', !(await enPase(a)));
    await listo(a1);
    const p1 = await enPase(a);
    check('HU027 Esc.1 con 1 de 2 listos el pase muestra el pedido incompleto con todos sus ítems',
      p1 && !p1.completo && p1.itemsListos === 1 && p1.itemsVigentes === 2 && p1.items.length === 2, JSON.stringify({ c: p1?.completo, l: p1?.itemsListos, v: p1?.itemsVigentes }));
    check('HU026 Esc.1 el pedido sigue En preparación', p1?.estadoPedido === 'EN_PREPARACION', p1?.estadoPedido);

    // --- Esc. 3 de HU027: no se despacha incompleto
    const inc = await http('POST', `/pedidos/${a.id}/despacho`, exp.token);
    check('HU027 Esc.3 despachar el pedido incompleto se rechaza (409 PEDIDO_INCOMPLETO)', inc.status === 409 && inc.data?.codigo === 'PEDIDO_INCOMPLETO', `${inc.status} ${inc.data?.codigo}`);
    const incItem = await http('PATCH', `/items/${a1.id}/estado`, exp.token, { estadoActual: 'LISTO', estadoDestino: 'DESPACHADO' });
    check('HU027 Esc.3 despachar un ítem suelto del pedido incompleto también se rechaza', incItem.status === 409 && incItem.data?.codigo === 'PEDIDO_INCOMPLETO', `${incItem.status} ${incItem.data?.codigo}`);

    // --- Esc. 2 de HU026: al quedar todo listo el pedido pasa a Listo con su hora
    await listo(a2);
    await sleep(200);
    const p2 = await enPase(a);
    check('HU026 Esc.2 al quedar todos listos el pedido pasa a Listo y completo', p2?.completo && p2.estadoPedido === 'LISTO', JSON.stringify({ c: p2?.completo, e: p2?.estadoPedido }));
    check('HU027 el pase informa la hora en que el pedido quedó completo', Number.isFinite(p2?.fechaListoEpochMs), String(p2?.fechaListoEpochMs));

    // --- Esc. 5 de HU026: un recall reabre el pedido
    const rec = await http('POST', `/items/${a2.id}/recall`, cocPlancha, { estadoActual: 'LISTO' });
    await sleep(200);
    const p3 = await enPase(a);
    check('HU026 Esc.5 un recall reabre el pedido (vuelve a En preparación, sin hora de listo)', rec.status === 200 && p3 && !p3.completo && p3.fechaListoEpochMs == null, `${rec.status} ${p3?.estadoPedido}`);
    await mover(a2, 'EN_PREPARACION', 'LISTO');

    // --- Esc. 5 de HU027: el que más espera va primero
    const b = await crear(llevar, cliente, [{ platoId: platoDe('FRIOS').id, cantidad: 1 }]);
    await listo(b.items[0]);
    await sleep(200);
    const lista = (await http('GET', '/pase', exp.token)).data.map((p) => p.pedidoId);
    check('HU027 Esc.5 el pedido completo desde antes aparece primero', lista.indexOf(a.id) >= 0 && lista.indexOf(a.id) < lista.indexOf(b.id), `${lista.indexOf(a.id)} < ${lista.indexOf(b.id)}`);

    // --- Esc. 6 de HU027: destino de un delivery propio (cliente y dirección)
    const d = await crear(delivery, { clienteNombre: 'Cliente Delivery', clienteTelefono: '955555555', clienteDireccion: 'Av. Prueba 123' }, [{ platoId: platoDe('FRIOS').id, cantidad: 1 }]);
    await listo(d.items[0]);
    const pd = await enPase(d);
    check('HU027 Esc.6 el pase trae el cliente y la dirección del delivery', pd?.items[0]?.clienteNombre === 'Cliente Delivery' && pd.clienteDireccion === 'Av. Prueba 123', `${pd?.items[0]?.clienteNombre} / ${pd?.clienteDireccion}`);

    // --- Esc. 4 de HU026: una adición a la mesa devuelve a En preparación al pedido Listo
    const sufijo = String(Date.now()).slice(-6);
    const mozoSalon = await crearMozo(admin, { username: `adic${sufijo}`, nombre: 'Marco', apellido: 'Salas' });
    const terraza = (await http('GET', '/zonas/todas', admin)).data.find((z) => z.nombre === 'Terraza' && z.activo);
    await http('PUT', `/mozos/${mozoSalon.id}/zonas`, admin, { zonaIds: [terraza.id] });
    const tSalon = await login('login-pin', { username: `adic${sufijo}`, pin: mozoSalon.pin });
    const mesa = (await http('GET', '/zonas', tSalon)).data[0].mesas.find((m) => !m.enAtencion && m.activo);
    await http('POST', `/mesas/${mesa.id}/atencion`, tSalon, { personas: 2 });
    const canalSalon = canales.find((c) => c.codigo === 'SALON').id;
    const crearSalon = async (items) => {
      const r = await http('POST', '/pedidos', tSalon, { canalId: canalSalon, mesaId: mesa.id, items });
      if (r.status !== 201) throw new Error(`pedido de salón: ${r.status} ${r.data?.mensaje}`);
      creados.push(...r.data.items);
      return r.data;
    };
    const original = await crearSalon([{ platoId: platoDe('FRIOS').id, cantidad: 1 }, { platoId: platoDe('PLANCHA').id, cantidad: 1 }]);
    for (const i of original.items) await listo(i);
    await sleep(300);
    check('HU026 Esc.4 el pedido de la mesa está Listo antes de la adición', (await http('GET', `/pedidos/${original.id}`, exp.token)).data.estado === 'LISTO');

    const adicion = await crearSalon([{ platoId: platoDe('FRIOS').id, cantidad: 1 }]);
    await sleep(300);
    const reabierto = (await http('GET', `/pedidos/${original.id}`, exp.token)).data;
    check('HU026 Esc.4 al agregar un ítem el pedido Listo vuelve a En preparación', reabierto.estado === 'EN_PREPARACION', reabierto.estado);
    const paseOriginal = await enPase(original);
    check('HU026 Esc.4 el pase lo muestra incompleto e informa el ítem de la adición que falta',
      paseOriginal && !paseOriginal.completo && paseOriginal.itemsAdicionPendientes === 1 && paseOriginal.fechaListoEpochMs == null,
      JSON.stringify({ c: paseOriginal?.completo, a: paseOriginal?.itemsAdicionPendientes }));
    const retenido = await http('POST', `/pedidos/${original.id}/despacho`, exp.token);
    check('HU026 Esc.4 no se despacha mientras la adición siga en cocina (409 PEDIDO_INCOMPLETO)', retenido.status === 409 && retenido.data?.codigo === 'PEDIDO_INCOMPLETO', `${retenido.status} ${retenido.data?.codigo}`);

    await listo(adicion.items[0]);
    await sleep(300);
    const liberado = (await http('GET', `/pedidos/${original.id}`, exp.token)).data;
    const paseFinal = (await http('GET', '/pase', exp.token)).data;
    check('HU026 Esc.4 cuando la adición queda lista el pedido vuelve a Listo', liberado.estado === 'LISTO', liberado.estado);
    check('HU026 Esc.4 el original y la adición quedan completos en el pase', paseFinal.find((q) => q.pedidoId === original.id)?.completo === true && paseFinal.find((q) => q.pedidoId === adicion.id)?.completo === true);
    const dOriginal = await http('POST', `/pedidos/${original.id}/despacho`, exp.token);
    const dAdicion = await http('POST', `/pedidos/${adicion.id}/despacho`, exp.token);
    check('HU026 Esc.4 ambos pedidos se despachan por separado', dOriginal.status === 200 && dAdicion.status === 200, `${dOriginal.status} ${dAdicion.status}`);
    await cerrarMesa(mesa.id, tSalon, admin);

    // --- Permisos
    check('HU027 el cocinero no consulta el pase (403)', (await http('GET', '/pase', cocFrios)).status === 403);
    check('HU027 el mozo no consulta el pase (403)', (await http('GET', '/pase', mozo)).status === 403);
    check('HU027 el cocinero no despacha pedidos (403)', (await http('POST', `/pedidos/${b.id}/despacho`, cocFrios)).status === 403);

    // --- Esc. 2 y 4 de HU027: despacho con hora y expedidor, el pedido sale del pase
    const ok = await http('POST', `/pedidos/${a.id}/despacho`, exp.token);
    check('HU027 Esc.2 confirmar el despacho del pedido completo responde 200 con todos sus ítems', ok.status === 200 && ok.data.length === 2, `${ok.status} ${ok.data?.length}`);
    await sleep(200);
    const pedido = (await http('GET', `/pedidos/${a.id}`, exp.token)).data;
    check('HU027 Esc.4 todos los ítems quedan Despachados y el pedido Despachado', pedido.estado === 'DESPACHADO' && pedido.items.every((i) => i.estadoItem === 'DESPACHADO'), pedido.estado);
    check('HU027 Esc.2 el pedido registra la hora de despacho', !!pedido.fechaDespacho, String(pedido.fechaDespacho));
    check('HU027 Esc.4 el pedido despachado sale del pase', !(await enPase(a)));
    const otra = await http('POST', `/pedidos/${a.id}/despacho`, exp.token);
    check('Despachar de nuevo un pedido ya despachado se rechaza', otra.status === 409, String(otra.status));
  } catch (e) {
    check('Ejecución sin excepciones', false, e.message);
  } finally {
    try { await despacharItems(creados); } catch { /* limpieza best-effort */ }
    process.exit(results.every(Boolean) ? 0 : 1);
  }
})();
