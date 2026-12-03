// Reporte de despacho por canal con Macro KPIs, tabla seleccionable izquierda y panel de contraste.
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
import type { DespachoCanal, DimensionContraste } from '../types/reportes';
import { alternarSeleccion, minutos, porcentaje, useReporte } from '../utils/reportes';

const DIMENSIONES_DESPACHO: OpcionDimension[] = [
  { codigo: 'DIA_SEMANA', etiqueta: 'Por día de semana', icono: 'calendar_today' },
  { codigo: 'TURNO', etiqueta: 'Por turno horario', icono: 'schedule' },
  { codigo: 'EVOLUCION_DIARIA', etiqueta: 'Evolución diaria', icono: 'show_chart' },
];

export const AdminReporteDespachoPage: React.FC = () => {
  const [rango, setRango] = useState(rangoInicial);
  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [dimension, setDimension] = useState<DimensionContraste>('DIA_SEMANA');

  const { data, isLoading, invalido, mensajeError, refetch } = useReporte<DespachoCanal>(
    'despacho-canal',
    rango,
  );
  const color = kdsThemeTokens.chart;
  const macro = data?.macro;

  return (
    <LayoutReporte
      titulo="Despacho por canal"
      subtitulo="Cumplimiento de tiempos objetivo por canal y contraste por día o turno"
      acciones={
        <>
          <FiltrosReporte
            rango={rango}
            onCambio={(nuevo) => {
              setRango(nuevo);
              setSeleccionados([]);
            }}
          />
          <BotonExportar
            url="/reportes/despacho-canal/exportar"
            params={{
              ...rango,
              dimension,
              ids: seleccionados.join(',') || undefined,
            }}
            nombreArchivo="despacho-por-canal.xlsx"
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
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            <TarjetaKpi
              etiqueta="Pedidos despachados"
              valor={String(data.totalPedidos)}
              detalle={`${data.canales.length} canales con actividad`}
            />
            <TarjetaKpi
              etiqueta="Promedio de despacho"
              valor={minutos(data.promedioGlobalMin)}
              detalle={`Objetivo ponderado: ${minutos(macro?.promedioObjetivo ?? 0)}`}
            />
            <TarjetaKpi
              etiqueta="Pedidos a tiempo"
              valor={porcentaje(data.porcentajeSlaGlobal)}
              tono={
                data.porcentajeSlaGlobal >= 80
                  ? 'bueno'
                  : data.porcentajeSlaGlobal >= 50
                    ? 'alerta'
                    : 'critico'
              }
            />
            <TarjetaKpi
              etiqueta="Turno y día críticos"
              valor={macro?.diaCritico ?? '—'}
              detalle={macro?.turnoCritico ? `Turno crítico: ${macro.turnoCritico}` : undefined}
              tono="alerta"
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-5 flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                  Canales de venta ({data.canales.length})
                </span>
                <span className="text-[11px] text-on-surface-variant">
                  Marque canales para contrastar
                </span>
              </div>
              <Tabla datos="despacho-canal">
                <thead>
                  <tr>
                    <th className={`${claseTh} w-9`}>
                      <input
                        type="checkbox"
                        aria-label="Seleccionar todos los canales"
                        checked={
                          seleccionados.length > 0 && seleccionados.length === data.canales.length
                        }
                        onChange={() =>
                          setSeleccionados(
                            seleccionados.length === data.canales.length
                              ? []
                              : data.canales.map((c) => c.canalCodigo),
                          )
                        }
                        className="w-4 h-4 accent-primary cursor-pointer"
                      />
                    </th>
                    <th className={claseTh}>Canal</th>
                    <th className={claseTh}>Prom. / Obj.</th>
                    <th className={`${claseTh} text-right`}>A tiempo</th>
                  </tr>
                </thead>
                <tbody>
                  {data.canales.map((c) => {
                    const marcado = seleccionados.includes(c.canalCodigo);
                    return (
                      <tr
                        key={c.canalCodigo}
                        data-fila-canal={c.canalCodigo}
                        onClick={() =>
                          setSeleccionados((prev) => alternarSeleccion(prev, c.canalCodigo))
                        }
                        className={`cursor-pointer transition-colors hover:bg-surface-container-low ${
                          marcado ? 'bg-primary/10' : ''
                        }`}
                      >
                        <td className={claseTd}>
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar ${c.canalNombre}`}
                            checked={marcado}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() =>
                              setSeleccionados((prev) => alternarSeleccion(prev, c.canalCodigo))
                            }
                            className="w-4 h-4 accent-primary cursor-pointer"
                          />
                        </td>
                        <td className={claseTd}>
                          <p className="font-bold text-on-surface">{c.canalNombre}</p>
                          <p className="text-[11px] text-on-surface-variant">
                            {c.pedidos} pedidos · {c.dentroSla} a tiempo
                          </p>
                        </td>
                        <td className={`${claseTd} font-mono text-xs whitespace-nowrap`}>
                          <span className="font-bold">{c.promedioMin.toFixed(1)}</span>
                          <span className="text-on-surface-variant"> / {c.slaMinutos} m</span>
                        </td>
                        <td
                          className={`${claseTd} text-right font-bold font-mono ${
                            c.porcentajeSla >= 80
                              ? 'text-secondary'
                              : c.porcentajeSla >= 50
                                ? 'text-tertiary'
                                : 'text-error'
                          }`}
                        >
                          {porcentaje(c.porcentajeSla)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Tabla>
            </div>

            <div className="xl:col-span-7 flex flex-col gap-4">
              <section className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-3">
                  Promedio de despacho frente al tiempo objetivo (minutos)
                </h2>
                <div className="h-64" data-grafico-reporte>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.canales}>
                      <CartesianGrid stroke={color.rejilla} strokeDasharray="3 3" />
                      <XAxis dataKey="canalNombre" stroke={color.texto} tick={{ fontSize: 11 }} />
                      <YAxis stroke={color.texto} tick={{ fontSize: 11 }} unit="m" />
                      <Tooltip
                        formatter={(val) =>
                          typeof val === 'number' ? `${val.toFixed(1)} min` : String(val ?? '')
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        dataKey="promedioMin"
                        name="Promedio real"
                        fill={color.serie}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="slaMinutos"
                        name="Tiempo objetivo"
                        fill={color.rejilla}
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <PanelContrasteReporte
                tipo="despacho-canal"
                rango={rango}
                opciones={DIMENSIONES_DESPACHO}
                dimension={dimension}
                onCambiarDimension={setDimension}
                seleccionados={seleccionados}
                onLimpiarSeleccion={() => setSeleccionados([])}
              />
            </div>
          </div>
        </>
      )}
    </LayoutReporte>
  );
};
