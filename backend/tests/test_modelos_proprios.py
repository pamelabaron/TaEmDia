"""Modelos de mensagem criados pela vendedora (RF21).

Cada tipo (lembrete, vencimento, atraso) pode ter vários textos, e um deles
fica "em uso": é o que a cobrança manda. A chave Ligada/Desligada continua
valendo para o tipo inteiro, como antes.
"""
import uuid
from datetime import timedelta

import pytest

from app.modules.cobrancas.regras import hoje_brasilia

TEXTO = "Oi, {nome_cliente}! Sua parcela de {valor_parcela} vence dia {data_vencimento}."


def _padroes(cliente_http, cabecalho):
    return {t["tipo"]: t for t in cliente_http.get("/templates", headers=cabecalho).json()}


def _criar(cliente_http, cabecalho, **extra):
    corpo = {"tipo": "lembrete", "titulo": "Lembrete carinhoso", "corpo": TEXTO, **extra}
    return cliente_http.post("/templates", headers=cabecalho, json=corpo)


def _em_uso(cliente_http, cabecalho, tipo):
    lista = cliente_http.get("/templates", headers=cabecalho).json()
    em_uso = [t for t in lista if t["tipo"] == tipo and t["em_uso"]]
    assert len(em_uso) == 1, "cada tipo tem exatamente um texto em uso"
    return em_uso[0]


class TestCriar:
    def test_cria_e_ja_passa_a_usar(self, cliente_http, cabecalho_auth):
        r = _criar(cliente_http, cabecalho_auth)
        assert r.status_code == 201
        novo = r.json()
        assert novo["is_padrao"] is False and novo["em_uso"] is True
        assert _em_uso(cliente_http, cabecalho_auth, "lembrete")["id"] == novo["id"]

    def test_pode_criar_sem_usar(self, cliente_http, cabecalho_auth):
        padrao = _padroes(cliente_http, cabecalho_auth)["lembrete"]
        novo = _criar(cliente_http, cabecalho_auth, usar=False).json()
        assert novo["em_uso"] is False
        assert _em_uso(cliente_http, cabecalho_auth, "lembrete")["id"] == padrao["id"]

    def test_os_outros_tipos_nao_mudam(self, cliente_http, cabecalho_auth):
        antes = _padroes(cliente_http, cabecalho_auth)
        _criar(cliente_http, cabecalho_auth)
        assert _em_uso(cliente_http, cabecalho_auth, "atraso")["id"] == antes["atraso"]["id"]

    def test_tipo_desconhecido_e_recusado(self, cliente_http, cabecalho_auth):
        assert _criar(cliente_http, cabecalho_auth, tipo="promocao").status_code == 422

    def test_texto_vazio_e_recusado(self, cliente_http, cabecalho_auth):
        assert _criar(cliente_http, cabecalho_auth, corpo="").status_code == 422

    def test_novo_herda_a_chave_desligada_do_tipo(self, cliente_http, cabecalho_auth):
        padrao = _padroes(cliente_http, cabecalho_auth)["lembrete"]
        cliente_http.patch(f"/templates/{padrao['id']}", headers=cabecalho_auth, json={"ativo": False})
        assert _criar(cliente_http, cabecalho_auth).json()["ativo"] is False

    def test_tem_limite_por_tipo(self, cliente_http, cabecalho_auth):
        for i in range(9):
            assert _criar(cliente_http, cabecalho_auth, titulo=f"Texto {i}").status_code == 201
        r = _criar(cliente_http, cabecalho_auth, titulo="Um a mais")
        assert r.status_code == 409

    def test_exige_assinatura(self, cliente_http, cabecalho_vencido):
        assert _criar(cliente_http, cabecalho_vencido).status_code == 402


class TestUsar:
    def test_troca_o_texto_em_uso(self, cliente_http, cabecalho_auth):
        padrao = _padroes(cliente_http, cabecalho_auth)["lembrete"]
        _criar(cliente_http, cabecalho_auth)
        r = cliente_http.post(f"/templates/{padrao['id']}/usar", headers=cabecalho_auth)
        assert r.status_code == 200
        assert _em_uso(cliente_http, cabecalho_auth, "lembrete")["id"] == padrao["id"]

    def test_nao_usa_texto_de_outra_conta(self, cliente_http, cabecalho_auth):
        r = cliente_http.post(f"/templates/{uuid.uuid4()}/usar", headers=cabecalho_auth)
        assert r.status_code == 404


class TestChaveDoTipo:
    def test_desligar_vale_para_todos_os_textos_do_tipo(self, cliente_http, cabecalho_auth):
        novo = _criar(cliente_http, cabecalho_auth).json()
        cliente_http.patch(f"/templates/{novo['id']}", headers=cabecalho_auth, json={"ativo": False})
        lista = cliente_http.get("/templates", headers=cabecalho_auth).json()
        assert all(t["ativo"] is False for t in lista if t["tipo"] == "lembrete")
        assert all(t["ativo"] is True for t in lista if t["tipo"] != "lembrete")


class TestExcluir:
    def test_exclui_modelo_proprio_fora_de_uso(self, cliente_http, cabecalho_auth):
        novo = _criar(cliente_http, cabecalho_auth, usar=False).json()
        assert cliente_http.delete(f"/templates/{novo['id']}", headers=cabecalho_auth).status_code == 204
        ids = {t["id"] for t in cliente_http.get("/templates", headers=cabecalho_auth).json()}
        assert novo["id"] not in ids

    def test_nao_exclui_o_texto_em_uso(self, cliente_http, cabecalho_auth):
        novo = _criar(cliente_http, cabecalho_auth).json()
        assert cliente_http.delete(f"/templates/{novo['id']}", headers=cabecalho_auth).status_code == 409

    def test_nao_exclui_o_padrao(self, cliente_http, cabecalho_auth):
        padrao = _padroes(cliente_http, cabecalho_auth)["lembrete"]
        _criar(cliente_http, cabecalho_auth)  # o padrão sai de uso
        assert cliente_http.delete(f"/templates/{padrao['id']}", headers=cabecalho_auth).status_code == 409


class TestCobrancaUsaOTextoEmUso:
    """Para cada campo que a tela grava, um teste que mostre o efeito dele
    (zona morta: a chave que nenhuma regra lia)."""

    @pytest.fixture()
    def parcela_atrasada(self, db, vendedor):
        from decimal import Decimal

        from app.modules.clientes.models import Cliente
        from app.modules.vendas.models import Parcela, Venda

        cliente = Cliente(vendedor_id=vendedor.id, nome="Maria", whatsapp_numero="5547999990000")
        db.add(cliente)
        db.commit()
        venda = Venda(vendedor_id=vendedor.id, cliente_id=cliente.id, valor_total=Decimal("100"),
                      num_parcelas=1, data_primeira_parcela=hoje_brasilia() - timedelta(days=3))
        db.add(venda)
        db.commit()
        parcela = Parcela(venda_id=venda.id, numero_parcela=1, valor=Decimal("100"),
                          data_vencimento=hoje_brasilia() - timedelta(days=3))
        db.add(parcela)
        db.commit()
        return parcela

    def test_cobranca_manual_sai_com_o_texto_novo(self, cliente_http, cabecalho_auth, parcela_atrasada):
        _criar(cliente_http, cabecalho_auth, tipo="atraso", titulo="Atraso gentil",
               corpo="Oi, {nome_cliente}, lembrete amigo da parcela atrasada.")
        r = cliente_http.post(f"/cobrancas/{parcela_atrasada.id}/disparar", headers=cabecalho_auth)
        assert r.status_code == 200
        assert "lembrete amigo" in r.json()["conteudo"]
