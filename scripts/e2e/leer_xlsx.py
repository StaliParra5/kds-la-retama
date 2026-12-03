"""Lee la primera hoja de un .xlsx y la imprime como JSON ({"hoja": nombre, "filas": [[...], ...]}).

Solo usa la biblioteca estándar: un .xlsx es un zip con XML. Lo usa evidencias_sprint4.cjs para mostrar
el contenido del Excel que descarga cada reporte.
"""
import json
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}


def columna(ref):
    letras = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for c in letras:
        n = n * 26 + ord(c) - 64
    return n - 1


def leer(ruta):
    with zipfile.ZipFile(ruta) as z:
        compartidas = []
        if "xl/sharedStrings.xml" in z.namelist():
            raiz = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in raiz.findall("m:si", NS):
                compartidas.append("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
        libro = ET.fromstring(z.read("xl/workbook.xml"))
        hoja = libro.find("m:sheets/m:sheet", NS).get("name")
        datos = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        filas = []
        for fila in datos.iter("{%s}row" % NS["m"]):
            valores = {}
            for c in fila.findall("m:c", NS):
                tipo = c.get("t")
                v = c.find("m:v", NS)
                if tipo == "s" and v is not None:
                    valor = compartidas[int(v.text)]
                elif tipo == "inlineStr":
                    valor = "".join(t.text or "" for t in c.iter("{%s}t" % NS["m"]))
                elif v is not None:
                    numero = float(v.text)
                    valor = int(numero) if numero == int(numero) else numero
                else:
                    valor = ""
                valores[columna(c.get("r"))] = valor
            ancho = max(valores) + 1 if valores else 0
            filas.append([valores.get(i, "") for i in range(ancho)])
        return {"hoja": hoja, "filas": filas}


if __name__ == "__main__":
    print(json.dumps(leer(sys.argv[1]), ensure_ascii=False))
