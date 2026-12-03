// Barra Superior de Aplicación (TopAppBar) para La Retama KDS
// Basada en el sistema de diseño Stitch (Culinary Operations Light):
// Muestra estado de terminal, reloj digital en tiempo real, badge del operador y navegación contextual RBAC para Sprint 1.
import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

interface EnlaceNav {
  to: string;
  icono: string;
  texto: string;
}

// Los enlaces se declaran una vez y se filtran por rol (HU002); el estilo es el mismo para todos
const claseBase =
  'flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all';
const claseEnlace = ({ isActive }: { isActive: boolean }) =>
  `${claseBase} ${
    isActive
      ? 'bg-primary text-on-primary shadow-sm'
      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
  }`;

// Traduce los roles internos a denominaciones formales de restaurante en el encabezado.
const ETIQUETA_ROL: Record<string, string> = {
  ADMIN: 'Administrador',
  MOZO: 'Mozo',
  COCINERO: 'Cocinero',
  EXPEDIDOR: 'Expedidor',
};

// Reportes del administrador
const ENLACES_REPORTES: EnlaceNav[] = [
  { to: '/admin/reportes/despacho', icono: 'local_shipping', texto: 'Despacho por canal' },
  { to: '/admin/reportes/preparacion', icono: 'timer', texto: 'Preparación por plato' },
  { to: '/admin/reportes/franjas', icono: 'schedule', texto: 'Pedidos por franja' },
  { to: '/admin/reportes/anulaciones', icono: 'delete_sweep', texto: 'Anulaciones y mermas' },
];

const enlacesPorRol = (rol: string | undefined): EnlaceNav[] => {
  const admin = rol === 'ADMIN';
  const enlaces: Array<EnlaceNav & { visible: boolean }> = [
    // Comandero (HU006 & HU007): exclusivo del mozo (HU039)
    { to: '/comandero', icono: 'receipt_long', texto: 'Comandero', visible: rol === 'MOZO' },
    // Pantalla de estación de cocina (HU012 & HU014)
    { to: '/cocina', icono: 'skillet', texto: 'Cocina', visible: admin || rol === 'COCINERO' },
    // Pase: despacho de pedidos listos (D9, HU027)
    { to: '/pase', icono: 'room_service', texto: 'Pase', visible: admin || rol === 'EXPEDIDOR' },
    // Módulos administrativos (HU003, HU004, HU005, HU023, HU037, HU048, HU049)
    { to: '/admin/salon', icono: 'grid_view', texto: 'Salón', visible: admin },
    { to: '/admin/platos', icono: 'menu_book', texto: 'Catálogo Platos', visible: admin },
    { to: '/admin/estaciones', icono: 'skillet', texto: 'Estaciones', visible: admin },
    { to: '/admin/mesas', icono: 'table_restaurant', texto: 'Mesas & Zonas', visible: admin },
    { to: '/admin/mozos', icono: 'badge', texto: 'Mozos', visible: admin },
    { to: '/admin/canales', icono: 'timer', texto: 'Canales y tiempos', visible: admin },
    // Configuración operativa de cocina: sincronización de platos y ventana para deshacer
    { to: '/admin/configuracion', icono: 'tune', texto: 'Configuración', visible: admin },
    // HU049: clave de autorización para anular ítems iniciados
    { to: '/admin/mi-clave', icono: 'password', texto: 'Mi clave', visible: admin },
  ];
  return enlaces.filter((e) => e.visible);
};

export const TopAppBar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [timeStr, setTimeStr] = useState<string>('');

  // Actualización de reloj en tiempo real para visibilidad inmediata de tiempos de atención
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString('es-PE', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const isAdmin = user?.rol === 'ADMIN';
  const enlaces = enlacesPorRol(user?.rol);
  const location = useLocation();
  const enReportes = location.pathname.startsWith('/admin/reportes');
  const [menuReportes, setMenuReportes] = useState(false);
  const menuReportesRef = useRef<HTMLDivElement>(null);

  // El submenú se cierra al hacer clic fuera
  useEffect(() => {
    if (!menuReportes) return;
    const alHacerClic = (e: MouseEvent) => {
      if (!menuReportesRef.current?.contains(e.target as Node)) setMenuReportes(false);
    };
    document.addEventListener('mousedown', alHacerClic);
    return () => document.removeEventListener('mousedown', alHacerClic);
  }, [menuReportes]);

  return (
    <header className="sticky top-0 z-40 bg-surface-container-lowest border-b border-surface-container-high shadow-sm px-4 lg:px-6 h-16 flex items-center justify-between transition-colors">
      {/* Lado Izquierdo: Branding y Estado de Terminal */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-on-primary shadow-sm">
            <span className="material-symbols-outlined text-[22px]">restaurant</span>
          </div>
          <div>
            <h1 className="font-headline font-bold text-base leading-tight tracking-tight text-on-surface">
              La Retama
            </h1>
            <p className="text-[11px] font-medium text-on-surface-variant leading-none">
              Gestión Gastronómica
            </p>
          </div>
        </div>

        {/* Estado operativo visible sin tecnicismos de red ni siglas de terminal */}
        <div className="hidden 2xl:flex items-center gap-1.5 bg-surface-container-low px-2.5 py-1 rounded-full border border-surface-container-high">
          <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
            Cocina en línea
          </span>
        </div>
      </div>

      {/* Centro: Pestañas de Navegación Contextual (Filtradas por Rol HU002) */}
      {/* El submenú de reportes va fuera del contenedor con desplazamiento: dentro, el desplegable se recortaría */}
      <div className="flex items-center gap-1.5 min-w-0">
        <nav className="flex items-center gap-1.5 overflow-x-auto py-1 min-w-0">
          {enlaces.map((enlace) => (
            <NavLink key={enlace.to} to={enlace.to} className={claseEnlace}>
              <span className="material-symbols-outlined text-[18px]">{enlace.icono}</span>
              <span>{enlace.texto}</span>
            </NavLink>
          ))}
        </nav>

        {/* Reportes del administrador (HU028, HU029, HU035, HU036): submenú con una entrada por reporte */}
        {isAdmin && ENLACES_REPORTES.length > 0 && (
          <div className="relative shrink-0" ref={menuReportesRef}>
            <button
              type="button"
              data-menu-reportes
              aria-haspopup="menu"
              aria-expanded={menuReportes}
              onClick={() => setMenuReportes((abierto) => !abierto)}
              className={`${claseBase} ${
                enReportes
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">monitoring</span>
              <span>Reportes</span>
              <span className="material-symbols-outlined text-[16px]">expand_more</span>
            </button>
            {menuReportes && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1 z-50 min-w-56 bg-surface-container-lowest border border-surface-container-high rounded-xl shadow-lg p-1.5 flex flex-col gap-1"
              >
                {ENLACES_REPORTES.map((enlace) => (
                  <NavLink
                    key={enlace.to}
                    to={enlace.to}
                    role="menuitem"
                    onClick={() => setMenuReportes(false)}
                    className={claseEnlace}
                  >
                    <span className="material-symbols-outlined text-[18px]">{enlace.icono}</span>
                    <span>{enlace.texto}</span>
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Lado Derecho: Reloj, Badge de Operador y Salir */}
      <div className="flex items-center gap-3">
        {/* Reloj en Vivo */}
        <div className="hidden md:flex items-center gap-1.5 text-on-surface-variant font-mono text-xs bg-surface-container-low px-2.5 py-1 rounded-md border border-surface-container-high">
          <span className="material-symbols-outlined text-[16px]">schedule</span>
          <span>{timeStr || '--:--:--'}</span>
        </div>

        {/* Badge del Operador Autenticado (HU001 & HU002) */}
        <div className="flex items-center gap-2 bg-surface-container-low px-2.5 py-1 rounded-full border border-surface-container-high">
          <div className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
            {user?.nombreCompleto ? user.nombreCompleto.charAt(0).toUpperCase() : 'U'}
          </div>
          <div className="text-left hidden sm:block">
            <p className="text-xs font-semibold text-on-surface leading-none">
              {user?.nombreCompleto || 'Usuario'}
            </p>
            <span className="text-[10px] font-bold text-primary tracking-wide">
              {(user?.rol && ETIQUETA_ROL[user.rol]) || 'Personal'}
            </span>
          </div>
        </div>

        {/* Botón de Cerrar Sesión */}
        <button
          type="button"
          onClick={handleLogout}
          title="Cerrar Sesión"
          className="p-2 text-on-surface-variant hover:text-error hover:bg-error-container/30 rounded-lg transition-colors"
          aria-label="Cerrar sesión"
        >
          <span className="material-symbols-outlined text-[20px]">logout</span>
        </button>
      </div>
    </header>
  );
};
