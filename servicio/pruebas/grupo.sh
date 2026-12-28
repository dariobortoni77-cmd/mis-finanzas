#!/bin/sh
# Corre todas las pruebas en paralelo (unos 70 s con 4 núcleos). Falla si alguna falla.
cd "$(dirname "$0")/.." || exit 1; export NODE_NO_WARNINGS=1; d=$(mktemp -d); i=0; pids=
corre() { i=$((i+1)); ( "$@" > "$d/$i" 2>&1; echo $? > "$d/$i.fin" ) & }
corre node pruebas/agenda.test.mjs; corre node pruebas/push.test.mjs; corre node pruebas/dispositivo.test.mjs
for s in 1-6 7-12 13-18 19-24; do corre env SOLO=Muertes SEMILLAS=$s node pruebas/servicio.test.mjs; done
corre env SOLO="Un mes,Consultas,Respeta,El dis,Avisos,Consumo,Ninguna" node pruebas/servicio.test.mjs
corre env SOLO="Recup" node pruebas/servicio.test.mjs
corre env SOLO="Proveedor,Cierre,México,Al ac,Sin,Turnos,Aviso que,Preferencias" node pruebas/servicio.test.mjs
corre env SOLO="Rechaza,Un lad,GitHub,Cambiar,Alerta p" node pruebas/servicio.test.mjs
corre env SOLO=1,2,3,4,5,6 node pruebas/revision.test.mjs; corre env SOLO=7,8,9,10,11,12,13,14,15,16,17 node pruebas/revision.test.mjs
for s in 1,2,3 4,5,6 7,8,9 10,11,12 13,14,15,16,17,18; do corre env SOLO=$s node pruebas/integrado.test.mjs; done; for s in 1 4; do corre env SOLO=20 SEMILLAS=$s node pruebas/integrado.test.mjs; done
corre node pruebas/app-completa.mjs
for s in 1,2,3,4 5 6,7,8,9; do corre env SOLO=$s node pruebas/integridad.test.mjs; done
wait; m=0; for f in $(seq 1 $i); do cut -c1-400 "$d/$f"; [ "$(cat "$d/$f.fin")" = 0 ] || m=1; done; rm -rf "$d"; exit $m
