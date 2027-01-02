// BASE=… node guarda-estado.mjs <meses> <semilla> <perfil> <archivo>   Deja un estado ficticio para las pruebas de pantalla
const [me, se, pe, a] = process.argv.slice(2); const fs = await import('node:fs'); process.argv[1] = 'x'; const { vive } = await import('./vida.mjs'); fs.writeFileSync(a, JSON.stringify((await vive(+me, +se, pe)).estado)); process.exit(0);
