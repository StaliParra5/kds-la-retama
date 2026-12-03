// Pantalla de Pase (decisión D9, HU026 y HU027)
// - Lista los pedidos con al menos un ítem listo, con TODOS sus ítems: los que faltan en cocina se resaltan
//   y una barra muestra cuántos están listos (HU027 Esc. 1).
// - El pedido se despacha completo con "Confirmar despacho" (Esc. 2 y 4); incompleto no se puede (Esc. 3).
// - Orden: primero los completos, el que más espera arriba (Esc. 5); luego los incompletos por antigüedad.
// - El destino indica mesa y zona, cliente o dirección de entrega, y el número de orden del agregador (Esc. 6).
// - Se actualiza en tiempo real: un pedido que queda completo se destaca sin recargar (HU026 Esc. 6).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useRelojServidor } from '../api/reloj';
import { useRecargaAgrupada, useTiempoReal } from '../api/tiempoReal';
import { CanalFranja } from '../components/cocina/CanalFranja';
import { Cronometro } from '../components/cocina/Cronometro';
import { TarjetaSemaforo } from '../components/cocina/TarjetaSemaforo';
import { IndicadorConexion } from '../components/common/IndicadorConexion';
import { CLAVE_ESTADO_SISTEMA, IndicadorInternet } from '../components/common/IndicadorInternet';
import { AvisoError, Modal } from '../components/common/Modal';
import { TopAppBar } from '../components/common/TopAppBar';
import { useToast } from '../context/ToastContext';
import type { ItemCocina, PasePedido } from '../types';
import { destinoPedido, ESTILO_ESTADO } from '../utils/cocina';

const CLAVE_PASE = ['pase'];

export const PasePage: React.FC = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [enCurso, setEnCurso] = useState<number | null>(null);
  const [porConfirmar, setPorConfirmar] = useState<PasePedido | null>(null);
  const [errorDespacho, setErrorDespacho] = useState<string | null>(null);
  // HU025 Esc. 3: el semáforo y el cronómetro del pase usan la hora del servidor, como en cocina
  useRelojServidor();

  const {
    data: pedidos = [],
    isLoading,
    isError,
  } = useQuery<PasePedido[]>({
    queryKey: CLAVE_PASE,
    queryFn: async () => (await apiClient.get('/pase')).data,
  });

  // Cada cambio de ítem o de pedido en cualquier estación recarga el pase
  const recargar = useRecargaAgrupada(CLAVE_PASE);
  // HU025 Esc. 4: un cambio de SLA, umbral o apariencia de un canal también recarga la lista
  const { conectado, rechazo } = useTiempoReal({
    destinos: ['/topic/items', '/topic/pedidos', '/topic/canales', '/topic/sistema'],
    // HU018: el aviso de internet solo actualiza su consulta; lo demás recarga los pedidos por entregar
    alMensaje: (destino, cuerpo) => {
      if (destino === '/topic/sistema') queryClient.setQueryData(CLAVE_ESTADO_SISTEMA, cuerpo);
      else recargar();
    },
    alConectar: () => {
      recargar();
      queryClient.invalidateQueries({ queryKey: CLAVE_ESTADO_SISTEMA });
    },
  });

  const despachar = async (pedido: PasePedido) => {
    setEnCurso(pedido.pedidoId);
    setErrorDespacho(null);
    try {
      await apiClient.post(`/pedidos/${pedido.pedidoId}/despacho`);
      // Una recarga en vuelo leída antes del despacho no debe devolver el pedido a la lista
      await queryClient.cancelQueries({ queryKey: CLAVE_PASE });
      queryClient.setQueryData<PasePedido[]>(CLAVE_PASE, (prev) =>
        prev?.filter((p) => p.pedidoId !== pedido.pedidoId),
      );
      setPorConfirmar(null);
      showToast(`${pedido.codigoPedido} despachado.`, 'success');
    } catch (err) {
      const respuesta = axios.isAxiosError(err) ? err.response : undefined;
      setErrorDespacho(respuesta?.data?.mensaje ?? `No se pudo despachar ${pedido.codigoPedido}.`);
      // El pedido cambió mientras tanto (un recall, una anulación): se muestra su estado vigente
      queryClient.invalidateQueries({ queryKey: CLAVE_PASE });
    } finally {
      setEnCurso(null);
    }
  };

  const completos = pedidos.filter((p) => p.completo).length;

  return (
    <div className="min-h-screen flex flex-col bg-background font-sans text-on-surface">
      <TopAppBar />

      <div className="bg-surface-container-lowest border-b border-surface-container-high px-4 lg:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="material-symbols-outlined text-[28px] text-secondary">
              room_service
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Pase
              </p>
              <h2 className="font-headline font-extrabold text-xl">Pedidos por despachar</h2>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {/* HU020: el expedidor registra aquí los pedidos recibidos por WhatsApp, teléfono o un agregador */}
            <Link
              to="/pase/externo"
              data-registrar-externo
              className="min-h-[44px] px-4 inline-flex items-center gap-2 rounded-xl bg-primary text-on-primary text-xs font-bold"
            >
              <span className="material-symbols-outlined text-[18px]">add_call</span>
              Registrar reparto / teléfono
            </Link>
            <span data-resumen-pase className="text-xs font-bold text-on-surface-variant">
              {pedidos.length} {pedidos.length === 1 ? 'pedido' : 'pedidos'} · {completos}{' '}
              {completos === 1 ? 'completo' : 'completos'}
            </span>
            {/* HU038 Esc. 5 y 6: misma insignia de conexión que la estación; el pase no se bloquea (sus acciones se reintentan) */}
            <div className="flex flex-col items-end gap-1">
              <IndicadorConexion conectado={conectado} />
              {/* HU018: "Sin internet" debajo, solo cuando falta */}
              <IndicadorInternet />
            </div>
          </div>
        </div>
      </div>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 lg:p-6">
        {rechazo && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl border border-error/40 bg-error/10 text-sm font-semibold text-error"
          >
            Sin actualizaciones en tiempo real: {rechazo}
          </div>
        )}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-40 bg-surface-container rounded-2xl" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-6 rounded-2xl border border-error/40 bg-error/10 text-error font-bold text-center">
            No se pudo cargar el pase.
          </div>
        ) : pedidos.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center text-on-surface-variant">
            <span className="material-symbols-outlined text-[64px] text-outline/60 mb-3">
              done_all
            </span>
            <p className="font-headline text-2xl font-extrabold text-on-surface">
              Sin pedidos por despachar
            </p>
            <p className="text-sm mt-1">Los pedidos con platos listos aparecerán aquí.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {pedidos.map((pedido) => (
              <TarjetaPase
                key={pedido.pedidoId}
                pedido={pedido}
                ocupado={enCurso === pedido.pedidoId}
                onDespachar={() => {
                  setErrorDespacho(null);
                  setPorConfirmar(pedido);
                }}
              />
            ))}
          </div>
        )}
      </main>

      {porConfirmar && (
        <Modal
          icono="room_service"
          titulo={`Despachar ${porConfirmar.codigoPedido}`}
          onCerrar={() => setPorConfirmar(null)}
        >
          <div className="p-6 flex flex-col gap-4">
            {errorDespacho && <AvisoError texto={errorDespacho} />}
            <p className="text-sm text-on-surface">
              Se despacharán los {porConfirmar.itemsListos}{' '}
              {porConfirmar.itemsListos === 1 ? 'plato' : 'platos'} del pedido
              {destinoPedido(porConfirmar.items[0])
                ? ` (${destinoPedido(porConfirmar.items[0])})`
                : ''}
              . Se registrará la hora y quién lo despacha.
            </p>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-container-high">
              <button
                type="button"
                onClick={() => setPorConfirmar(null)}
                className="px-4 py-2 text-xs font-bold text-on-surface-variant hover:text-on-surface rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                data-confirmar-despacho
                onClick={() => void despachar(porConfirmar)}
                disabled={enCurso !== null}
                className="px-5 py-2.5 bg-secondary text-on-secondary text-xs font-bold rounded-lg shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {enCurso !== null ? 'Despachando...' : 'Confirmar despacho'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

const TarjetaPase: React.FC<{
  pedido: PasePedido;
  ocupado: boolean;
  onDespachar: () => void;
}> = ({ pedido, ocupado, onDespachar }) => {
  // Los datos del pedido viajan en cada ítem; todos los de un pedido comparten canal, mesa y cliente
  const base: ItemCocina = pedido.items[0];
  const faltan = pedido.itemsVigentes - pedido.itemsListos;
  // HU026 Esc. 4: con todos sus ítems listos, el pedido espera una adición de la mesa que sigue en cocina
  const esperaAdicion =
    !pedido.completo && faltan === 0 && (pedido.itemsAdicionPendientes ?? 0) > 0;
  const destino = destinoPedido(base);
  const porcentaje =
    pedido.itemsVigentes > 0 ? (pedido.itemsListos / pedido.itemsVigentes) * 100 : 0;
  const envioMs = base.envioCocinaEpochMs ?? new Date(base.fechaEnvioCocina).getTime();

  return (
    // HU015/HU025: misma franja de canal y mismo marco de semáforo que en la estación (HU015 Esc. 5)
    <TarjetaSemaforo
      codigoPedido={pedido.codigoPedido}
      envioMs={envioMs}
      slaMinutos={base.canalSlaMinutos}
      umbralAmbar={base.canalUmbralAmbar}
      ambarMinutos={base.canalAmbarMinutos}
    >
      <CanalFranja
        codigo={base.canalCodigo}
        nombre={base.canalNombre}
        color={base.canalColor}
        icono={base.canalIcono}
      />
      <header className="px-4 py-3 bg-surface-container-low border-b border-surface-container-high flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-base font-extrabold text-primary">{pedido.codigoPedido}</p>
          {destino && (
            <p data-destino className="text-xs font-semibold text-on-surface-variant mt-0.5">
              {destino}
            </p>
          )}
          {pedido.clienteDireccion && (
            <p data-direccion className="text-xs text-on-surface-variant mt-0.5">
              {pedido.clienteDireccion}
            </p>
          )}
          {/* HU020 Esc. 3: número de orden del agregador junto al código del pedido */}
          {base.numeroOrdenExterno && (
            <p data-orden-externo className="text-xs font-bold text-on-surface mt-0.5">
              Orden {base.canalNombre}: {base.numeroOrdenExterno}
            </p>
          )}
        </div>
        <Cronometro
          envioMs={envioMs}
          slaMinutos={base.canalSlaMinutos}
          umbralAmbar={base.canalUmbralAmbar}
          ambarMinutos={base.canalAmbarMinutos}
        />
      </header>

      {/* HU027 Esc. 1: completitud del pedido */}
      <div
        data-pase-pedido={pedido.pedidoId}
        data-completo={pedido.completo}
        className={`px-4 py-2 flex flex-col gap-1.5 ${
          pedido.completo ? 'bg-secondary/10' : 'bg-tertiary/10'
        }`}
      >
        <p
          data-completitud
          className={`text-xs font-bold flex items-center gap-1.5 ${
            pedido.completo ? 'text-secondary' : 'text-tertiary'
          }`}
        >
          <span className="material-symbols-outlined text-[16px]">
            {pedido.completo ? 'check_circle' : 'hourglass_top'}
          </span>
          {pedido.completo
            ? 'Pedido completo'
            : esperaAdicion
              ? `Esperando la adición de la mesa (${pedido.itemsAdicionPendientes} ${pedido.itemsAdicionPendientes === 1 ? 'plato' : 'platos'} en cocina)`
              : `${pedido.itemsListos} de ${pedido.itemsVigentes} listos · faltan ${faltan}`}
        </p>
        <div className="h-1.5 rounded-full bg-surface-container-high overflow-hidden">
          <div
            className={`h-full ${pedido.completo ? 'bg-secondary' : 'bg-tertiary'}`}
            style={{ width: `${porcentaje}%` }}
          />
        </div>
      </div>

      <ul className="p-3 flex flex-col gap-2">
        {pedido.items.map((item) => {
          const listo = item.estado === 'LISTO';
          return (
            <li
              key={item.id}
              data-item={item.id}
              data-listo={listo}
              className={`rounded-xl border px-3 py-2.5 flex items-center justify-between gap-3 ${
                listo ? 'border-secondary/40 bg-secondary/5' : 'border-tertiary/50 bg-tertiary/10'
              }`}
            >
              <div className="min-w-0">
                <p className="font-bold text-base leading-tight">
                  <span className="font-mono text-primary mr-1.5">{item.cantidad}×</span>
                  {item.platoNombre}
                </p>
                <p className="text-xs font-semibold text-on-surface-variant mt-0.5">
                  {item.estacionNombre}
                  {item.modificadores ? ` · ${item.modificadores}` : ''}
                </p>
              </div>
              <span
                className={`shrink-0 px-2 py-1 rounded-lg text-[11px] font-extrabold uppercase tracking-wide ${ESTILO_ESTADO[item.estado].clase}`}
              >
                {listo ? 'Listo' : `Falta · ${ESTILO_ESTADO[item.estado].etiqueta}`}
              </span>
            </li>
          );
        })}
      </ul>

      <footer className="px-3 pb-3">
        <button
          type="button"
          data-despachar-pedido={pedido.pedidoId}
          onClick={onDespachar}
          disabled={!pedido.completo || ocupado}
          title={pedido.completo ? undefined : 'El pedido aún tiene platos en cocina'}
          className="w-full min-h-[44px] rounded-xl bg-secondary text-on-secondary text-xs font-extrabold uppercase tracking-wide disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          {pedido.completo ? 'Confirmar despacho' : 'Espere a que esté completo'}
        </button>
      </footer>
    </TarjetaSemaforo>
  );
};
