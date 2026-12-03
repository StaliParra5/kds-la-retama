// Pantalla de Configuración de Cocina (HU024 y HU033).
// Agrupa el interruptor de sincronización automática de platos y la ventana para deshacer
// cambios en cocina bajo una pestaña dedicada del menú de administración.

import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import React, { useState } from 'react';
import { apiClient } from '../api/client';
import { VentanaRecallConfig } from '../components/cocina/VentanaRecallConfig';
import { AdminLayout } from '../components/common/AdminLayout';
import { useToast } from '../context/ToastContext';

interface ConfiguracionCocina {
  ventanaRecallSegundos: number;
  secuenciacionActiva: boolean;
}

export const AdminConfiguracionPage: React.FC = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [guardando, setGuardando] = useState(false);

  const { data, isLoading } = useQuery<ConfiguracionCocina>({
    queryKey: ['configuracion-cocina'],
    queryFn: async () => (await apiClient.get('/configuracion/cocina')).data,
  });

  const secuenciacionActiva = data?.secuenciacionActiva ?? false;

  const alternarSecuenciacion = async () => {
    if (isLoading || guardando) return;
    const nuevoEstado = !secuenciacionActiva;
    setGuardando(true);
    try {
      const resp = await apiClient.put<ConfiguracionCocina>('/configuracion/cocina', {
        secuenciacionActiva: nuevoEstado,
      });
      // Actualizamos la caché al instante para evitar parpadeo en el interruptor
      queryClient.setQueryData(['configuracion-cocina'], resp.data);
      await queryClient.invalidateQueries({ queryKey: ['configuracion-cocina'] });
      showToast(
        nuevoEstado
          ? 'Sincronización activada: aplicará a los nuevos pedidos.'
          : 'Sincronización desactivada. Los platos en espera se liberaron a Pendiente.',
        'success',
      );
    } catch (err) {
      const mensaje = axios.isAxiosError(err) ? err.response?.data?.mensaje : undefined;
      showToast(mensaje ?? 'No se pudo actualizar la configuración de cocina.', 'error');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <AdminLayout anchoMaximo="max-w-4xl">
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="font-headline font-bold text-2xl text-on-surface tracking-tight">
            Configuración de Cocina
          </h1>
          <p className="text-xs font-semibold text-on-surface-variant uppercase tracking-wider mt-1">
            Reglas operativas de preparación y corrección en estaciones
          </p>
        </div>

        {/* HU024 opcional: permite elegir si los platos rápidos esperan al más lento o salen al instante */}
        <section
          data-config-secuenciacion
          className="bg-surface-container-lowest border border-surface-container-high rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex-1 min-w-[240px]">
            <div className="flex items-center gap-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Sincronización de platos en cocina
              </h2>
              <span
                data-estado-secuenciacion={secuenciacionActiva ? 'activa' : 'apagada'}
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                  secuenciacionActiva
                    ? 'bg-secondary/15 text-secondary'
                    : 'bg-surface-container-high text-on-surface-variant'
                }`}
              >
                {secuenciacionActiva ? 'Activada' : 'Desactivada'}
              </span>
            </div>

            <p className="text-sm text-on-surface mt-2">
              {secuenciacionActiva
                ? 'Los platos rápidos de un pedido quedan "En espera" con cuenta regresiva para salir al mismo tiempo que el plato más lento.'
                : 'Todos los platos entran directo como "Pendiente" para empezar a cocinarse al instante, sin esperar al plato más lento.'}
            </p>
            <p className="text-xs text-on-surface-variant mt-1.5">
              {secuenciacionActiva
                ? 'Si la desactivas ahora, cualquier plato que esté "En espera" en cocina pasará a "Pendiente" de inmediato.'
                : 'Si la activas, solo aplicará a los pedidos nuevos; el Pase sigue despachando cuando todo el pedido esté listo.'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={secuenciacionActiva}
            aria-label="Sincronización de platos en cocina"
            data-toggle-secuenciacion
            disabled={isLoading || guardando}
            onClick={() => void alternarSecuenciacion()}
            className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50 ${
              secuenciacionActiva ? 'bg-secondary' : 'bg-outline-variant'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-surface-container-lowest shadow-sm transition-transform ${
                secuenciacionActiva ? 'translate-x-6' : 'translate-x-0.5'
              }`}
            />
          </button>
        </section>

        {/* HU033: ventana en segundos para deshacer un toque accidental en cocina */}
        <VentanaRecallConfig />
      </div>
    </AdminLayout>
  );
};
