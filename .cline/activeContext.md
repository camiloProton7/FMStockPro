# Active Context: StockPro

## Estado Actual
- **Fase del proyecto:** Inicialización / Setup
- **Rama actual:** `main`
- **Fecha de última actualización:** 2026-05-07

## Decisiones Activas
1. **Stack:** Next.js (App Router) + Supabase + Vercel (confirmado).
2. **Estructura:** Monorepo simple con Next.js manejando frontend y API routes.
3. **Base de datos:** Supabase (PostgreSQL) con Row Level Security.
4. **Auth:** Supabase Auth (email/password), con extensión futura a OAuth.

## Pendientes Inmediatos
- [ ] Inicializar proyecto Next.js con `create-next-app`.
- [ ] Configurar proyecto en Supabase (tablas: `locations`, `products`, `stock_movements`, `transfers`).
- [ ] Definir esquema de base de datos.
- [ ] Configurar variables de entorno (`.env.local`).
- [ ] Implementar autenticación básica.
- [ ] Crear layout base con navegación.

## Consideraciones / Riesgos
- La integridad transaccional de los traslados es crítica: evaluar si usar transacciones PostgreSQL o lógica en API routes con reintentos.
- La concurrencia en actualizaciones de stock debe manejarse con cuidado (row-level locks o contadores materializados).
- Vercel impone límites en duración de serverless functions; los traslados masivos podrían necesitar procesamiento asíncrono.

## Workarounds / Hacks Actuales
- Ninguno (proyecto en fase inicial).

## Próximo Paso Concreto
Inicializar el proyecto Next.js y configurar la conexión con Supabase.
