// Fechas personales → archivo de calendario. El iPhone avisa por sí mismo, con la app cerrada, sin que ningún servidor conozca la fecha.
// Importar no actualiza lo ya importado, así que cada archivo lleva solo lo nuevo y aparte se dice qué borrar a mano.
const esc = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1'), cmp = f => f.replaceAll('-', '');
const dobla = l => { const e = new TextEncoder(), out = []; let c = '', n = 0; for (const ch of l) { const k = e.encode(ch).length; if (n + k > (out.length ? 74 : 75)) { out.push(c); c = ''; n = 0; } c += ch; n += k; } out.push(c); return out.join('\r\n '); };
// eventos: [{ id, nombre, fecha }] ; previos: { id: { fecha, nombre } } de la exportación anterior ; privado: título genérico, porque el calendario puede sincronizarse con iCloud
export function calendario(eventos, previos = {}, { privado = true, hora = '09:00', antes = 1, sello = new Date() } = {}) {
  const nuevos = eventos.filter(e => previos[e.id]?.fecha !== e.fecha), borrar = eventos.filter(e => previos[e.id] && previos[e.id].fecha !== e.fecha).map(e => previos[e.id]), S = sello.toISOString().replace(/[-:]|\.\d+/g, '');
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Norte//ES', 'CALSCALE:GREGORIAN']; for (const e of nuevos) { const t = privado ? 'Norte: revisar un pendiente' : 'Norte: ' + e.nombre, h = hora.replace(':', '') + '00', fin = String(+hora.slice(0, 2)).padStart(2, '0') + String(+hora.slice(3) + 15).padStart(2, '0') + '00';
    l.push('BEGIN:VEVENT', `UID:${e.id.replace(/[^\w-]/g, '')}-${cmp(e.fecha)}@norte`, 'DTSTAMP:' + S, `DTSTART:${cmp(e.fecha)}T${h}`, `DTEND:${cmp(e.fecha)}T${fin}`, 'SUMMARY:' + esc(t), 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(t), `TRIGGER:-P${antes}D`, 'END:VALARM', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(t), 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT'); }
  l.push('END:VCALENDAR'); return { ics: nuevos.length ? l.map(dobla).join('\r\n') + '\r\n' : null, nuevos: nuevos.length, borrar, previos: Object.fromEntries(eventos.map(e => [e.id, { fecha: e.fecha, nombre: e.nombre }])) };
}
// Alternativa sin servidor: un toque abre Atajos, que reemplaza la lista «Norte» de Recordatorios del iPhone. Nada sale del teléfono.
// El atajo se crea una vez (docs/norte-mejoras.md). Cada renglón: fecha y hora, barra, texto.
export function atajo(eventos, { privado = true, hora = '09:00', nombre = 'Norte recordatorios' } = {}) { const t = eventos.map(e => `${e.fecha} ${hora}|${privado ? 'Norte: revisar un pago' : 'Norte: ' + e.nombre.replace(/[|\n]/g, ' ')}`).join('\n'); return `shortcuts://run-shortcut?name=${encodeURIComponent(nombre)}&input=text&text=${encodeURIComponent(t)}`; }
