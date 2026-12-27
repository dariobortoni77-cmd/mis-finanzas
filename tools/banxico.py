"""Actualiza data/tarjetas-banxico.json con el comparativo semestral de Banco de México.
1. Descarga a una carpeta los seis PDF de https://www.banxico.org.mx/tarjetascat/TarjetasEntrada.jsp
   con los nombres C4500, C4501_8000, C8001_15000, C15000, Oro y Platino (.pdf).
2. python3 tools/banxico.py CARPETA AAAA-MM-DD(datos al) AAAA-MM-DD(consultado)
Se detiene si la numeración, las anualidades o el CAT no coinciden con el texto del PDF. Requiere pdftotext."""
import re,subprocess,json,os,sys
d,DATOS,CONSULTA=sys.argv[1].rstrip('/')+'/',sys.argv[2],sys.argv[3] # un cuarto argumento escribe en otro archivo, sin tocar data/
G=[('C4500','Clásica, límite hasta $4,500'),('C4501_8000','Clásica, límite de $4,501 a $8,000'),('C8001_15000','Clásica, límite de $8,001 a $15,000'),('C15000','Clásica, límite de más de $15,000'),('Oro','Oro'),('Platino','Platino')]
out=[]
for f,l in G:
    t=subprocess.run(['pdftotext','-layout',d+f+'.pdf','-'],capture_output=True,text=True).stdout.split('\n')
    # columnas por palabras con posición: más confiable que el texto
    x=subprocess.run(['pdftotext','-bbox-layout',d+f+'.pdf','-'],capture_output=True,text=True).stdout
    rows=[]
    for pi,pg in enumerate(x.split('<page ')[1:]):
        ws=[(float(a),float(b),float(c),float(e),re.sub('&amp;','&',w)) for a,b,c,e,w in re.findall(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>',pg)]
        end=min([w[1] for w in ws if w[4]=='Notas']+[1e9])
        cats=[w for w in ws if re.fullmatch(r'\d{2,4}\.\d',w[4]) and w[1]<end]
        ws=[w for w in ws if w[1]<end]
        if not cats: continue
        cx=max(w[0] for w in cats)
        for c in [w for w in cats if w[0]>cx-60]:
            y=(c[1]+c[3])/2
            rows.append([pi,y,c])
        rows_p=[r for r in rows if r[0]==pi]
        for i,r in enumerate(rows_p):
            y=r[1];same=[w for w in ws if abs((w[1]+w[3])/2-y)<4]
            pos=[w for w in same if re.fullmatch(r'\d{1,2}',w[4])]; pos=min(pos,key=lambda w:w[0])
            fee=[w for w in same if re.fullmatch(r'[\d,]+',w[4]) and w[0]>pos[0]+50 and w[2]<r[2][0]]; fee=max(fee,key=lambda w:w[0])
            r.append((int(pos[4]),int(fee[4].replace(',','')),float(r[2][4]),pos,fee,ws))
    for i,r in enumerate(rows):
        n,fee,cat,pos,fw,ws=r[3]
        P=[q for q in rows if q[0]==r[0]];j=P.index(r)
        lo=(P[j-1][1]+r[1])/2 if j else r[1]-14; hi=(P[j+1][1]+r[1])/2 if j+1<len(P) else r[1]+14
        mid=[w for w in ws if lo<(w[1]+w[3])/2<=hi and w[0]>pos[2]-1 and w[2]<fw[0]]
        links=[w for w in mid if re.search(r'www\.|https?:|\.com|de-Credito|\.mx',w[4])]
        lx=min(w[0] for w in links) if links else 1e9
        name=' '.join(w[4] for w in sorted([w for w in mid if w[2]<=lx],key=lambda w:(round(w[1]),w[0])))
        link=''.join(w[4] for w in sorted([w for w in mid if w[0]>=lx-1],key=lambda w:(round(w[1]),w[0])))
        out.append([l,n,name,link,fee,cat])
    ns=[o[1] for o in out if o[0]==l]; assert ns==list(range(1,len(ns)+1)),(l,ns)
    # contraste con el texto plano: mismas parejas anualidad/CAT en el mismo orden
    flat=[(int(a.replace(',','')),float(b)) for a,b in re.findall(r'\s([\d,]+)\s+(\d+\.\d)\s*$','\n'.join(t),re.M)]
    assert flat==[(o[4],o[5]) for o in out if o[0]==l],l
g=[];rows=[]
for l,n,name,link,fee,cat in out:
    if l not in g:g.append(l)
    rows.append([g.index(l),name.replace('&apos;',"'"),fee,cat])
o={"fuente":"Banco de México y CONDUSEF, Información comparativa de costos de tarjetas de crédito","url":"https://www.banxico.org.mx/tarjetascat/TarjetasEntrada.jsp","datosAl":DATOS,"consultado":CONSULTA,"nota":"Comisión por administración del titular en pesos y CAT de publicidad en porcentaje, como los publica la fuente. No incluye recompensas, beneficios, requisitos ni tasa de interés.","columnas":["segmento","nombre","anualidad","cat"],"segmentos":g,"tarjetas":rows}
s=json.dumps(o,ensure_ascii=False,indent=1)
s=re.sub(r'\[\s+(\d+),\s+("(?:[^"\\]|\\.)*"),\s+([\d.]+),\s+([\d.]+)\s+\]',r'[\1, \2, \3, \4]',s)
p=sys.argv[4] if len(sys.argv)>4 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','data','tarjetas-banxico.json')
open(p,'w').write(s+'\n')
print(len(rows),'tarjetas')
