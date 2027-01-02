// CONTROL: una demo falsa y correcta. demo.mjs debe aprobarla.
const pinta = p => p.evaluate(() => { document.body.innerHTML = '<h1>Modo demostración</h1><p>Persona ficticia: $100</p>'; localStorage.setItem('norte-demo/estado', '{"ana":100}'); });
export default { entra: pinta, usa: pinta, sale: async p => { await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('norte-demo/')).forEach(k => localStorage.removeItem(k))); await p.reload(); await new Promise(r => setTimeout(r, 700)); } };
