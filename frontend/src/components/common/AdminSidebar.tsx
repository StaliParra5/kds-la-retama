// Barra lateral izquierda exclusiva para las vistas administrativas (/admin/*).
// Reemplaza la barra superior en administración para liberar espacio horizontal en gráficos y tablas comparativas,
// conservando grupos claros (Reportes, Salón y Carta, Operación y Sistema) y acceso móvil mediante cajón lateral.
import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

interface EnlaceSidebar {
  to: string;
  icono: string;
  texto: string;
}

interface GrupoSidebar {
  titulo: string;
  enlaces: EnlaceSidebar[];
}

const GRUPOS_ADMIN: GrupoSidebar[] = [
  {
    titulo: 'Reportes',
    enlaces: [
      { to: '/admin/reportes/despacho', icono: 'local_shipping', texto: 'Despacho por canal' },
      { to: '/admin/reportes/preparacion', icono: 'timer', texto: 'Preparación por plato' },
      { to: '/admin/reportes/franjas', icono: 'schedule', texto: 'Pedidos por franja' },
      { to: '/admin/reportes/anulaciones', icono: 'delete_sweep', texto: 'Anulaciones y mermas' },
    ],
  },
  {
    titulo: 'Salón y Carta',
    enlaces: [
      { to: '/admin/salon', icono: 'grid_view', texto: 'Salón' },
      { to: '/admin/platos', icono: 'menu_book', texto: 'Catálogo Platos' },
      { to: '/admin/estaciones', icono: 'skillet', texto: 'Estaciones' },
      { to: '/admin/mesas', icono: 'table_restaurant', texto: 'Mesas y Zonas' },
      { to: '/admin/mozos', icono: 'badge', texto: 'Mozos' },
      { to: '/admin/canales', icono: 'tune', texto: 'Canales y tiempos' },
    ],
  },
  {
    titulo: 'Cocina y Cuenta',
    enlaces: [
      { to: '/cocina', icono: 'soup_kitchen', texto: 'Vista de Cocina' },
      { to: '/pase', icono: 'room_service', texto: 'Vista de Pase' },
      { to: '/admin/configuracion', icono: 'settings', texto: 'Configuración' },
      { to: '/admin/mi-clave', icono: 'password', texto: 'Mi clave' },
    ],
  },
];

const claseEnlace = ({ isActive }: { isActive: boolean }) =>
  `flex items-center gap-2.5 px-3 min-h-[38px] rounded-xl text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
    isActive
      ? 'bg-primary text-on-primary shadow-sm'
      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
  }`;

export const AdminSidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [abiertoMovil, setAbiertoMovil] = useState(false);
  const [hora, setHora] = useState('');

  useEffect(() => {
    const actualizar = () => {
      setHora(
        new Date().toLocaleTimeString('es-PE', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    };
    actualizar();
    const id = setInterval(actualizar, 1000);
    return () => clearInterval(id);
  }, []);

  const cerrarSesion = () => {
    logout();
    navigate('/login');
  };

  const contenido = (
    <div className="flex flex-col h-full bg-surface-container-lowest border-r border-surface-container-high">
      {/* Marca institucional */}
      <div className="px-4 py-4 border-b border-surface-container-high flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center text-on-primary shadow-sm shrink-0">
            <span className="material-symbols-outlined text-[20px]">restaurant</span>
          </div>
          <div className="min-w-0">
            <p className="font-headline font-bold text-sm leading-tight text-on-surface truncate">
              La Retama
            </p>
            <p className="text-[11px] font-medium text-on-surface-variant leading-tight truncate">
              Gestión Gastronómica
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setAbiertoMovil(false)}
          className="lg:hidden p-1.5 rounded-lg text-on-surface-variant hover:bg-surface-container-low"
          aria-label="Cerrar menú"
        >
          <span className="material-symbols-outlined text-[20px]">close</span>
        </button>
      </div>

      {/* Navegación agrupada */}
      <nav
        aria-label="Menú de administración"
        className="flex-1 overflow-y-auto px-3 py-3 space-y-4"
      >
        {GRUPOS_ADMIN.map((grupo) => (
          <div key={grupo.titulo}>
            <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant/80">
              {grupo.titulo}
            </p>
            <ul className="flex flex-col gap-0.5">
              {grupo.enlaces.map((enlace) => (
                <li key={enlace.to}>
                  <NavLink
                    to={enlace.to}
                    onClick={() => setAbiertoMovil(false)}
                    className={claseEnlace}
                  >
                    <span className="material-symbols-outlined text-[18px]">{enlace.icono}</span>
                    <span className="truncate">{enlace.texto}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* Pie con reloj en vivo y usuario autenticado */}
      <div className="p-3 border-t border-surface-container-high flex flex-col gap-2.5">
        <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-surface-container-low text-[11px] text-on-surface-variant">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
            Cocina en línea
          </span>
          <span className="font-mono font-semibold">{hora || '--:--:--'}</span>
        </div>

        <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-surface-container-low/70 border border-surface-container-high">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-primary/15 text-primary flex items-center justify-center font-bold text-xs shrink-0">
              {user?.nombreCompleto ? user.nombreCompleto.charAt(0).toUpperCase() : 'A'}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-on-surface truncate leading-tight">
                {user?.nombreCompleto || 'Administrador'}
              </p>
              <p className="text-[10px] font-bold text-primary leading-tight">Administrador</p>
            </div>
          </div>
          <button
            type="button"
            onClick={cerrarSesion}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-error hover:bg-error-container/30 transition-colors cursor-pointer shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]">logout</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Cabecera compacta visible únicamente en tablet/móvil para abrir el menú lateral */}
      <header className="lg:hidden sticky top-0 z-40 h-14 px-4 bg-surface-container-lowest border-b border-surface-container-high flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAbiertoMovil(true)}
            aria-label="Abrir menú de navegación"
            className="p-2 -ml-2 rounded-lg text-on-surface hover:bg-surface-container-low"
          >
            <span className="material-symbols-outlined text-[22px]">menu</span>
          </button>
          <span className="font-headline font-bold text-sm text-on-surface">
            La Retama · Administración
          </span>
        </div>
        <span className="font-mono text-xs text-on-surface-variant">{hora || '--:--:--'}</span>
      </header>

      {/* Cajón deslizable móvil/tablet */}
      {abiertoMovil && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="w-64 h-full shadow-2xl">{contenido}</div>
          <button
            type="button"
            aria-label="Cerrar menú lateral"
            onClick={() => setAbiertoMovil(false)}
            className="flex-1 bg-on-surface/40 backdrop-blur-sm"
          />
        </div>
      )}

      {/* Barra fija izquierda en escritorio (lg+) */}
      <aside
        data-admin-sidebar
        className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen z-30"
      >
        {contenido}
      </aside>
    </>
  );
};
