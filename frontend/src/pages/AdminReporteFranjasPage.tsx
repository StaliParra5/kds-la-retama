// Reporte de pedidos por franja horaria con tabla filtrable, selección de franjas y contraste analítico.
import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import type { DimensionContraste, Franjas } from '../types/reportes';
import { alternarSeleccion, useReporte } from '../utils/reportes';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

const DIMENSIONES_FRANJAS: OpcionDimension[] = [
  { codigo: 'DIA_SEMANA', etiqueta: 'Por día de semana', icono: 'calendar_today' },
  { codigo: 'CANAL', etiqueta: 'Por canal de venta', icono: 'storefront' },
  { codigo: 'EVOLUCION_DIARIA', etiqueta: 'Evolución diaria', icono: 'show_chart' },
];

export const AdminReporteFranjasPage: React.FC = () => {
  const [rango, setRango] = useState(rangoInicial);
  const [dia, setDia] = useState('');
  const [elegida, setElegida] = useState<number | null>(null);
  const [mostrarVacias, setMostrarVacias] = useState(false);
  const [seleccionados, setSeleccionados] = useState<string[]>([]);
  const [dimension, setDimension] = useState<DimensionContraste>('DIA_SEMANA');

  const { data, isLoading, invalido, mensajeError, refetch } = useReporte<Franjas>(
    'franjas',
    rango,
    { dia: dia || undefined },
  );
  const color = kdsThemeTokens.chart;
  const franja = data && elegida !== null ? data.franjas[elegida] : null;
  const franjasTabla = data
    ? mostrarVacias
      ? data.franjas
      : data.franjas.filter((f) => f.pedidos > 0)
    : [];
  const macro = data?.macro;

  return (
    <LayoutReporte
      titulo="Pedidos por franja horaria"
      subtitulo="Distribución de demanda cada 30 minutos, horas pico y contraste por día o canal"
      acciones={
        <>
          <FiltrosReporte
            rango={rango}
            onCambio={(nuevo) => {
              setRango(nuevo);
              setElegida(null);
              setSeleccionados([]);
            }}
          >
            <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
              Día de la semana
              <select
                data-filtro-dia
                value={dia}
                onChange={(e) => {
                  setDia(e.target.value);
                  setElegida(null);
                  setSeleccionados([]);
                }}
                className="min-h-[44px] px-3 bg-surface-container-lowest border border-outline-variant rounded-lg text-sm text-on-surface"
              >
                <option value="">Todos</option>
                {DIAS.map((nombre, i) => (
                  <option key={nombre} value={i + 1}>
                    {nombre}
                  </option>
                ))}
              </select>
            </label>
          </FiltrosReporte>
          <BotonExportar
            url="/reportes/franjas/exportar"
            params={{
              ...rango,
              dia: dia || undefined,
              dimension,
              ids: seleccionados.join(',') || undefined,
            }}
            nombreArchivo="pedidos-por-franja.xlsx"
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
              etiqueta="Total pedidos"
              valor={String(data.totalPedidos)}
              detalle={`${data.franjas.filter((f) => f.pedidos > 0).length} de 48 franjas activas`}
            />
            <TarjetaKpi
              etiqueta="Franja pico"
              valor={data.franjasPico.map((i) => data.franjas[i].etiqueta).join(' y ')}
              detalle={`${data.maximoPedidos} pedidos en ese tramo`}
              tono="alerta"
            />
            <TarjetaKpi
              etiqueta="Turno más concurrido"
              valor={macro?.turnoCritico ?? '—'}
              detalle={
                macro?.promedioReal
                  ? `Promedio ${macro.promedioReal.toFixed(1)} pedidos/franja`
                  : undefined
              }
            />
            <TarjetaKpi etiqueta="Día más activo" valor={macro?.diaCritico ?? '—'} tono="bueno" />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Zona izquierda: tabla compacta seleccionable + desglose por canal */}
            <div className="xl:col-span-5 flex flex-col gap-3">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold text-on-surface-variant">
                  Mostrando {franjasTabla.length}{' '}
                  {mostrarVacias ? 'franjas del día' : 'franjas con pedidos'}
                </span>
                <button
                  type="button"
                  data-toggle-vacias
                  onClick={() => setMostrarVacias((prev) => !prev)}
                  className="text-xs font-bold text-primary hover:underline px-2 py-1 rounded-md hover:bg-primary/5 cursor-pointer"
                >
                  {mostrarVacias ? 'Ocultar franjas sin pedidos' : 'Ver franjas sin pedidos'}
                </button>
              </div>
              <Tabla datos="franjas">
                <thead>
                  <tr>
                    <th className={`${claseTh} w-9`}>
                      <span className="sr-only">Contrastar</span>
                    </th>
                    <th className={claseTh}>Franja</th>
                    <th className={`${claseTh} text-right`}>Pedidos</th>
                  </tr>
                </thead>
                <tbody>
                  {franjasTabla.map((f) => {
                    const idStr = String(f.indice);
                    const marcado = seleccionados.includes(idStr);
                    return (
                      <tr
                        key={f.indice}
                        data-franja={f.indice}
                        data-pico={data.franjasPico.includes(f.indice)}
                        onClick={() => setElegida(f.indice)}
                        className={`cursor-pointer hover:bg-surface-container-low ${
                          elegida === f.indice || marcado ? 'bg-primary/10' : ''
                        }`}
                      >
                        <td className={claseTd}>
                          <input
                            type="checkbox"
                            aria-label={`Contrastar franja ${f.etiqueta}`}
                            checked={marcado}
                            onClick={(e) => e.stopPropagation()}
                            onChange={() =>
                              setSeleccionados((prev) => alternarSeleccion(prev, idStr))
                            }
                            className="w-4 h-4 accent-primary cursor-pointer"
                          />
                        </td>
                        <td className={`${claseTd} font-mono text-xs`}>
                          {f.etiqueta}
                          {data.franjasPico.includes(f.indice) && (
                            <span className="ml-2 text-[10px] font-bold uppercase text-tertiary">
                              Pico
                            </span>
                          )}
                        </td>
                        <td className={`${claseTd} text-right font-bold`}>{f.pedidos}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </Tabla>

              <section
                data-detalle-franja
                className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4"
              >
                <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-2">
                  {franja ? `Detalle · ${franja.etiqueta}` : 'Detalle por canal'}
                </h2>
                {!franja ? (
                  <p className="text-xs text-on-surface-variant">
                    Toque una franja en la tabla o gráfica para ver su reparto por canal, o marque
                    casillas para contrastarlas.
                  </p>
                ) : franja.porCanal.length === 0 ? (
                  <p className="text-xs text-on-surface-variant">Sin pedidos en esta franja.</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {franja.porCanal.map((c) => (
                      <li key={c.canalCodigo} className="flex justify-between text-xs">
                        <span className="font-bold">{c.canalNombre}</span>
                        <span className="font-mono">{c.pedidos} pedidos</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            {/* Zona derecha apilada */}
            <div className="xl:col-span-7 flex flex-col gap-4">
              <section className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-3">
                  Curva de demanda del día (toque una barra para ver canales)
                </h2>
                <div className="h-64" data-grafico-reporte>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.franjas}>
                      <CartesianGrid stroke={color.rejilla} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="etiqueta"
                        stroke={color.texto}
                        interval={3}
                        tick={{ fontSize: 10 }}
                      />
                      <YAxis stroke={color.texto} allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar
                        dataKey="pedidos"
                        name="Pedidos"
                        onClick={(_, indice) => setElegida(indice)}
                      >
                        {data.franjas.map((f) => (
                          <Cell
                            key={f.indice}
                            cursor="pointer"
                            fill={
                              data.franjasPico.includes(f.indice) ? color.advertencia : color.serie
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <PanelContrasteReporte
                tipo="franjas"
                rango={rango}
                opciones={DIMENSIONES_FRANJAS}
                dimension={dimension}
                onCambiarDimension={setDimension}
                seleccionados={seleccionados}
                onLimpiarSeleccion={() => setSeleccionados([])}
                extraParams={{ dia: dia || undefined }}
              />
            </div>
          </div>
        </>
      )}
    </LayoutReporte>
  );
};
