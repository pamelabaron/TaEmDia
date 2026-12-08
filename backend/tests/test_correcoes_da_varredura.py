"""Erros encontrados na leitura completa do código, em 2026-11-14.

Cada teste descreve o que acontecia antes da correção.
"""
from datetime import timedelta

import pytest

from app.modules.cobrancas.regras import agora_brasilia
from app.modules.cobrancas.repository import CobrancaLogRepository, CobrancaParcelaRepository
from app.modules.cobrancas.service import CobrancaService
from app.modules.templates.repository import TemplateRepository
from app.modules.whatsapp.client import ResultadoEnvio

HOJE = agora_brasilia().date()


def _cliente(http, auth, numero="(47) 99999-0001", nome="Rosangela Ferreira") -> dict:
    resp = http.post("/clientes", json={"nome": nome, "whatsapp_numero": numero}, headers=auth)
    assert resp.status_code == 201, resp.text
    return resp.json()


def _venda(http, auth, cliente_id, dias=-10, parcelas=1) -> dict:
    resp = http.post("/vendas", headers=auth, json={
        "cliente_id": cliente_id, "valor_total": 100, "num_parcelas": parcelas,
        "data_primeira_parcela": str(HOJE + timedelta(days=dias)),
    })
    assert resp.status_code == 201, resp.text
    return resp.json()


# ------------------------------------------------------------ cobrar agora
class TestCobrarAgoraConfereAntes:
    """O botão some da tela nestes casos, mas a API aceitava o pedido direto:
    o cliente recebia cobrança de parcela paga ou de venda cancelada."""

    def test_recusa_parcela_ja_paga(self, cliente_http, cabecalho_auth):
        venda = _venda(cliente_http, cabecalho_auth, _cliente(cliente_http, cabecalho_auth)["id"])
        parcela = venda["parcelas"][0]["id"]
        cliente_http.post(f"/parcelas/{parcela}/pagar", headers=cabecalho_auth)

        resp = cliente_http.post(f"/cobrancas/{parcela}/disparar", headers=cabecalho_auth)

        assert resp.status_code == 409
        assert "paga" in resp.json()["detail"]
        assert cliente_http.get("/cobrancas", headers=cabecalho_auth).json() == []

    def test_recusa_parcela_de_venda_cancelada(self, cliente_http, cabecalho_auth):
        venda = _venda(cliente_http, cabecalho_auth, _cliente(cliente_http, cabecalho_auth)["id"])
        cliente_http.post(f"/vendas/{venda['id']}/cancelar", headers=cabecalho_auth)

        resp = cliente_http.post(f"/cobrancas/{venda['parcelas'][0]['id']}/disparar", headers=cabecalho_auth)

        assert resp.status_code == 409
        assert "cancelada" in resp.json()["detail"]

    def test_parcela_em_aberto_continua_sendo_cobrada(self, cliente_http, cabecalho_auth):
        venda = _venda(cliente_http, cabecalho_auth, _cliente(cliente_http, cabecalho_auth)["id"])
        resp = cliente_http.post(f"/cobrancas/{venda['parcelas'][0]['id']}/disparar", headers=cabecalho_auth)
        assert resp.status_code == 200


def test_nao_da_baixa_em_parcela_de_venda_cancelada(cliente_http, cabecalho_auth):
    """Venda cancelada não deve mais nada. Dar baixa nela somava no recebido do mês."""
    venda = _venda(cliente_http, cabecalho_auth, _cliente(cliente_http, cabecalho_auth)["id"])
    cliente_http.post(f"/vendas/{venda['id']}/cancelar", headers=cabecalho_auth)

    resp = cliente_http.post(f"/parcelas/{venda['parcelas'][0]['id']}/pagar", headers=cabecalho_auth)

    assert resp.status_code == 409
    assert "cancelada" in resp.json()["detail"]


# ------------------------------------------------- WhatsApp fora do ar
class _WhatsAppQueFalha:
    def __init__(self, detalhe: str):
        self.detalhe = detalhe
        self.tentativas = 0

    def enviar_mensagem(self, numero, texto):
        self.tentativas += 1
        return ResultadoEnvio(sucesso=False, detalhe=self.detalhe)


class TestVarreduraComWhatsAppFora:
    @pytest.fixture()
    def tres_atrasadas(self, cliente_http, cabecalho_auth):
        for i in range(3):
            cliente = _cliente(cliente_http, cabecalho_auth, f"(47) 99999-000{i + 1}", f"Cliente {i}")
            _venda(cliente_http, cabecalho_auth, cliente["id"])

    def _servico(self, db, whatsapp):
        return CobrancaService(CobrancaLogRepository(db), CobrancaParcelaRepository(db),
                               TemplateRepository(db), whatsapp)

    def test_para_na_primeira_falha_de_conexao(self, db, vendedor, tres_atrasadas):
        """Cada tentativa com o WhatsApp desconectado espera 20 segundos. Insistir
        em todas as parcelas segurava o agendador, que é um só para todos."""
        fora = _WhatsAppQueFalha("Falha de conexão: timed out")
        self._servico(db, fora).varrer_e_cobrar(vendedor.id, 3, ignorar_horario=True)
        assert fora.tentativas == 1

    def test_numero_recusado_nao_segura_os_outros_clientes(self, db, vendedor, tres_atrasadas):
        """Erro de um número só (inexistente, por exemplo) não é WhatsApp fora do ar."""
        recusa = _WhatsAppQueFalha("HTTP 400: numero invalido")
        self._servico(db, recusa).varrer_e_cobrar(vendedor.id, 3, ignorar_horario=True)
        assert recusa.tentativas == 3


# ------------------------------------------------------------ clientes
class TestClienteRemovidoVolta:
    """Remover só desativa (o histórico fica). Mas o número continuava "ocupado":
    a vendedora tentava cadastrar de novo e ouvia "já existe", sem ver ninguém."""

    def test_cadastrar_de_novo_reativa_o_mesmo_cliente(self, cliente_http, cabecalho_auth):
        antigo = _cliente(cliente_http, cabecalho_auth)
        cliente_http.delete(f"/clientes/{antigo['id']}", headers=cabecalho_auth)

        resp = cliente_http.post("/clientes", headers=cabecalho_auth,
                                 json={"nome": "Rosangela F. Souza", "whatsapp_numero": "(47) 99999-0001"})

        assert resp.status_code == 201
        assert resp.json()["id"] == antigo["id"]
        assert resp.json()["nome"] == "Rosangela F. Souza"
        nomes = [c["nome"] for c in cliente_http.get("/clientes", headers=cabecalho_auth).json()]
        assert nomes == ["Rosangela F. Souza"]

    def test_cliente_ativo_com_o_mesmo_numero_continua_recusado(self, cliente_http, cabecalho_auth):
        _cliente(cliente_http, cabecalho_auth)
        resp = cliente_http.post("/clientes", headers=cabecalho_auth,
                                 json={"nome": "Outra Pessoa", "whatsapp_numero": "(47) 99999-0001"})
        assert resp.status_code == 409


def test_editar_com_nome_nulo_nao_derruba_a_api(cliente_http, cabecalho_auth):
    """`{"nome": null}` passava pela validação e estourava no banco (erro 500)."""
    cliente = _cliente(cliente_http, cabecalho_auth)
    resp = cliente_http.patch(f"/clientes/{cliente['id']}", headers=cabecalho_auth,
                              json={"nome": None, "endereco": "Rua das Flores, 10"})
    assert resp.status_code == 200
    assert resp.json()["nome"] == "Rosangela Ferreira"
    assert resp.json()["endereco"] == "Rua das Flores, 10"


# ------------------------------------------------------------ entrada
def test_login_volta_para_o_primeiro_endereco_do_site(cliente_http, monkeypatch):
    """FRONTEND_URL aceita vários endereços separados por vírgula (para o CORS).
    O retorno do login usava o texto inteiro, vírgula incluída, como endereço."""
    from app.core.config import settings
    from app.modules.auth import router as auth_router

    async def usuario_falso(code):
        return {"email": "nova@teste.local", "name": "Nova"}

    monkeypatch.setattr(settings, "FRONTEND_URL", "https://taemdia.app, https://www.taemdia.app")
    monkeypatch.setattr(auth_router, "trocar_codigo_por_usuario", usuario_falso)

    from urllib.parse import parse_qs, urlparse

    inicio = cliente_http.get("/auth/google/login", follow_redirects=False)
    state = parse_qs(urlparse(inicio.headers["location"]).query)["state"][0]
    resp = cliente_http.get(f"/auth/google/callback?code=abc&state={state}", follow_redirects=False)

    assert resp.status_code in (302, 307)
    assert resp.headers["location"].startswith("https://taemdia.app/auth/callback#token=")


# ------------------------------------------------------------ configurações
class TestConfiguracoes:
    def test_valor_nulo_em_campo_obrigatorio_nao_derruba_a_api(self, cliente_http, cabecalho_auth):
        resp = cliente_http.patch("/configuracoes", headers=cabecalho_auth, json={"resumo_ativo": None})
        assert resp.status_code == 200
        assert resp.json()["resumo_ativo"] is True

    def test_da_para_apagar_o_numero_do_resumo(self, cliente_http, cabecalho_auth):
        cliente_http.patch("/configuracoes", headers=cabecalho_auth, json={"whatsapp_resumo": "(47) 99999-0000"})
        resp = cliente_http.patch("/configuracoes", headers=cabecalho_auth, json={"whatsapp_resumo": None})
        assert resp.status_code == 200
        assert resp.json()["whatsapp_resumo"] is None
