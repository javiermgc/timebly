// All user-facing Spanish copy lives here (copied from the mockup).
import { dayLabel, formatDuration, hm } from '../../shared/time.ts';

const lower = (d: string) => dayLabel(d).toLowerCase();
const tareas = (n: number) => (n === 1 ? 'tarea' : 'tareas');

export const S = {
  updateReady: 'Nueva versión disponible',
  push: {
    unsupported: 'Este navegador no admite avisos. En iPhone, añade Timebly a la pantalla de inicio.',
    denied: 'Los avisos están bloqueados. Actívalos en los ajustes del navegador.',
    error: 'No se pudieron activar los avisos. Inténtalo de nuevo.',
  },
  update: 'Actualizar',
  undo: 'Deshacer',
  restore: 'Recuperar',
  saved: 'Tarea guardada',
  /** "de ayer" / "de hace 3 días": how long a carried task has been pending. */
  carried: (days: number) => (days <= 1 ? 'de ayer' : `de hace ${days} días`),
  dropped: (t: string) => `«${t}» descartada`,
  toTomorrow: (t: string, date: string) => `«${t}» pasa al ${lower(date)}`,
  movedToNextDay: (n: number, date: string) =>
    `${n} ${n === 1 ? 'tarea pasa' : 'tareas pasan'} al brain dump del ${lower(date)}`,
  movedToToday: (n: number) => `${n} ${n === 1 ? 'tarea pasa' : 'tareas pasan'} al brain dump de hoy`,
  boxed: (t: string, start: number) => `«${t}» tiene caja a las ${hm(start)}`,
  moved: (t: string, start: number, len: number) => `«${t}» · ${hm(start)}–${hm(start + len)}`,
  overlap: (t: string) => `Se solaparía con «${t}».`,
  overlapRevert: (t: string) => `Se solaparía con «${t}». La caja vuelve a su sitio.`,
  overlapRevertTask: (t: string) => `Se solaparía con «${t}». La tarea vuelve a su sitio.`,
  overlapWith: (t: string, s: number, l: number) => `Se solapa con «${t}» (${hm(s)}–${hm(s + l)}).`,
  durationOverlap: (len: number, t: string) => `Con ${formatDuration(len)} se solaparía con «${t}».`,
  slotBusy: (t: string, s: number, l: number) => `A esa hora ya está «${t}» (${hm(s)}–${hm(s + l)}).`,
  noRoom: (end: number) => `No cabe antes de las ${hm(end)}.`,
  outOfRange: (a: number, z: number) => `Elige una hora entre las ${hm(a)} y las ${hm(z)}.`,
  topLimit: 'Ya tienes 3 prioridades. Quita una primero.',
  rangeOne: (t: string, a: number, z: number) =>
    `«${t}» queda fuera de ${hm(a)}–${hm(z)} y vuelve al brain dump`,
  rangeMany: (n: number, a: number, z: number) =>
    `${n} cajas quedan fuera de ${hm(a)}–${hm(z)} y vuelven al brain dump`,
  notice: {
    overlap: (t: string) => `«${t}» ha perdido su hueco, está en el brain dump`,
    top_limit: (t: string) => `«${t}» se queda sin ★: ya había 3 prioridades`,
    out_of_range: (t: string) => `«${t}» queda fuera del horario y vuelve al brain dump`,
    edited_deleted: (t: string) => `«${t}» se eliminó en otro dispositivo`,
  },
  offline: (n: number) =>
    n ? `Sin conexión · ${n} ${n === 1 ? 'cambio pendiente' : 'cambios pendientes'}` : 'Sin conexión',
  syncing: 'Sincronizando…',
  importer: {
    error: {
      not_json: 'Ese fichero no es un JSON. Elige la copia que descargaste con «Exportar mis datos».',
      not_backup:
        'Ese fichero no es una copia de Timebly. Elige la que descargaste con «Exportar mis datos».',
      unsupported_version:
        'Esta copia es de una versión más nueva de Timebly. Actualiza la app e inténtalo otra vez.',
      invalid: 'La copia está dañada o incompleta. No se ha importado nada.',
      offline: 'Sin conexión. Importar necesita conectar con el servidor; no se ha importado nada.',
      failed: 'No se pudo importar. No se ha cambiado nada; inténtalo de nuevo.',
    },
    file: (n: number, date: string) => `${n} ${tareas(n)} · copia del ${date}`,
    summary: (added: number, updated: number, skipped: number) =>
      [
        `${added} ${added === 1 ? 'añadida' : 'añadidas'}`,
        `${updated} ${updated === 1 ? 'actualizada' : 'actualizadas'}`,
        `${skipped} ${skipped === 1 ? 'omitida' : 'omitidas'}`,
      ].join(' · '),
  },
  tareas,
  lower,
};
