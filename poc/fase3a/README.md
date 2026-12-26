# Prueba de concepto · Fase 3A

Aislada de la aplicación: no la importa, no se publica y no contiene datos reales de nadie. Los precios y símbolos son inventados.

```bash
npm install
```

```bash
node herramientas/prueba.mjs 1500 504
```

Argumentos: número de empresas, número de sesiones y, opcional, una carpeta con marcos (`frames`) de la SEC en JSON.
Arranca el simulador oficial de Cloudflare (workerd y D1), carga la historia, prueba fallas, mide y borra todo.

Las rutas `/p/*` solo existen con `PRUEBAS=1`. **No desplegar esta versión**: las rutas de prueba aceptan SQL directo.
