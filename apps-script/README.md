# Turnos 2027 — propuesta de pilotaje (no desplegada)

Hay dos modos distintos: **vista pública estática**, que conserva exactamente los datos 2026 ya publicados y solo permite ensayar cambios locales con respaldo; y **web app privada**, para ver y cambiar turnos compartidos en la planilla mediante cuentas Google autorizadas. No publicar planillas o archivos JSON con turnos en GitHub Pages. No tratar localStorage, una clave JavaScript ni un checkbox como control de acceso.

## Instalación privada (administrador, no hecha desde esta rama)

1. Abrir la planilla privada de planificación. En Extensiones > Apps Script, crear `Code.gs` con el código de `apps-script/Code.gs` y archivo HTML `Private` con `apps-script/Private.html`.
2. En Configuración del proyecto > Propiedades del script, indicar:
   - `SHEET_ID`: ID del Maestro privado de planificación. Nunca en GitHub.
   - `SHEET_NAME`: nombre de la hoja de turnos (por defecto Turnos 2027).
   - `HEADER_ROW`: fila de títulos (por defecto 1).
   - `HEADERS_JSON`: array JSON de exactamente siete títulos: fecha, tres columnas base, tres columnas autorizadas. Usar los nombres exactos de la hoja real.
   - `LOG_NAME`: Historial cambios (por defecto).
   - `EDITOR_EMAILS`: cuentas Google autorizadas para registrar cambios, separadas por coma.
   - `VIEWER_EMAILS`: cuentas Google de trabajadores autorizadas para consultar, separadas por coma.
   - `SUPPORT_LABEL`: nombre del apoyo temporal, únicamente en el proyecto privado.
3. Restringir la planilla y el proyecto; compartir el archivo **solo con usuarios necesarios**. Usuarios de consulta como lectores, administración como editores. Evitar incluir marcaciones reales, remuneraciones y otros datos privados en el mismo archivo de planificación.
4. Desplegar versión **de prueba** como aplicación web, ejecutar como usuario que accede, exigir cuenta Google; nunca acceso anónimo. En un Workspace, preferir solo el dominio autorizado si todas las cuentas pertenecen a él. El código también verifica el correo de sesión contra allowlist y deniega si no puede identificarlo.
5. Con cuentas reales autorizadas y una copia de prueba: comparar planificación original; prueba de actualización entre dos dispositivos, visualizar cambio, prueba de concurrencia con mismos datos anteriores (la segunda escritura debe rechazar), usuario lector sin permisos de escritura, usuario no listado con acceso denegado, cambio/reversión con historial, y fecha de apoyo fuera de enero/febrero. Revisar IDs y permisos antes de desplegar en la hoja real.
6. Compartir el enlace autenticado únicamente con los empleados autorizados. No usar la página pública para editar datos reales. Para volver al estado anterior, desactivar implementación privada; las filas base no cambian, y una reversión individual limpia/restaura el valor autorizado mediante un nuevo registro.

## Datos y cambios

- El turno autorizado prevalece sobre el base; si está vacío, se muestra el base. Estados aprobados del esquema: Trabajo, Libre, Dom libre, Libre compensatorio, Feriado I, No aplica, Pendiente.
- El backend lee solo fecha/turnos, no otras columnas. Modifica únicamente la columna autorizada de la persona (E:G en esquema actual), sin tocar turnos base, fórmulas, asistencia/horas reales ni notas. El motivo de cada cambio queda en Historial cambios.
- El registro de cambios tiene estas nueve columnas: Fecha registro, Fecha turno, Trabajador, Antes, Después, Motivo, Autorizó, Origen, Operación. ID de operación más estado PENDIENTE/APLICADO permite verificar resultados y evitar reintentos duplicados. Cuando queda PENDIENTE, revisar celda real y log con administración antes de reintentar. Apps Script usa bloqueo y comprobación optimista, pero escritura manual directamente en Sheets no comparte ese bloqueo; administrar cambios por la app y proteger base/hoja de historial en la medida compatible con permisos. El historial no es inmutable ante editores directos de la planilla.
- El apoyo solo puede modificarse entre enero y febrero de 2027 inclusive. No se generan patrones ni se publica una planificación futura basándonos en la asistencia histórica.
- Local: el navegador puede importar CSV con columnas fecha,persona,turno (fecha ISO o dd/mm/yyyy, persona hugo/adriana/apoyo) o un respaldo JSON validado. No sincroniza dispositivos ni reemplaza autoridad de la app privada.

## Pruebas de rama

- JavaScript de la vista local ejecutado con DOM y almacenamiento simulados: 275 filas base intactas, límites de fechas, apoyo temporal acotado, 2027 indefinido, guardado, reversión e historial, bloqueo de respaldo alterado, importación CSV.
- Backend ejecutado con Apps Script/Sheets simulados: lectura, override sin cambiar base, reintento idempotente, historial, conflicto por otro cambio, usuario lector, denegación de escritura a lector, sesión anónima denegada, límites de fechas.
- Sintaxis JS de ambas interfaces validada. No se ejecutaron pruebas reales de OAuth o multidevice, porque no se desplegó ninguna app ni se alteró planilla real.
