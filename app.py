"""Servidor FastAPI do gerador de cordel.

Serve a página em static/ e expõe POST /api/gerar.

Por enquanto /api/gerar devolve a saída falsa exemplos/saida-falsa-ok.json.
Quando o motor existir, troque o corpo de `gerar_rota` por uma chamada a
`gerar(gramatica, semente, max_profundidade, max_passos)`.
"""

import json
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

RAIZ = Path(__file__).resolve().parent
STATIC = RAIZ / "static"
EXEMPLOS = RAIZ / "exemplos"

app = FastAPI(title="Gerador de cordel com GLC")


class PedidoGerar(BaseModel):
    gramatica: str
    semente: Optional[int] = None
    max_profundidade: int = Field(50, ge=1)
    max_passos: int = Field(10000, ge=1)


@app.post("/api/gerar")
def gerar_rota(pedido: PedidoGerar, response: Response) -> dict:
    # TODO(Pierre): trocar o mock pelo motor real, algo como:
    #   from motor import gerar
    #   return gerar(pedido.gramatica, pedido.semente,
    #                pedido.max_profundidade, pedido.max_passos)
    # A resposta é sempre o objeto do contrato, com HTTP 200 mesmo quando ok=false.
    response.headers["X-Motor"] = "mock"
    with open(EXEMPLOS / "saida-falsa-ok.json", encoding="utf-8") as f:
        return json.load(f)


@app.get("/", include_in_schema=False)
def pagina() -> FileResponse:
    return FileResponse(STATIC / "index.html")


# Gramáticas de exemplo (a página carrega exemplos/cordel.glc ao abrir).
app.mount("/exemplos", StaticFiles(directory=EXEMPLOS), name="exemplos")
app.mount("/static", StaticFiles(directory=STATIC), name="static")
