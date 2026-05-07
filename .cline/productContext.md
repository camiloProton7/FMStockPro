# Product Context: StockPro

## Flujo Crítico: Traslado de Stock

El flujo más importante del sistema es el **traslado de stock entre ubicaciones** (bodega principal ↔ satélites). Este flujo es crítico porque:

- Representa la operación core del negocio: mover mercadería donde se necesita.
- Requiere consistencia transaccional: el stock que sale de una ubicación debe reflejarse como recibido en la otra.
- Exige trazabilidad completa: cada traslado debe quedar registrado con origen, destino, producto, cantidad, fecha y usuario responsable.

### Estados del Traslado
1. **Pendiente** — El traslado fue creado pero aún no se ejecuta.
2. **En tránsito** — La mercadería salió del origen pero aún no llega al destino.
3. **Recibido** — La mercadería fue confirmada en el destino. El traslado se completa.
4. **Cancelado** — El traslado fue anulado antes de completarse.

### Reglas de Negocio
- No se puede trasladar más stock del disponible en la ubicación de origen.
- Un traslado solo puede ser cancelado si está en estado "Pendiente" o "En tránsito".
- Al confirmar "Recibido", el stock se acredita automáticamente en el destino.
- Todo cambio de estado debe registrar timestamp y usuario.

### Ubicaciones
- **Bodega Principal**: centro de distribución primario.
- **Satélite 1**: punto de venta/secundario A.
- **Satélite 2**: punto de venta/secundario B.
