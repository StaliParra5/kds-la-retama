// Reporte de preparación por plato y estación con tablero de 3 zonas, Macro KPIs y contraste interactivo.
// Muestra a la izquierda los platos ordenados por mayor atraso con selección múltiple, arriba a la derecha
// el Top 10 crítico y abajo la cajita de contraste por día de semana, turno horario, canal o fecha.
import { useQuery } from '@tanstack/react-query';
import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiClient } from '../api/client';
import { BotonExportar } from '../components/reportes/BotonExportar';
import { FiltrosReporte, rangoInicial } from '../components/reportes/FiltrosReporte';
import {
  claseTd,
  claseTh,
  EstadoConsulta,
  LayoutReporte,
  Tabla,
} from '../components/reportes/LayoutReporte';
import {
  type OpcionDimension,
  PanelContrasteReporte,
} from '../components/reportes/PanelContrasteReporte';
import { TarjetaKpi } from '../components/reportes/TarjetaKpi';
import { kdsThemeTokens } from '../theme/kdsTheme';
import type { Estacion } from '../types';
import type { DimensionContraste, Preparacion } from '../types/reportes';
import { alternarSeleccion, minutos, porcentaje, useReporte } from '../utils/reportes';

const DIMENSIONES_PREPARACION: OpcionDimension[] = [
  { codigo: 'DIA_SEMANA', etiqueta: 'Por día de semana', icono: 'calendar_today' },
  { codigo: 'TURNO', etiqueta: 'Por turno horario', icono: 'schedule' },
  { codigo: 'CANAL', etiqueta: 'Por canal de venta', icono: 'storefront' },
  { codigo: 'EVOLUCION_DIARIA', etiqueta: 'Evolución diaria', icono: 'show_chart' },
];

export const AdminReportePreparacionPage: React.FC = () => {
  const [rango, setRango] = useState(rangoInicial);
  const [estacionId, setEstacionId] = useState('');
  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [dimension, setDimension] = useState<DimensionContraste>('DIA_SEMANA');
  const [verTodos, setVerTodos] = useState(false);

  const { data, isLoading, invalido, mensajeError, refetch } = useReporte<Preparacion>(
    'preparacion',
    rango,
    { estacionId: estacionId || undefined },
  );
  const { data: estaciones = [] } = useQuery<Estacion[]>({
    queryKey: ['estaciones'],
    queryFn: async () => (await apiClient.get('/estaciones')).data,
  });

  const color = kdsThemeTokens.chart;
  const platos = data?.platos ?? [];
  const platosGrafico = verTodos ? platos : platos.slice(0, 10);
  const macro = data?.macro;
  const cumplimiento = macro?.cumplimientoPct ?? 0;

  return (
    <LayoutReporte
      titulo="Preparación por plato y estación"
      subtitulo="Control de tiempos reales frente al estándar de cocina y contraste por servicio"
      acciones={
        <>
          <FiltrosReporte
            rango={rango}
            onCambio={(nuevo) => {
              setRango(nuevo);
              setSeleccionados([]);
            }}
          >
            <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              Estación
              <select
                data-filtro-estacion
                value={estacionId}
                onChange={(e) => {
                  setEstacionId(e.target.value);
                  setSeleccionados([]);
                }}
                className="min-h-[44px] px-3 bg-surface-container-lowest border border-outline-variant rounded-lg text-sm text-on-surface"
              >
                <option value="">Todas</option>
                {estaciones.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </select>
            </label>
          </FiltrosReporte>
          <BotonExportar
            url="/reportes/preparacion/exportar"
            params={{
              ...rango,
              estacionId: estacionId || undefined,
              dimension,
              ids: seleccionados.join(',') || undefined,
            }}
            nombreArchivo="preparacion-por-plato.xlsx"
            deshabilitado={invalido || !data || data.sinDatos}
          />
        </>
      }
    >
      <EstadoConsulta
        cargando={isLoading && !invalido}
        error={mensajeError}
        sinDatos={data?.sinDatos}
        mensaje={data?.mensaje}
        onReintentar={() => refetch()}
      />

      {data && !data.sinDatos && (
        <>
          {/* Tira de Macro KPIs medibles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <TarjetaKpi
              etiqueta="Dentro del estándar"
              valor={porcentaje(cumplimiento)}
              detalle={`${macro?.totalRegistros ?? 0} platos preparados`}
              tono={cumplimiento >= 80 ? 'bueno' : cumplimiento >= 55 ? 'alerta' : 'critico'}
            />
            <TarjetaKpi
              etiqueta="Real vs estándar"
              valor={minutos(macro?.promedioReal ?? data.platoMasLento?.realMin ?? 0)}
              detalle={`Estándar ponderado: ${minutos(macro?.promedioObjetivo ?? 0)}`}
              tono={(macro?.desviacionPct ?? 0) > 20 ? 'critico' : 'neutro'}
            />
            <TarjetaKpi
              etiqueta="Turno más lento"
              valor={macro?.turnoCritico ?? '—'}
              detalle={
                data.estacionMasLenta
                  ? `Estación crítica: ${data.estacionMasLenta.estacion}`
                  : undefined
              }
              tono="alerta"
            />
            <TarjetaKpi
              etiqueta="Día crítico"
              valor={macro?.diaCritico ?? '—'}
              detalle={data.platoMasLento ? `Mayor atraso: ${data.platoMasLento.plato}` : undefined}
              tono="critico"
            />
          </div>

          {/* Cuerpo en 3 zonas según boceto: Tabla izquierda | Gráfica + Cajita + Contraste derecha */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Zona izquierda: tabla seleccionable ordenada por mayor desviación */}
            <div className="xl:col-span-5 flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  Platos por nivel de atraso ({platos.length})
                </span>
                <span className="text-[11px] text-on-surface-variant">
                  Marque filas para contrastar
                </span>
              </div>
              <Tabla datos="preparacion">
                <thead>
                  <tr>
                    <th className={`${claseTh} w-9`}>
                      <input
                        type="checkbox"
                        aria-label={
                          seleccionados.length > 0
                            ? 'Limpiar selección de platos'
                            : 'Seleccionar platos visibles para contrastar'
                        }
                        checked={seleccionados.length > 0}
                        onChange={() =>
                          setSeleccionados(
                            seleccionados.length > 0
                              ? []
                              : Array.from(new Set(platos.map((p) => String(p.platoId)))).slice(
                                  0,
                                  50,
                                ),
                          )
                        }
                        className="w-4 h-4 accent-primary cursor-pointer"
                      />
                    </th>
                    <th className={claseTh}>Plato</th>
                    <th className={claseTh}>Real / Est.</th>
                    <th className={`${claseTh} text-right`}>Desviación</th>
                  </tr>
                </thead>
                <tbody>
                  {platos.map((p) => {
                    const idStr = String(p.platoId);
                    const marcado = seleccionados.includes(idStr);
                    return (
                      <tr
                        key={`${p.platoId}-${p.estacionId}`}
                        data-fila-plato={p.plato}
                        data-supera-estandar={p.superaEstandar}
                        onClick={() => setSeleccionados((prev) => alternarSeleccion(prev, idStr))}
                        className={`cursor-pointer transition-colors hover:bg-surface-container-low ${
                          marcado ? 'bg-primary/10' : p.superaEstandar ? 'bg-error/5' : ''
                        }`}
                      >
                        <td className={claseTd}>
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar ${p.plato}`}
                            checked={marcado}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() =>
                              setSeleccionados((prev) => alternarSeleccion(prev, idStr))
                            }
                            className="w-4 h-4 accent-primary cursor-pointer"
                          />
                        </td>
                        <td className={claseTd}>
                          <p className="font-bold text-on-surface leading-tight">{p.plato}</p>
                          <p className="text-[11px] text-on-surface-variant">
                            {p.estacion} · {p.items} {p.items === 1 ? 'plato' : 'platos'}
                          </p>
                        </td>
                        <td className={`${claseTd} font-mono text-xs whitespace-nowrap`}>
                          <span className="font-bold">{p.realMin.toFixed(1)}</span>
                          <span className="text-on-surface-variant">
                            {' '}
                            / {p.estandarMin.toFixed(0)} m
                          </span>
                        </td>
                        <td className={`${claseTd} text-right`}>
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold font-mono ${
                              p.superaEstandar
                                ? 'bg-error text-on-error'
                                : p.desviacionPct > 0
                                  ? 'bg-tertiary/15 text-tertiary'
                                  : 'bg-secondary/15 text-secondary'
                            }`}
                          >
                            {p.desviacionPct > 0 ? '+' : ''}
                            {p.desviacionPct.toFixed(0)} %
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Tabla>
            </div>

            {/* Zona derecha apilada: Gráfica principal arriba + Cajita y contraste abajo */}
            <div className="xl:col-span-7 flex flex-col gap-4">
              <section className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                    {verTodos
                      ? `Todos los platos (${platos.length})`
                      : `Top ${Math.min(10, platos.length)} platos con mayor desviación`}
                  </h2>
                  {platos.length > 10 && (
                    <button
                      type="button"
                      data-toggle-top-platos
                      onClick={() => setVerTodos((prev) => !prev)}
                      className="text-xs font-bold text-primary hover:underline cursor-pointer"
                    >
                      {verTodos ? 'Ver Top 10 críticos' : `Ver todos (${platos.length})`}
                    </button>
                  )}
                </div>
                <div
                  style={{ height: Math.max(240, platosGrafico.length * 32) }}
                  data-grafico-reporte
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={platosGrafico}
                      margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid stroke={color.rejilla} strokeDasharray="3 3" />
                      <XAxis type="number" stroke={color.texto} tick={{ fontSize: 11 }} unit="m" />
                      <YAxis
                        type="category"
                        dataKey="plato"
                        width={145}
                        stroke={color.texto}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip
                        formatter={(val) =>
                          typeof val === 'number' ? `${val.toFixed(1)} min` : String(val ?? '')
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        dataKey="realMin"
                        name="Real promedio"
                        fill={color.serie}
                        radius={[0, 4, 4, 0]}
                      />
                      <Bar
                        dataKey="estandarMin"
                        name="Estándar"
                        fill={color.rejilla}
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <PanelContrasteReporte
                tipo="preparacion"
                rango={rango}
                opciones={DIMENSIONES_PREPARACION}
                dimension={dimension}
                onCambiarDimension={setDimension}
                seleccionados={seleccionados}
                onLimpiarSeleccion={() => setSeleccionados([])}
                extraParams={{ estacionId: estacionId || undefined }}
              />
            </div>
          </div>
        </>
      )}
    </LayoutReporte>
  );
};
