"""O "dia de hoje" do sistema inteiro é o de Brasília (RN11).

O container roda em UTC. Das 21h à meia-noite de Brasília ele já está no dia
seguinte, e quem pergunta o dia a ele erra por um dia:

- a parcela que vence hoje aparecia como atrasada;
- o pagamento confirmado às 22h era gravado com a data de amanhã;
- a assinatura vencia três horas antes, no último dia.

A cobrança já tinha sido corrigida (test_dia_de_brasilia.py). Aqui a regra
passa a valer para todos os módulos.
"""
import ast
import re
from datetime import date
from pathlib import Path

import pytest

from app.modules.vendas import schemas as vendas_schemas
from app.modules.vendas import service as vendas_service
from app.modules.vendas.models import Parcela

APP = Path(__file__).resolve().parents[1] / "app"


def test_nenhum_modulo_pergunta_o_dia_ao_relogio_do_container():
    """Se alguém voltar a escrever date.today() em qualquer módulo, o bug volta."""
    # "Não use date.today()" é o aviso na documentação da função certa.
    chamada = re.compile(r"(?<!use )date\.today\(\)")
    culpados = sorted(
        str(arquivo.relative_to(APP))
        for arquivo in APP.rglob("*.py")
        if chamada.search(arquivo.read_text(encoding="utf-8"))
    )
    assert culpados == [], f"date.today() usa o dia UTC do container: {culpados}"


def _chama_date_today(codigo: str) -> bool:
    """Procura uma chamada de verdade a date.today(), e não a palavra num texto.

    Lê o código como o Python lê (ast), para não confundir a chamada com os
    avisos escritos em comentários e docstrings, como os deste arquivo.
    """
    for no in ast.walk(ast.parse(codigo)):
        if (isinstance(no, ast.Call) and isinstance(no.func, ast.Attribute)
                and no.func.attr == "today" and isinstance(no.func.value, ast.Name)
                and no.func.value.id == "date"):
            return True
    return False


def test_nenhum_teste_pergunta_o_dia_ao_relogio_do_container():
    """Os testes também precisam do dia de Brasília.

    Com date.today() num teste, o teste e o sistema discordavam das 21h à
    meia-noite: o teste montava a assinatura ou a parcela com o dia UTC, e o
    sistema conferia com o de Brasília. Dezenove testes falhavam só nesse
    horário, e passavam no resto do dia.
    """
    testes = Path(__file__).resolve().parent
    culpados = sorted(
        arquivo.name
        for arquivo in testes.rglob("*.py")
        if _chama_date_today(arquivo.read_text(encoding="utf-8"))
    )
    assert culpados == [], f"date.today() usa o dia UTC do container: {culpados}"


def test_parcela_que_vence_hoje_nao_fica_atrasada_as_22h(monkeypatch):
    """22h do dia 6 em Brasília; o container já está no dia 7."""
    monkeypatch.setattr(vendas_service, "hoje_brasilia", lambda: date(2026, 11, 6))
    parcela = Parcela(numero_parcela=1, valor=100, data_vencimento=date(2026, 11, 6))
    assert vendas_service.calcular_status(parcela) == "pendente"


def test_pagamento_confirmado_as_22h_fica_no_dia_de_brasilia(db, vendedor, monkeypatch):
    from app.modules.clientes.models import Cliente
    from app.modules.clientes.repository import ClienteRepository
    from app.modules.vendas.models import Venda
    from app.modules.vendas.repository import ParcelaRepository, VendaRepository

    cliente = Cliente(vendedor_id=vendedor.id, nome="Rosa", whatsapp_numero="5547999990001")
    db.add(cliente)
    db.commit()
    venda = Venda(vendedor_id=vendedor.id, cliente_id=cliente.id, valor_total=100,
                  num_parcelas=1, data_primeira_parcela=date(2026, 11, 6))
    venda.parcelas.append(Parcela(numero_parcela=1, valor=100, data_vencimento=date(2026, 11, 6)))
    db.add(venda)
    db.commit()

    monkeypatch.setattr(vendas_service, "hoje_brasilia", lambda: date(2026, 11, 6))
    servico = vendas_service.VendasService(VendaRepository(db), ParcelaRepository(db), ClienteRepository(db))
    paga = servico.confirmar_pagamento(vendedor.id, venda.parcelas[0].id)

    assert paga.data_pagamento == date(2026, 11, 6)


def test_venda_pode_ser_registrada_no_dia_29_de_fevereiro(monkeypatch):
    """Em ano bissexto, "um ano atrás" de 29/02 não existe. A conta da faixa de
    datas estourava, e nenhuma venda era aceita naquele dia."""
    monkeypatch.setattr(vendas_schemas, "hoje_brasilia", lambda: date(2028, 2, 29))
    venda = vendas_schemas.VendaCreate(
        cliente_id="3f2a0c1e-8d4b-4f6a-9c2e-1b7d5e9a0f11",
        valor_total=100, num_parcelas=2, data_primeira_parcela=date(2028, 3, 10),
    )
    assert venda.data_primeira_parcela == date(2028, 3, 10)


def test_no_dia_29_a_faixa_de_datas_continua_valendo(monkeypatch):
    monkeypatch.setattr(vendas_schemas, "hoje_brasilia", lambda: date(2028, 2, 29))
    with pytest.raises(ValueError):
        vendas_schemas.VendaCreate(
            cliente_id="3f2a0c1e-8d4b-4f6a-9c2e-1b7d5e9a0f11",
            valor_total=100, num_parcelas=2, data_primeira_parcela=date(2020, 1, 1),
        )
