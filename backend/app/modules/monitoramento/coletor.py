"""Coletor das requisições: grava em lote, fora do caminho da requisição.

A requisição só deixa um "bilhete" numa fila e segue. Uma thread grava os
bilhetes no banco a cada 2 segundos, ou antes se juntar um lote cheio. Se a fila
encher num pico de acesso, o bilhete é descartado e contado: o monitoramento
nunca deixa a vendedora esperando.

Cada processo da API tem o seu coletor (a produção roda 2 workers).
"""
from __future__ import annotations

import logging
import queue
import threading
import time
import uuid
from dataclasses import asdict, dataclass
from datetime import datetime
from typing import Callable

from sqlalchemy import insert
from sqlalchemy.orm import Session

from app.modules.monitoramento.regras import LENTA_MS

logger = logging.getLogger(__name__)

#: De quanto em quanto tempo a lista de bloqueios é relida do banco.
RELEITURA_BLOQUEIOS_S = 60


@dataclass(frozen=True)
class Amostra:
    instante: datetime
    rota: str
    metodo: str
    status: int
    duracao_ms: int
    ip: str
    vendedor_id: uuid.UUID | None


def gravar_no_banco(lote: list[Amostra], sessao: Session | None = None) -> None:
    """Grava um lote de uma vez só (um INSERT com várias linhas)."""
    from app.db.session import SessionLocal
    from app.modules.monitoramento.models import RequisicaoLog

    if not lote:
        return
    linhas = [
        {**asdict(a), "eh_erro": a.status >= 500, "eh_lenta": a.duracao_ms > LENTA_MS}
        for a in lote
    ]
    propria = sessao is None
    sessao = sessao or SessionLocal()
    try:
        sessao.execute(insert(RequisicaoLog), linhas)
        sessao.commit()
    finally:
        if propria:
            sessao.close()


class Coletor:
    def __init__(
        self,
        gravar: Callable[[list[Amostra]], None],
        capacidade: int = 5000,
        lote: int = 200,
        intervalo_s: float = 2.0,
    ) -> None:
        self.gravar = gravar
        self.lote = lote
        self.intervalo_s = intervalo_s
        self._fila: queue.Queue[Amostra] = queue.Queue(maxsize=capacidade)
        self.descartadas = 0
        self._parar = threading.Event()
        self._thread: threading.Thread | None = None

    def registrar(self, amostra: Amostra) -> bool:
        """Deixa o bilhete na fila sem esperar. Fila cheia: descarta e conta."""
        try:
            self._fila.put_nowait(amostra)
            return True
        except queue.Full:
            self.descartadas += 1
            return False

    def descarregar(self) -> int:
        """Grava tudo o que está na fila, em lotes. Devolve quantas gravou."""
        gravadas = 0
        while True:
            lote: list[Amostra] = []
            while len(lote) < self.lote:
                try:
                    lote.append(self._fila.get_nowait())
                except queue.Empty:
                    break
            if not lote:
                return gravadas
            try:
                self.gravar(lote)
                gravadas += len(lote)
            except Exception:  # o monitoramento nunca derruba a API
                logger.exception("Monitoramento: falha ao gravar %s requisições", len(lote))

    def esvaziar(self) -> None:
        """Joga fora o que está na fila (usado pelos testes)."""
        while True:
            try:
                self._fila.get_nowait()
            except queue.Empty:
                return

    # --------------------------------------------------------- thread de fundo
    def iniciar(self) -> None:
        if self._thread is not None:
            return
        self._parar.clear()
        self._thread = threading.Thread(target=self._laco, name="monitoramento", daemon=True)
        self._thread.start()

    def parar(self) -> None:
        self._parar.set()
        if self._thread is not None:
            self._thread.join(timeout=5)
            self._thread = None
        self.descarregar()

    def _laco(self) -> None:
        from app.modules.monitoramento.porteiro import bloqueios

        ultima_releitura = 0.0
        while not self._parar.wait(self.intervalo_s):
            self.descarregar()
            if time.monotonic() - ultima_releitura >= RELEITURA_BLOQUEIOS_S:
                try:
                    bloqueios.recarregar()
                except Exception:
                    logger.exception("Monitoramento: falha ao reler os bloqueios")
                ultima_releitura = time.monotonic()


coletor = Coletor(gravar=gravar_no_banco)
