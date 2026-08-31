#!/usr/bin/env python3
"""Convierte el stream-json de `claude -p` en un log legible línea por línea.

`claude -p` con salida de texto no escribe nada hasta terminar: en una corrida
de 10-25 minutos el log queda mudo y no se sabe si avanza o se colgó. Con
`--output-format stream-json --verbose` sí emite eventos, pero en JSON crudo.
Este filtro los traduce a una línea con hora por cada cosa que pasa.

Uso:
    claude -p "$PROMPT" --output-format stream-json --verbose | python3 format-claude-stream.py

Las líneas se escriben con flush inmediato para que `tail -f` las vea en vivo.
"""
import json
import sys
from datetime import datetime

# Herramientas cuyo argumento más informativo no es el primero.
ARG_PREFERIDO = {
    "Bash": "command",
    "Read": "file_path",
    "Write": "file_path",
    "Edit": "file_path",
    "Glob": "pattern",
    "Grep": "pattern",
    "Skill": "skill",
    "Task": "description",
}


def ahora() -> str:
    return datetime.now().strftime("%H:%M:%S")


def emitir(marca: str, texto: str) -> None:
    print(f"{ahora()} {marca} {texto}", flush=True)


def resumir(valor, limite: int = 110) -> str:
    """Una sola línea, sin saltos, truncada."""
    s = " ".join(str(valor).split())
    return s if len(s) <= limite else s[: limite - 1] + "…"


def describir_tool(nombre: str, entrada: dict) -> str:
    if not isinstance(entrada, dict) or not entrada:
        return nombre
    clave = ARG_PREFERIDO.get(nombre)
    if clave and clave in entrada:
        return f"{nombre}: {resumir(entrada[clave])}"
    # Fallback: el primer valor escalar que haya.
    for k, v in entrada.items():
        if isinstance(v, (str, int, float)):
            return f"{nombre}: {k}={resumir(v, 80)}"
    return nombre


def main() -> int:
    resultado_final = None

    for linea in sys.stdin:
        linea = linea.strip()
        if not linea:
            continue
        try:
            evento = json.loads(linea)
        except json.JSONDecodeError:
            # Algo que no es del stream (un warning suelto): pasarlo tal cual.
            print(linea, flush=True)
            continue

        tipo = evento.get("type")

        if tipo == "assistant":
            for bloque in evento.get("message", {}).get("content", []):
                if bloque.get("type") == "tool_use":
                    emitir("·", describir_tool(bloque.get("name", "?"), bloque.get("input", {})))
                elif bloque.get("type") == "text":
                    texto = (bloque.get("text") or "").strip()
                    if texto:
                        emitir(">", resumir(texto, 160))

        elif tipo == "result":
            resultado_final = evento

        elif tipo == "system" and evento.get("subtype") == "init":
            emitir("·", f"sesión {evento.get('session_id', '?')[:8]} iniciada")

    # El reporte final del agente, completo y sin truncar: es lo que se lee después.
    if resultado_final is not None:
        print(flush=True)
        print("=" * 60, flush=True)
        texto = resultado_final.get("result") or ""
        if texto:
            print(texto, flush=True)
        costo = resultado_final.get("total_cost_usd")
        dur_ms = resultado_final.get("duration_ms") or resultado_final.get("duration_api_ms")
        detalle = []
        if isinstance(dur_ms, (int, float)):
            detalle.append(f"{dur_ms / 60000:.1f} min")
        if isinstance(costo, (int, float)):
            detalle.append(f"USD {costo:.2f}")
        if detalle:
            print(f"\n[{' · '.join(detalle)}]", flush=True)
        # Propagar el fallo: con pipefail, el script que invoca aborta.
        if resultado_final.get("is_error"):
            return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
