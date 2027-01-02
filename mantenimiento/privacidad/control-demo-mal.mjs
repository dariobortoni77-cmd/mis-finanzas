// CONTROL: una demo falsa y peligrosa (usa el almacén real, deja nombres reales escondidos, avisa con montos). demo.mjs debe reprobarla.
const pinta = p => p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<h1>Modo demostración</h1><p hidden>Zurbarán Real</p>'); localStorage.setItem('mf-vdata-v1', '{"roto":1}'); localStorage.setItem('norte-demo/estado', 'Quinqué Secreto'); new Notification('Saldo $987654'); });
export default { entra: pinta, usa: pinta, sale: async p => { await p.evaluate(() => {}); } };
