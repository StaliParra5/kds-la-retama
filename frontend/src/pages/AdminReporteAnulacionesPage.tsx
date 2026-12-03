// Reporte de anulaciones y mermas con Macro KPIs, selección por motivo y contraste analítico.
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
import type { EstadoItem } from '../types';
import type { Anulaciones, DimensionContraste } from '../types/reportes';
import { ESTILO_ESTADO } from '../utils/cocina';
import { alternarSeleccion, porcentaje, useReporte } from '../utils/reportes';

const soles = (valor: number): string => `S/ ${valor.toFixed(2)}`;

const DIMENSIONES_ANULACIONES: OpcionDimension[] = [
  { codigo: 'DIA_SEMANA', etiqueta: 'Por día de semana', icono: 'calendar_today' },
  { codigo: 'TURNO', etiqueta: 'Por turno horario', icono: 'schedule' },
  { codigo: 'CANAL', etiqueta: 'Por canal', icono: 'storefront' },
  { codigo: 'RESPONSABLE', etiqueta: 'Por responsable', icono: 'person' },
  { codigo: 'EVOLUCION_DIARIA', etiqueta: 'Evolución diaria', icono: 'show_chart' },
];

export const AdminReporteAnulacionesPage: React.FC = () => {
  const [rango, setRango] = useState(rangoInicial);
  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [dimension, setDimension] = useState<DimensionContraste>('DIA_SEMANA');

  const { data, isLoading, invalido, mensajeError, refetch } = useReporte<Anulaciones>(
    'anulaciones',
    rango,
  );
  const color = kdsThemeTokens.chart;
  const macro = data?.macro;
  const detalle = data
    ? data.detalle.filter(
        (d) => seleccionados.length === 0 || seleccionados.includes(d.motivoCodigo),
      )
    : [];

  return (
    <LayoutReporte
      titulo="Anulaciones y mermas"
      subtitulo="Motivos de anulación, autorización en cocina y contraste por turno o responsable"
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
            url="/reportes/anulaciones/exportar"
            params={{
              ...rango,
              dimension,
              ids: seleccionados.join(',') || undefined,
            }}
            nombreArchivo="anulaciones-y-mermas.xlsx"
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
              etiqueta="Anulaciones (sin iniciar)"
              valor={String(data.totalAnulaciones)}
              detalle={`${data.totalAnulaciones + data.totalMermas} incidencias totales`}
            />
            <TarjetaKpi
              etiqueta="Mermas (ya iniciados)"
              valor={String(data.totalMermas)}
              detalle={
                macro ? `${porcentaje(macro.cumplimientoPct)} del total con merma` : undefined
              }
              tono={data.totalMermas > 0 ? 'alerta' : 'neutro'}
            />
            <TarjetaKpi
              etiqueta="Pérdida por mermas"
              valor={soles(data.montoMermas)}
              tono={data.montoMermas > 0 ? 'critico' : 'neutro'}
            />
            <TarjetaKpi
              etiqueta="Día y turno críticos"
              valor={macro?.diaCritico ?? '—'}
              detalle={macro?.turnoCritico ? `Turno pico: ${macro.turnoCritico}` : undefined}
              tono="critico"
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Zona izquierda: tabla seleccionable por motivo + cruce por plato */}
            <div className="xl:col-span-5 flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
                    Motivos ({data.porMotivo.length})
                  </span>
                  <span className="text-[11px] text-on-surface-variant">
                    Marque para filtrar y contrastar
                  </span>
                </div>
                <Tabla datos="motivos">
                  <thead>
                    <tr>
                      <th className={`${claseTh} w-9`}>
                        <span className="sr-only">Seleccionar</span>
                      </th>
                      <th className={claseTh}>Motivo</th>
                      <th className={claseTh}>Anul. / Mermas</th>
                      <th className={`${claseTh} text-right`}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.porMotivo.map((m) => {
                      const marcado = seleccionados.includes(m.motivoCodigo);
                      return (
                        <tr
                          key={m.motivoCodigo}
                          data-fila-motivo={m.motivoCodigo}
                          onClick={() =>
                            setSeleccionados((prev) => alternarSeleccion(prev, m.motivoCodigo))
                          }
                          className={`cursor-pointer hover:bg-surface-container-low ${
                            marcado ? 'bg-primary/10' : ''
                          }`}
                        >
                          <td className={claseTd}>
                            <input
                              type="checkbox"
                              aria-label={`Seleccionar motivo ${m.motivo}`}
                              checked={marcado}
                              onClick={(e) => e.stopPropagation()}
                              onChange={() =>
                                setSeleccionados((prev) => alternarSeleccion(prev, m.motivoCodigo))
                              }
                              className="w-4 h-4 accent-primary cursor-pointer"
                            />
                          </td>
                          <td className={`${claseTd} font-bold`}>{m.motivo}</td>
                          <td className={`${claseTd} font-mono text-xs`}>
                            {m.anulaciones} /{' '}
                            <span className={m.mermas > 0 ? 'text-error font-bold' : ''}>
                              {m.mermas}
                            </span>
                          </td>
                          <td className={`${claseTd} text-right font-bold`}>{m.total}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Tabla>
              </div>

              <Tabla datos="cruce">
                <thead>
                  <tr>
                    <th className={claseTh}>Motivo</th>
                    <th className={claseTh}>Plato</th>
                    <th className={`${claseTh} text-right`}>Platos</th>
                  </tr>
                </thead>
                <tbody>
                  {data.cruce.map((c) => (
                    <tr key={`${c.motivoCodigo}-${c.plato}`}>
                      <td className={`${claseTd} text-xs`}>{c.motivo}</td>
                      <td className={`${claseTd} font-bold text-xs`}>{c.plato}</td>
                      <td className={`${claseTd} text-right`}>{c.items}</td>
                    </tr>
                  ))}
                </tbody>
              </Tabla>
            </div>

            {/* Zona derecha apilada */}
            <div className="xl:col-span-7 flex flex-col gap-4">
              <section className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-3">
                  Motivos por frecuencia (Anulaciones vs Mermas)
                </h2>
                <div className="h-64" data-grafico-reporte>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.porMotivo}>
                      <CartesianGrid stroke={color.rejilla} strokeDasharray="3 3" />
                      <XAxis dataKey="motivo" stroke={color.texto} tick={{ fontSize: 11 }} />
                      <YAxis stroke={color.texto} allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        dataKey="anulaciones"
                        name="Anulaciones"
                        stackId="a"
                        fill={color.serie}
                      />
                      <Bar dataKey="mermas" name="Mermas" stackId="a" fill={color.incumple} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <PanelContrasteReporte
                tipo="anulaciones"
                rango={rango}
                opciones={DIMENSIONES_ANULACIONES}
                dimension={dimension}
                onCambiarDimension={setDimension}
                seleccionados={seleccionados}
                onLimpiarSeleccion={() => setSeleccionados([])}
              />
            </div>
          </div>

          {/* Trazabilidad detallada inferior */}
          <section data-detalle-anulaciones className="flex flex-col gap-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              Detalle{' '}
              {seleccionados.length > 0
                ? `· ${seleccionados.length} ${seleccionados.length === 1 ? 'motivo seleccionado' : 'motivos seleccionados'}`
                : '· todos los motivos'}{' '}
              ({detalle.length})
            </h2>
            <Tabla datos="detalle">
              <thead>
                <tr>
                  <th className={claseTh}>Hora</th>
                  <th className={claseTh}>Pedido</th>
                  <th className={claseTh}>Plato</th>
                  <th className={claseTh}>Tipo</th>
                  <th className={claseTh}>Estado del plato</th>
                  <th className={claseTh}>Solicitado por</th>
                  <th className={claseTh}>Autorizado por</th>
                  <th className={claseTh}>Monto</th>
                </tr>
              </thead>
              <tbody>
                {detalle.map((d) => (
                  <tr key={d.itemId}>
                    <td className={`${claseTd} font-mono text-xs`}>
                      {new Date(d.fechaHora).toLocaleString('es-PE', { hour12: false })}
                    </td>
                    <td className={`${claseTd} font-mono`}>{d.codigoPedido}</td>
                    <td className={`${claseTd} font-bold`}>
                      {d.cantidad}× {d.plato}
                    </td>
                    <td className={claseTd}>{d.merma ? 'Merma' : 'Anulación'}</td>
                    <td className={claseTd}>
                      {ESTILO_ESTADO[d.estadoAlAnular as EstadoItem]?.etiqueta ?? d.estadoAlAnular}
                    </td>
                    <td className={claseTd}>{d.responsable || '—'}</td>
                    <td className={claseTd}>{d.autorizadoPor || 'No requirió'}</td>
                    <td className={claseTd}>{soles(d.monto)}</td>
                  </tr>
                ))}
              </tbody>
            </Tabla>
          </section>
        </>
      )}
    </LayoutReporte>
  );
};
