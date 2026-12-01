// Smoke E2E HU024: hora de disparo de cada ítem para que todos terminen a la vez (API real)
// Cubre: platos de distinto tiempo (el rápido espera), plato único, mismos tiempos, la cantidad no multiplica el
// tiempo, el ítem en espera exige confirmar el inicio anticipado, el aviso trae la hora como instante absoluto y, al
// llegar la hora de disparo, el motor registra la transición a "Disparar ahora" con el Sistema como responsable (HU022 Esc. 3).
const { execFileSync } = require('child_process');
const { sleep, http, login, vaciarCola, despacharItems } = require('./lib.cjs');

(async () => {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push(ok);
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  };
  const creados = [];
  try {
    const mozo = await login('login-pin', { username: 'angie', pin: '1234' });
    const admin = await login('login-admin', { username: 'admin', password: 'admin123' });
    const canales = (await http('GET', '/canales', mozo)).data;
    const llevar = canales.find((c) => c.codigo === 'PARA_LLEVAR').id;
    const platos = (await http('GET', '/platos', mozo)).data.filter((p) => p.disponible && p.activo);

    // Dos platos de distinto tiempo estándar y, de ser posible, uno repetido de tiempo igual
    const ordenados = [...platos].sort((a, b) => a.tiempoEstandarMinutos - b.tiempoEstandarMinutos);
    const rapido = ordenados[0];
    const lento = ordenados[ordenados.length - 1];
    check('Hay platos de distinto tiempo estándar para la prueba', rapido.tiempoEstandarMinutos < lento.tiempoEstandarMinutos,
      `${rapido.tiempoEstandarMinutos} y ${lento.tiempoEstandarMinutos} min`);

    const crear = async (items) => {
      const r = await http('POST', '/pedidos', mozo, { canalId: llevar, clienteNombre: 'Prueba Disparo', clienteTelefono: '955555555', items });
      if (r.status !== 201) throw new Error(`pedido: ${r.status} ${r.data?.mensaje}`);
      creados.push(...r.data.items);
      return r.data;
    };
    const espera = (item, pedido) => {
      // Diferencia entre la hora de disparo y el envío a cocina, en minutos
      const ms = new Date(item.horaDisparo).getTime() - new Date(pedido.fechaEnvioCocina).getTime();
      return Math.round(ms / 60000);
    };

    // Esc. 1: el plato más lento se dispara al instante y el rápido espera la diferencia
    const p1 = await crear([{ platoId: rapido.id, cantidad: 1 }, { platoId: lento.id, cantidad: 1 }]);
    const iRapido = p1.items.find((i) => i.platoId === rapido.id);
    const iLento = p1.items.find((i) => i.platoId === lento.id);
    check('Esc.1 el plato lento queda Recibido y se dispara al instante', iLento.estadoItem === 'RECIBIDO' && espera(iLento, p1) === 0, `${iLento.estadoItem} +${espera(iLento, p1)}`);
    const esperado = lento.tiempoEstandarMinutos - rapido.tiempoEstandarMinutos;
    check('Esc.1 el plato rápido queda En espera hasta la diferencia de tiempos', iRapido.estadoItem === 'EN_ESPERA' && espera(iRapido, p1) === esperado, `${iRapido.estadoItem} +${espera(iRapido, p1)} (esperado +${esperado})`);

    // El ítem en espera exige confirmar el inicio anticipado (HU014 Esc. 3)
    const estacion = iRapido.estacionId;
    const cocinero = await login('login-pin', { username: 'cocinero1', pin: '5678', estacionId: estacion });
    const sin = await http('PATCH', `/items/${iRapido.id}/estado`, cocinero, { estadoActual: 'EN_ESPERA', estadoDestino: 'EN_PREPARACION' });
    check('Iniciar antes de su hora sin confirmar se rechaza (409)', sin.status === 409 && sin.data?.codigo === 'INICIO_ANTICIPADO_REQUERIDO', `${sin.status} ${sin.data?.codigo}`);

    // El aviso a la estación lleva la hora de disparo como instante absoluto (cuenta regresiva)
    const cola = (await http('GET', `/estaciones/${estacion}/cola`, cocinero)).data.find((i) => i.id === iRapido.id);
    check('Esc.5 la cola trae el estado En espera y la hora de disparo absoluta', cola?.estado === 'EN_ESPERA' && Number.isFinite(cola?.horaDisparoEpochMs), JSON.stringify({ e: cola?.estado, t: cola?.horaDisparoEpochMs }));

    // Esc. 2: plato único
    const p2 = await crear([{ platoId: lento.id, cantidad: 1 }]);
    check('Esc.2 un plato único se dispara al instante', p2.items[0].estadoItem === 'RECIBIDO' && espera(p2.items[0], p2) === 0);

    // Esc. 3: mismos tiempos
    const p3 = await crear([{ platoId: lento.id, cantidad: 1 }, { platoId: lento.id, cantidad: 2 }]);
    check('Esc.3 con el mismo tiempo ambos se disparan al instante', p3.items.every((i) => i.estadoItem === 'RECIBIDO' && espera(i, p3) === 0));

    // Esc. 4: la cantidad no multiplica el tiempo estándar
    const p4 = await crear([{ platoId: rapido.id, cantidad: 3 }, { platoId: lento.id, cantidad: 1 }]);
    const i4 = p4.items.find((i) => i.platoId === rapido.id);
    check('Esc.4 la cantidad no multiplica el tiempo estándar', espera(i4, p4) === esperado, `+${espera(i4, p4)} (esperado +${esperado})`);

    // Historial: el ítem en espera nace En espera, con su motivo
    const hist = (await http('GET', `/items/${iRapido.id}/historial`, admin)).data;
    check('El historial registra el ítem como En espera desde su creación', hist[0]?.estadoDestino === 'EN_ESPERA', hist[0]?.estadoDestino);

    // HU022 Esc. 3: la hora de disparo se adelanta en la base para no esperar 8 minutos; la tarea del motor corre cada 5 s
    execFileSync('docker', ['exec', 'kds-postgres', 'psql', '-U', 'kds_user', '-d', 'kds_db', '-qtAc',
      `UPDATE detalles_pedido SET hora_disparo = now() + interval '2 seconds' WHERE id = ${iRapido.id}`], { stdio: 'ignore' });
    let disparo = null;
    for (let i = 0; i < 40 && !disparo; i++) {
      await sleep(500);
      disparo = (await http('GET', `/items/${iRapido.id}/historial`, admin)).data.find((t) => t.estadoDestino === 'DISPARAR_AHORA');
    }
    check('HU022 Esc.3 al llegar la hora de disparo el motor registra la transición a "Disparar ahora"', !!disparo && disparo.estadoOrigen === 'EN_ESPERA', JSON.stringify(disparo ?? null));
    check('HU022 Esc.3 el responsable de esa transición figura como "Sistema"', disparo?.responsable === 'Sistema' && disparo.rolResponsable == null, `${disparo?.responsable} / ${disparo?.rolResponsable}`);
    await sleep(6500); // más de un ciclo de la tarea: no debe repetirse
    const veces = (await http('GET', `/items/${iRapido.id}/historial`, admin)).data.filter((t) => t.estadoDestino === 'DISPARAR_AHORA').length;
    check('HU022 Esc.3 la transición se registra una sola vez por ítem', veces === 1, `${veces} registro(s)`);
    const enEspera = (await http('GET', `/estaciones/${iRapido.estacionId}/cola`, await login('login-pin', { username: 'cocinero1', pin: '5678', estacionId: iRapido.estacionId }))).data.find((i) => i.id === iRapido.id);
    check('El ítem sigue En espera tras el registro (solo la hora de disparo llegó)', enEspera?.estado === 'EN_ESPERA', enEspera?.estado);
  } catch (e) {
    check('Ejecución sin excepciones', false, e.message);
  } finally {
    try { await despacharItems(creados); } catch { /* limpieza best-effort */ }
    process.exit(results.every(Boolean) ? 0 : 1);
  }
})();
