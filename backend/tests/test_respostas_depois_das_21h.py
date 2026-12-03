"""Respostas e cobranças das 21h à meia-noite contam no dia de Brasília.

Os horários são gravados em UTC. Das 21h à meia-noite de Brasília, o relógio
UTC já está no dia seguinte. Duas consultas contavam o dia pelo relógio UTC:

- as respostas do resumo diário: o "1 - Já paguei" das 22h sumia do resumo
  daquele dia e caía no do dia seguinte;
- a aba "Hoje" das cobranças: mostrava também o que saiu ontem depois das 21h.

Os horários aqui são fixos, para o teste não depender da hora em que roda.
"""
from datetime import date, datetime

import pytest

from app.modules.clientes.models import Cliente
from app.modules.cobrancas.models import CobrancaLog, RespostaDevedor
from app.modules.cobrancas.repository import CobrancaLogRepository, RespostaRepository

DIA = date(2026, 11, 5)
#: 22h de 05/11 em Brasília: no relógio UTC já é 01h de 06/11.
AS_22H_DO_DIA = datetime(2026, 11, 6, 1, 0)
#: 22h de 04/11 em Brasília, a véspera: em UTC, 01h de 05/11.
AS_22H_DA_VESPERA = datetime(2026, 11, 5, 1, 0)


@pytest.fixture()
def cliente(db, vendedor):
    c = Cliente(vendedor_id=vendedor.id, nome="Rosangela", whatsapp_numero="5547999990001")
    db.add(c)
    db.commit()
    db.refresh(c)
    return c


def _resposta(db, vendedor, cliente, quando):
    db.add(RespostaDevedor(vendedor_id=vendedor.id, cliente_id=cliente.id,
                           opcao="1_ja_paguei", recebido_em=quando))
    db.commit()


class TestRespostasDoResumo:
    def test_resposta_das_22h_conta_no_proprio_dia(self, db, vendedor, cliente):
        _resposta(db, vendedor, cliente, AS_22H_DO_DIA)
        assert len(RespostaRepository(db).do_dia(vendedor.id, DIA)) == 1

    def test_e_nao_no_dia_seguinte(self, db, vendedor, cliente):
        _resposta(db, vendedor, cliente, AS_22H_DO_DIA)
        assert RespostaRepository(db).do_dia(vendedor.id, date(2026, 11, 6)) == []

    def test_resposta_da_vespera_nao_entra(self, db, vendedor, cliente):
        _resposta(db, vendedor, cliente, AS_22H_DA_VESPERA)
        assert RespostaRepository(db).do_dia(vendedor.id, DIA) == []


class TestAbaHojeDasCobrancas:
    def test_cobranca_da_vespera_as_22h_nao_aparece_em_hoje(self, db, vendedor, cliente):
        db.add(CobrancaLog(vendedor_id=vendedor.id, cliente_id=cliente.id, tipo="atraso",
                           conteudo="ontem", status="enviado", criado_em=AS_22H_DA_VESPERA))
        db.add(CobrancaLog(vendedor_id=vendedor.id, cliente_id=cliente.id, tipo="atraso",
                           conteudo="hoje", status="enviado", criado_em=AS_22H_DO_DIA))
        db.commit()
        linhas = CobrancaLogRepository(db).listar(vendedor.id, desde=DIA)
        assert [log.conteudo for log, _nome in linhas] == ["hoje"]
