// Smoke E2E HU050: crear canales de venta (API real)
// Cubre: alta válida y disponible para pedidos, SLA y umbral obligatorios, nombre y código únicos sin distinguir
// mayúsculas, color parecido a otro canal o al semáforo, agregador fuera del comandero y permisos.
// Los canales de prueba no se borran por la API: se desactivan y luego se eliminan de la base local.
const { http, login, borrarCanalesDePrueba } = require('./lib.cjs');

(async () => {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push(ok);
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
  };
  const admin = await login('login-admin', { username: 'admin', password: 'admin123' });
  const creados = [];
  try {
    const mozo = await login('login-pin', { username: 'angie', pin: '1234' });
    const sufijo = String(Date.now()).slice(-6);
    const base = { nombre: `Canal Prueba ${sufijo}`, codigo: `PRUEBA_${sufijo}`, slaObjetivoMinutos: 25, umbralAmbarPorcentaje: 70, color: '#7e22ce', icono: 'storefront', externo: false };
    const todos = () => http('GET', '/canales/todos', admin).then((r) => r.data);

    // El color debe distinguirse de los canales activos: se prueba con varios hasta que el servidor acepte uno
    const candidatos = ['#7e22ce', '#0e7490', '#be185d', '#4d7c0f', '#92400e', '#334155', '#1e3a8a', '#0f766e', '#a21caf'];
    const crear = async (datos) => {
      let r;
      for (const color of candidatos) {
        r = await http('POST', '/canales', admin, { ...datos, color });
        if (r.status === 201) { creados.push(r.data); return { r, color }; }
        if (!/color/i.test(r.data?.mensaje ?? '')) break;
      }
      return { r, color: null };
    };

    // Esc. 1: alta válida, activo y disponible para pedidos
    const { r, color: libre } = await crear(base);
    check('Esc.1 crear un canal válido responde 201', r.status === 201, `${r.status} ${r.data?.mensaje ?? ''}`);
    check('Esc.1 el canal nace activo con su SLA, umbral, color e ícono', r.data?.activo === true && r.data.slaObjetivoMinutos === 25 && r.data.umbralAmbarPorcentaje === 70 && r.data.color === libre && r.data.icono === 'storefront', JSON.stringify(r.data));
    if (r.status !== 201) throw new Error('sin el canal base no se puede seguir');
    const activos = (await http('GET', '/canales', mozo)).data;
    check('Esc.1 el canal aparece entre los activos del comandero', activos.some((c) => c.codigo === base.codigo));

    // Esc. 2: SLA y umbral obligatorios
    const sinSla = await http('POST', '/canales', admin, { ...base, nombre: `${base.nombre} b`, codigo: `${base.codigo}B`, slaObjetivoMinutos: null });
    check('Esc.2 sin SLA se rechaza indicando el campo', sinSla.status === 400 && /SLA/i.test(sinSla.data?.mensaje ?? ''), `${sinSla.status} ${sinSla.data?.mensaje}`);
    const sinUmbral = await http('POST', '/canales', admin, { ...base, nombre: `${base.nombre} c`, codigo: `${base.codigo}C`, umbralAmbarPorcentaje: null });
    check('Esc.2 sin umbral ámbar se rechaza indicando el campo', sinUmbral.status === 400 && /umbral/i.test(sinUmbral.data?.mensaje ?? ''), `${sinUmbral.status} ${sinUmbral.data?.mensaje}`);
    const umbralAlto = await http('POST', '/canales', admin, { ...base, nombre: `${base.nombre} d`, codigo: `${base.codigo}D`, umbralAmbarPorcentaje: 100 });
    check('Esc.2 un umbral fuera de 1 % a 99 % se rechaza', umbralAlto.status === 400, String(umbralAlto.status));

    // Esc. 3: nombre y código únicos sin distinguir mayúsculas
    const nombreRepetido = await http('POST', '/canales', admin, { ...base, codigo: `${base.codigo}E`, nombre: base.nombre.toUpperCase(), color: '#334155' });
    check('Esc.3 un nombre repetido (otra capitalización) se rechaza', nombreRepetido.status === 400 && /nombre/i.test(nombreRepetido.data?.mensaje ?? ''), `${nombreRepetido.status} ${nombreRepetido.data?.mensaje}`);
    const codigoRepetido = await http('POST', '/canales', admin, { ...base, nombre: `${base.nombre} f`, codigo: base.codigo.toLowerCase(), color: '#334155' });
    check('Esc.3 un código repetido (otra capitalización) se rechaza', codigoRepetido.status === 400 && /código/i.test(codigoRepetido.data?.mensaje ?? ''), `${codigoRepetido.status} ${codigoRepetido.data?.mensaje}`);

    // Esc. 4: color distinguible
    const colorIgual = await http('POST', '/canales', admin, { ...base, nombre: `${base.nombre} g`, codigo: `${base.codigo}G` });
    check('Esc.4 un color igual al de otro canal activo se rechaza', colorIgual.status === 400 && /canal/i.test(colorIgual.data?.mensaje ?? ''), `${colorIgual.status} ${colorIgual.data?.mensaje}`);
    const colorSemaforo = await http('POST', '/canales', admin, { ...base, nombre: `${base.nombre} h`, codigo: `${base.codigo}H`, color: '#c2410c' });
    check('Esc.4 un color parecido al semáforo se rechaza', colorSemaforo.status === 400 && /semáforo/i.test(colorSemaforo.data?.mensaje ?? ''), `${colorSemaforo.status} ${colorSemaforo.data?.mensaje}`);

    // Esc. 5: agregador, fuera del comandero
    const { r: agr } = await crear({ ...base, nombre: `${base.nombre} Agregador`, codigo: `${base.codigo}A`, externo: true });
    check('Esc.5 crear un agregador responde 201 y queda como externo', agr.status === 201 && agr.data?.externo === true, `${agr.status} ${agr.data?.mensaje ?? ''}`);
    if (agr.status === 201) {
      const intento = await http('POST', '/pedidos', mozo, { canalId: agr.data.id, clienteNombre: 'X', items: [{ platoId: (await http('GET', '/platos', mozo)).data.find((p) => p.disponible).id, cantidad: 1 }] });
      check('Esc.5 el comandero no toma pedidos de un agregador (400)', intento.status === 400, `${intento.status} ${intento.data?.mensaje ?? ''}`);
    }

    // Permisos
    check('Solo el administrador crea canales (mozo 403)', (await http('POST', '/canales', mozo, { ...base, nombre: 'Otro', codigo: 'OTRO_X' })).status === 403);
  } catch (e) {
    check('Ejecución sin excepciones', false, e.message);
  } finally {
    // Los canales de prueba no se borran: se desactivan para que no aparezcan en el comandero
    for (const c of creados) await http('PATCH', `/canales/${c.id}/estado`, admin, { activo: false });
    borrarCanalesDePrueba(['PRUEBA_']);
    process.exit(results.every(Boolean) ? 0 : 1);
  }
})();
