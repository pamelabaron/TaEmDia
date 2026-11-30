"""Testes da API de clientes: cadastro, unicidade e isolamento entre contas."""
from app.modules.cobrancas.regras import hoje_brasilia
import uuid

import pytest

from app.core.security import criar_access_token
from app.modules.vendedores.models import Vendedor


def _dar_acesso(db, *vendedores):
    """Vigência de teste para vendedores criados direto no banco.

    O login real cria esses 7 dias sozinho (RN-A01); testes que inserem o
    vendedor na mão precisam fazer o mesmo, senão a escrita responde 402.
    """
    from datetime import date, timedelta

    from app.modules.assinatura.models import Assinatura

    for v in vendedores:
        db.add(Assinatura(vendedor_id=v.id,
                          valido_ate=hoje_brasilia() + timedelta(days=7),
                          origem="teste"))
    db.commit()


NOVO = {"nome": "Rosangela Ferreira", "whatsapp_numero": "5547999990001"}


class TestAutenticacaoObrigatoria:
    """RN01: nenhuma funcionalidade sem estar autenticado."""

    def test_listar_sem_token_e_bloqueado(self, cliente_http):
        assert cliente_http.get("/clientes").status_code == 401

    def test_cadastrar_sem_token_e_bloqueado(self, cliente_http):
        assert cliente_http.post("/clientes", json=NOVO).status_code == 401

    def test_token_invalido_e_bloqueado(self, cliente_http):
        resp = cliente_http.get("/clientes", headers={"Authorization": "Bearer invalido"})
        assert resp.status_code == 401


class TestCadastro:
    def test_cadastra_e_lista(self, cliente_http, cabecalho_auth):
        criado = cliente_http.post("/clientes", json=NOVO, headers=cabecalho_auth)
        assert criado.status_code == 201
        assert criado.json()["nome"] == NOVO["nome"]

        lista = cliente_http.get("/clientes", headers=cabecalho_auth).json()
        assert len(lista) == 1
        assert lista[0]["whatsapp_numero"] == NOVO["whatsapp_numero"]

    def test_campos_opcionais(self, cliente_http, cabecalho_auth):
        # CPF válido de verdade: desde a RN-C02 a API confere os dígitos
        # verificadores, e o "12345678900" que estava aqui não passa na conta.
        dados = {**NOVO, "cpf": "12345678909", "endereco": "Rua A, 100"}
        resp = cliente_http.post("/clientes", json=dados, headers=cabecalho_auth)
        assert resp.json()["cpf"] == "12345678909"
        assert resp.json()["endereco"] == "Rua A, 100"

    def test_novo_cliente_ja_vem_com_envio_automatico_ligado(self, cliente_http, cabecalho_auth):
        resp = cliente_http.post("/clientes", json=NOVO, headers=cabecalho_auth)
        assert resp.json()["envio_auto_ativo"] is True
        assert resp.json()["interacao_habilitada"] is True

    def test_whatsapp_duplicado_e_recusado(self, cliente_http, cabecalho_auth):
        """RF05/RN04: um número não pode se repetir na mesma conta."""
        cliente_http.post("/clientes", json=NOVO, headers=cabecalho_auth)
        repetido = cliente_http.post("/clientes", json=NOVO, headers=cabecalho_auth)
        assert repetido.status_code == 409
        assert "WhatsApp" in repetido.json()["detail"]

    def test_nome_obrigatorio(self, cliente_http, cabecalho_auth):
        resp = cliente_http.post("/clientes", json={"whatsapp_numero": "5547999990002"},
                                 headers=cabecalho_auth)
        assert resp.status_code == 422


class TestEdicaoERemocao:
    def _criar(self, cliente_http, cabecalho_auth):
        return cliente_http.post("/clientes", json=NOVO, headers=cabecalho_auth).json()["id"]

    def test_edita_dados(self, cliente_http, cabecalho_auth):
        cid = self._criar(cliente_http, cabecalho_auth)
        resp = cliente_http.patch(f"/clientes/{cid}", json={"nome": "Rosangela F. Silva"},
                                  headers=cabecalho_auth)
        assert resp.status_code == 200
        assert resp.json()["nome"] == "Rosangela F. Silva"

    def test_desliga_envio_automatico_do_cliente(self, cliente_http, cabecalho_auth):
        cid = self._criar(cliente_http, cabecalho_auth)
        resp = cliente_http.patch(f"/clientes/{cid}", json={"envio_auto_ativo": False},
                                  headers=cabecalho_auth)
        assert resp.json()["envio_auto_ativo"] is False

    def test_remover_e_soft_delete(self, cliente_http, cabecalho_auth):
        """Desativar preserva o histórico: o cliente some da lista, mas não do banco."""
        cid = self._criar(cliente_http, cabecalho_auth)
        assert cliente_http.delete(f"/clientes/{cid}", headers=cabecalho_auth).status_code == 204
        assert cliente_http.get("/clientes", headers=cabecalho_auth).json() == []

    def test_cliente_inexistente_retorna_404(self, cliente_http, cabecalho_auth):
        # Nome com duas letras: desde a RN-L01 o nome tem mínimo, e um "X"
        # pararia na validação antes de chegar na busca, devolvendo 422.
        resp = cliente_http.patch(f"/clientes/{uuid.uuid4()}", json={"nome": "Ana"},
                                  headers=cabecalho_auth)
        assert resp.status_code == 404


class TestIsolamentoEntreContas:
    """RNF07/RN02: cada vendedor só enxerga os próprios dados."""

    def test_cliente_de_outro_vendedor_nao_aparece(self, cliente_http, cabecalho_auth, db):
        cliente_http.post("/clientes", json=NOVO, headers=cabecalho_auth)

        outro = Vendedor(google_email="outro@exemplo.com", nome="Outro")
        db.add(outro)
        db.commit()
        db.refresh(outro)
        _dar_acesso(db, outro)
        cabecalho_outro = {"Authorization": f"Bearer {criar_access_token(outro.id)}"}

        assert cliente_http.get("/clientes", headers=cabecalho_outro).json() == []

    def test_mesmo_numero_pode_existir_em_contas_diferentes(self, cliente_http, cabecalho_auth, db):
        cliente_http.post("/clientes", json=NOVO, headers=cabecalho_auth)

        outro = Vendedor(google_email="outro2@exemplo.com", nome="Outro 2")
        db.add(outro)
        db.commit()
        db.refresh(outro)
        _dar_acesso(db, outro)
        cabecalho_outro = {"Authorization": f"Bearer {criar_access_token(outro.id)}"}

        resp = cliente_http.post("/clientes", json=NOVO, headers=cabecalho_outro)
        assert resp.status_code == 201

    def test_nao_edita_cliente_de_outra_conta(self, cliente_http, cabecalho_auth, db):
        cid = cliente_http.post("/clientes", json=NOVO, headers=cabecalho_auth).json()["id"]

        outro = Vendedor(google_email="outro3@exemplo.com", nome="Outro 3")
        db.add(outro)
        db.commit()
        db.refresh(outro)
        _dar_acesso(db, outro)
        cabecalho_outro = {"Authorization": f"Bearer {criar_access_token(outro.id)}"}

        resp = cliente_http.patch(f"/clientes/{cid}", json={"nome": "Invadido"},
                                  headers=cabecalho_outro)
        assert resp.status_code == 404


class TestValidacaoPelaApi:
    """A regra de CPF e telefone vale mesmo sem passar pelo formulário.

    O formulário do site também confere, para avisar na hora. Estes testes
    cobrem quem chama a API direto, que é onde a tela não alcança. Os casos
    da regra em si estão em test_regras_cliente.py; aqui só se confirma que
    a API aplica a regra e responde 422, e não 201 com dado ruim.
    """

    def test_numero_sem_ddd_e_recusado(self, cliente_http, cabecalho_auth):
        dados = {**NOVO, "whatsapp_numero": "999990000"}
        resp = cliente_http.post("/clientes", json=dados, headers=cabecalho_auth)
        assert resp.status_code == 422
        assert "DDD" in resp.text

    def test_numero_sem_codigo_do_pais_ganha_o_55(self, cliente_http, cabecalho_auth):
        """O que a pessoa digita não precisa ter o 55; o que é guardado, sim."""
        dados = {**NOVO, "whatsapp_numero": "(47) 98888-0000"}
        resp = cliente_http.post("/clientes", json=dados, headers=cabecalho_auth)
        assert resp.status_code == 201
        assert resp.json()["whatsapp_numero"] == "5547988880000"

    def test_a_tela_recebe_o_numero_formatado(self, cliente_http, cabecalho_auth):
        """RN-C01, no formato pedido pela autora em 2026-11-11: "(47) 99999-0000"."""
        resp = cliente_http.post("/clientes", json=NOVO, headers=cabecalho_auth)
        assert resp.json()["whatsapp_formatado"] == "(47) 99999-0001"

    def test_codigo_de_pais_diferente_e_respeitado(self, cliente_http, cabecalho_auth):
        dados = {**NOVO, "whatsapp_numero": "912345678", "codigo_pais": "351"}
        resp = cliente_http.post("/clientes", json=dados, headers=cabecalho_auth)
        assert resp.status_code == 201
        assert resp.json()["whatsapp_numero"] == "351912345678"

    def test_cpf_invalido_e_recusado(self, cliente_http, cabecalho_auth):
        dados = {**NOVO, "cpf": "11111111111"}
        resp = cliente_http.post("/clientes", json=dados, headers=cabecalho_auth)
        assert resp.status_code == 422

    def test_cpf_com_pontuacao_e_guardado_so_com_digitos(self, cliente_http, cabecalho_auth):
        dados = {**NOVO, "cpf": "529.982.247-25"}
        resp = cliente_http.post("/clientes", json=dados, headers=cabecalho_auth)
        assert resp.status_code == 201
        assert resp.json()["cpf"] == "52998224725"

    def test_cpf_invalido_na_edicao_tambem_e_recusado(self, cliente_http, cabecalho_auth):
        """A trava não pode valer só no cadastro."""
        criado = cliente_http.post("/clientes", json=NOVO, headers=cabecalho_auth)
        cid = criado.json()["id"]

        resp = cliente_http.patch(f"/clientes/{cid}", json={"cpf": "00000000000"},
                                  headers=cabecalho_auth)
        assert resp.status_code == 422
