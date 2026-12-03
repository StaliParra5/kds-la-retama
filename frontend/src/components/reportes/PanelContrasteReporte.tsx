// Cajita de filtros de contraste + gráfica y métricas comparativas especiales (zona inferior derecha).
// Evalúa los elementos seleccionados en la tabla izquierda frente a día de semana, turno horario, canal o fecha.
import { useQuery } from '@tanstack/react-query';
import axios from 'axios';
import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../../api/client';
import { kdsThemeTokens } from '../../theme/kdsTheme';
import type { ContrasteReporte, DimensionContraste } from '../../types/reportes';
import { type RangoFechas, rangoInvalido } from './FiltrosReporte';

export interface OpcionDimension {
  codigo: DimensionContraste;
  etiqueta: string;
  icono: string;
}

interface Props {
  tipo: 'preparacion' | 'despacho-canal' | 'franjas' | 'anulaciones';
  rango: RangoFechas;
  opciones: OpcionDimension[];
  dimension: DimensionContraste;
  onCambiarDimension: (d: DimensionContraste) => void;
  seleccionados: string[];
  onLimpiarSeleccion: () => void;
  extraParams?: Record<string, string | number | undefined>;
}

export const PanelContrasteReporte: React.FC<Props> = ({
  tipo,
  rango,
  opciones,
  dimension,
  onCambiarDimension,
  seleccionados,
  onLimpiarSeleccion,
  extraParams = {},
}) => {
  const color = kdsThemeTokens.chart;
  const idsParam = seleccionados.length > 0 ? seleccionados.join(',') : undefined;
  const invalido = rangoInvalido(rango) || rango.desde === '' || rango.hasta === '';

  const { data, isLoading, error, refetch } = useQuery<ContrasteReporte>({
    queryKey: [
      'reporte-contraste',
      tipo,
      rango.desde,
      rango.hasta,
      dimension,
      idsParam,
      extraParams,
    ],
    queryFn: async () =>
      (
        await apiClient.get(`/reportes/${tipo}/contraste`, {
          params: { ...rango, dimension, ids: idsParam, ...extraParams },
        })
      ).data,
    enabled: !invalido,
  });

  const mensajeError = error
    ? axios.isAxiosError(error)
      ? (error.response?.data?.mensaje ?? 'No se pudo cargar el análisis de contraste.')
      : 'No se pudo cargar el análisis de contraste.'
    : null;

  const esTiempo = tipo === 'preparacion' || tipo === 'despacho-canal';
  const formatearValor = (v: number | null | undefined) =>
    v == null ? '—' : esTiempo ? `${v.toFixed(1)} min` : `${Math.round(v)}`;

  return (
    <div className="flex flex-col gap-3">
      {/* Cajita de filtros para elegir el tipo de reporte de contraste */}
      <div
        data-caja-contraste
        className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 shadow-sm"
      >
        <fieldset
          className="flex flex-wrap items-center gap-1.5 border-0 p-0 m-0"
          aria-label="Tipo de contraste"
        >
          {opciones.map((op) => {
            const activo = op.codigo === dimension;
            return (
              <button
                key={op.codigo}
                type="button"
                data-dimension-contraste={op.codigo}
                aria-pressed={activo}
                onClick={() => onCambiarDimension(op.codigo)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  activo
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">{op.icono}</span>
                {op.etiqueta}
              </button>
            );
          })}
        </fieldset>

        <div className="flex items-center gap-2">
          <span
            data-resumen-seleccion
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
              seleccionados.length > 0
                ? 'bg-primary/10 text-primary'
                : 'bg-surface-container-low text-on-surface-variant'
            }`}
          >
            {seleccionados.length > 0
              ? `${seleccionados.length} ${seleccionados.length === 1 ? 'seleccionado' : 'seleccionados'}`
              : 'Vista general'}
          </span>
          {seleccionados.length > 0 && (
            <button
              type="button"
              data-limpiar-seleccion
              onClick={onLimpiarSeleccion}
              className="text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              Limpiar
            </button>
          )}
        </div>
      </div>

      {/* Gráfica y datos especiales de contraste */}
      <section
        data-panel-contraste
        className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4 flex flex-col gap-3"
      >
        {isLoading ? (
          <div className="animate-pulse flex flex-col gap-3">
            <div className="h-4 w-56 rounded bg-surface-container" />
            <div className="h-56 rounded-lg bg-surface-container" />
            <div className="h-10 rounded-lg bg-surface-container" />
          </div>
        ) : mensajeError ? (
          <div className="p-4 rounded-xl bg-error-container text-on-error-container text-xs font-semibold flex items-center justify-between gap-2">
            <span>{mensajeError}</span>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3 py-1 rounded-lg bg-error text-on-error font-bold cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        ) : !data || data.sinDatos ? (
          <div className="py-10 text-center text-on-surface-variant flex flex-col items-center gap-2">
            <span className="material-symbols-outlined text-[36px] text-outline/60">
              compare_arrows
            </span>
            <p className="text-sm font-bold text-on-surface">Sin datos para este contraste</p>
            <p className="text-xs">
              La selección actual no registra actividad suficiente para comparar en esta dimensión.
            </p>
            {seleccionados.length > 0 && (
              <button
                type="button"
                onClick={onLimpiarSeleccion}
                className="mt-1 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-bold cursor-pointer"
              >
                Limpiar selección
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                Contraste por {data.etiquetaDimension.toLowerCase()} · {data.etiquetaSeleccion}
              </h2>
              <span className="text-[11px] font-semibold text-on-surface-variant">
                vs {data.etiquetaReferencia}
              </span>
            </div>

            <div className="h-60" data-grafico-contraste>
              <ResponsiveContainer width="100%" height="100%">
                {esTiempo ? (
                  <LineChart data={data.series} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid stroke={color.rejilla} strokeDasharray="3 3" />
                    <XAxis dataKey="etiqueta" stroke={color.texto} tick={{ fontSize: 11 }} />
                    <YAxis stroke={color.texto} tick={{ fontSize: 11 }} unit="m" />
                    <Tooltip
                      formatter={(val) =>
                        typeof val === 'number' ? `${val.toFixed(1)} min` : String(val ?? '')
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line
                      type="monotone"
                      dataKey="valorSeleccion"
                      name={data.etiquetaSeleccion}
                      stroke={color.incumple}
                      strokeWidth={2.5}
                      dot={{ r: 3.5 }}
                      activeDot={{ r: 5 }}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="valorReferencia"
                      name={data.etiquetaReferencia}
                      stroke={color.serie}
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={{ r: 2.5 }}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="valorObjetivo"
                      name={data.etiquetaObjetivo}
                      stroke={color.cumple}
                      strokeWidth={2}
                      strokeDasharray="2 3"
                      dot={false}
                      connectNulls
                    />
                  </LineChart>
                ) : (
                  <BarChart data={data.series} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid stroke={color.rejilla} strokeDasharray="3 3" />
                    <XAxis dataKey="etiqueta" stroke={color.texto} tick={{ fontSize: 11 }} />
                    <YAxis stroke={color.texto} allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar
                      dataKey="valorSeleccion"
                      name={data.etiquetaSeleccion}
                      fill={color.serie}
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="valorReferencia"
                      name={data.etiquetaReferencia}
                      fill={color.incumple}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>

            {data.resumenEspecial && (
              <div className="flex flex-col gap-2 pt-2 border-t border-surface-container-high">
                <div className="flex flex-wrap gap-2">
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-error/10 text-error">
                    Pico {data.resumenEspecial.picoEtiqueta}:{' '}
                    {formatearValor(data.resumenEspecial.picoValor)}
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-secondary/10 text-secondary">
                    Menor {data.resumenEspecial.valleEtiqueta}:{' '}
                    {formatearValor(data.resumenEspecial.valleValor)}
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-primary/10 text-primary">
                    Brecha medible: +{formatearValor(data.resumenEspecial.brechaValor)}
                  </span>
                </div>
                <p data-hallazgo-contraste className="text-xs text-on-surface-variant font-medium">
                  {data.resumenEspecial.hallazgoPrincipal}
                </p>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
