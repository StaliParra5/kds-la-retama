// Reporte de distribución de pedidos por franja horaria (HU035): pedidos por franja de 30 minutos, con filtro por
// día de la semana, franja pico marcada y el conteo por canal al elegir una franja (Esc. 3). Excluye anulados.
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
import { TarjetaKpi } from '../components/reportes/TarjetaKpi';
import { kdsThemeTokens } from '../theme/kdsTheme';
import type { Franjas } from '../types/reportes';
import { useReporte } from '../utils/reportes';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export const AdminReporteFranjasPage: React.FC = () => {
  const [rango, setRango] = useState(rangoInicial);
  const [dia, setDia] = useState('');
  const [elegida, setElegida] = useState<number | null>(null);
  const { data, isLoading, invalido, mensajeError } = useReporte<Franjas>('franjas', rango, {
    dia: dia || undefined,
  });
  const color = kdsThemeTokens.chart;
  const franja = data && elegida !== null ? data.franjas[elegida] : null;

  return (
    <LayoutReporte
      titulo="Pedidos por franja horaria"
      subtitulo="Distribución de pedidos cada 30 minutos y horas pico (HU035)"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <FiltrosReporte rango={rango} onCambio={setRango}>
          <label className="flex flex-col gap-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
            Día de la semana
            <select
              data-filtro-dia
              value={dia}
              onChange={(e) => {
                setDia(e.target.value);
                setElegida(null);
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
          params={{ ...rango, dia: dia || undefined }}
          nombreArchivo="pedidos-por-franja.xlsx"
          deshabilitado={invalido || !data || data.sinDatos}
        />
      </div>

      <EstadoConsulta
        cargando={isLoading && !invalido}
        error={mensajeError}
        sinDatos={data?.sinDatos}
        mensaje={data?.mensaje}
      />

      {data && !data.sinDatos && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <TarjetaKpi etiqueta="Pedidos" valor={String(data.totalPedidos)} />
            <TarjetaKpi
              etiqueta="Franja pico"
              valor={data.franjasPico.map((i) => data.franjas[i].etiqueta).join(' y ')}
              detalle={`${data.maximoPedidos} pedidos`}
              tono="alerta"
            />
            <TarjetaKpi
              etiqueta="Franjas con pedidos"
              valor={String(data.franjas.filter((f) => f.pedidos > 0).length)}
              detalle="de 48"
            />
          </div>

          <section className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-3">
              Pedidos por franja (toque una barra para ver el detalle por canal)
            </h2>
            <div className="h-72" data-grafico-reporte>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.franjas}>
                  <CartesianGrid stroke={color.rejilla} strokeDasharray="3 3" />
                  <XAxis
                    dataKey="etiqueta"
                    stroke={color.texto}
                    interval={3}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis stroke={color.texto} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="pedidos" name="Pedidos" onClick={(_, indice) => setElegida(indice)}>
                    {data.franjas.map((f) => (
                      <Cell
                        key={f.indice}
                        cursor="pointer"
                        fill={data.franjasPico.includes(f.indice) ? color.advertencia : color.serie}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <Tabla datos="franjas">
              <thead>
                <tr>
                  <th className={claseTh}>Franja</th>
                  <th className={claseTh}>Pedidos</th>
                </tr>
              </thead>
              <tbody>
                {data.franjas.map((f) => (
                  <tr
                    key={f.indice}
                    data-franja={f.indice}
                    data-pico={data.franjasPico.includes(f.indice)}
                    onClick={() => setElegida(f.indice)}
                    className={`cursor-pointer hover:bg-surface-container-low ${elegida === f.indice ? 'bg-primary/10' : ''}`}
                  >
                    <td className={`${claseTd} font-mono`}>
                      {f.etiqueta}
                      {data.franjasPico.includes(f.indice) && (
                        <span className="ml-2 text-[10px] font-bold uppercase text-tertiary">
                          Pico
                        </span>
                      )}
                    </td>
                    <td className={claseTd}>{f.pedidos}</td>
                  </tr>
                ))}
              </tbody>
            </Tabla>

            <section
              data-detalle-franja
              className="bg-surface-container-lowest border border-surface-container-high rounded-xl p-4"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-3">
                {franja ? `Franja ${franja.etiqueta}` : 'Detalle por canal'}
              </h2>
              {!franja ? (
                <p className="text-sm text-on-surface-variant">
                  Elija una franja para ver sus pedidos por canal.
                </p>
              ) : franja.porCanal.length === 0 ? (
                <p className="text-sm text-on-surface-variant">Sin pedidos en esta franja.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {franja.porCanal.map((c) => (
                    <li key={c.canalCodigo} className="flex justify-between text-sm">
                      <span className="font-bold">{c.canalNombre}</span>
                      <span>{c.pedidos}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </LayoutReporte>
  );
};
