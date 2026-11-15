"""Segunda leva de erros encontrados na leitura completa do código (2026-11-15).

Cada teste descreve o que acontecia antes da correção.
"""
import re
from datetime import timedelta

import pytest

from app.modules.cobrancas.regras import agora_brasilia
from app.modules.cobrancas.repository import CobrancaLogRepository, CobrancaParcelaRepository
from app.modules.cobrancas.service import CobrancaService
from app.modules.templates.repository import TemplateRepository
from app.modules.templates.service import renderizar
from app.modules.whatsapp.client import SimuladorWhatsAppClient

from .test_rotas_no_nginx import CONF

HOJE = agora_brasilia().date()


def _cliente_com_parcela(http, auth, dias: int) -> None:
    cliente = http.post("/clientes", headers=auth,
                        json={"nome": "Rosangela Ferreira", "whatsapp_numero": "(47) 99999-0001"}).json()
    resp = http.post("/vendas", headers=auth, json={
        "cliente_id": cliente["id"], "valor_total": 100, "num_parcelas": 1,
        "data_primeira_parcela": str(HOJE + timedelta(days=dias)),
    })
    assert resp.status_code == 201, resp.text


def _modelo(http, auth, tipo: str) -> dict:
    return next(t for t in http.get("/templates", headers=auth).json() if t["tipo"] == tipo)


# ------------------------------------------------- a chave "Ativo" da mensagem
class TestMensagemDesligadaNaoSai:
    """Cada mensagem tem uma chave "Ativo" na tela. Ela era gravada e ninguém
    lia: a vendedora desligava o lembrete e os lembretes continuavam saindo."""

    def _varrer(self, db, vendedor):
        whatsapp = SimuladorWhatsAppClient()
        servico = CobrancaService(CobrancaLogRepository(db), CobrancaParcelaRepository(db),
                                  TemplateRepository(db), whatsapp)
        servico.varrer_e_cobrar(vendedor.id, dias_antecedencia=3, ignorar_horario=True)
        return whatsapp.enviadas

    def test_lembrete_desligado_nao_e_enviado(self, cliente_http, cabecalho_auth, db, vendedor):
        _cliente_com_parcela(cliente_http, cabecalho_auth, dias=2)
        lembrete = _modelo(cliente_http, cabecalho_auth, "lembrete")
        cliente_http.patch(f"/templates/{lembrete['id']}", headers=cabecalho_auth, json={"ativo": False})

        assert self._varrer(db, vendedor) == []

    def test_lembrete_ligado_continua_saindo(self, cliente_http, cabecalho_auth, db, vendedor):
        _cliente_com_parcela(cliente_http, cabecalho_auth, dias=2)
        assert len(self._varrer(db, vendedor)) == 1

    def test_desligar_o_lembrete_nao_cala_a_cobranca_de_atraso(self, cliente_http, cabecalho_auth, db, vendedor):
        _cliente_com_parcela(cliente_http, cabecalho_auth, dias=-5)
        lembrete = _modelo(cliente_http, cabecalho_auth, "lembrete")
        cliente_http.patch(f"/templates/{lembrete['id']}", headers=cabecalho_auth, json={"ativo": False})

        assert len(self._varrer(db, vendedor)) == 1


def test_editar_mensagem_com_texto_nulo_nao_derruba_a_api(cliente_http, cabecalho_auth):
    """`{"corpo": null}` passava pela validação e estourava no banco (erro 500)."""
    atraso = _modelo(cliente_http, cabecalho_auth, "atraso")
    resp = cliente_http.patch(f"/templates/{atraso['id']}", headers=cabecalho_auth,
                              json={"corpo": None, "titulo": "Em atraso"})
    assert resp.status_code == 200
    assert resp.json()["corpo"] == atraso["corpo"]
    assert resp.json()["titulo"] == "Em atraso"


# ------------------------------------------------------ troca das variáveis
class TestVariaveisDaMensagem:
    def test_nome_do_cliente_nao_e_lido_como_variavel(self):
        """A troca era feita uma variável por vez: um cliente cadastrado como
        "{valor_parcela}" tinha o próprio nome trocado pelo valor."""
        texto = renderizar("Oi, {nome_cliente}! Deve {valor_parcela}.",
                           {"nome_cliente": "{valor_parcela}", "valor_parcela": "R$ 10,00"})
        assert texto == "Oi, {valor_parcela}! Deve R$ 10,00."

    def test_variavel_desconhecida_fica_como_esta(self):
        assert renderizar("Oi {apelido}", {"nome_cliente": "Rosa"}) == "Oi {apelido}"


# ----------------------------------------------------------------- relatórios
class TestLimitesDosRelatorios:
    @pytest.mark.parametrize("meses", [0, -3, 100000])
    def test_ranking_recusa_periodo_absurdo(self, cliente_http, cabecalho_auth, meses):
        """Zero ou um número gigante de meses derrubava a API na conta das datas."""
        resp = cliente_http.get(f"/relatorios/ranking?meses={meses}", headers=cabecalho_auth)
        assert resp.status_code == 422

    def test_ranking_aceita_os_periodos_da_tela(self, cliente_http, cabecalho_auth):
        for meses in (1, 3, 6, 12):
            assert cliente_http.get(f"/relatorios/ranking?meses={meses}",
                                    headers=cabecalho_auth).status_code == 200

    def test_pdf_recusa_periodo_de_tras_para_frente(self, cliente_http, cabecalho_auth):
        resp = cliente_http.get("/relatorios/pdf?desde=2026-11-10&ate=2026-11-01", headers=cabecalho_auth)
        assert resp.status_code == 422


# ---------------------------------------------------------------- comprovante
def test_nginx_deixa_passar_um_comprovante_de_5_mb():
    """A tela promete "até 5 MB". O envio leva também o valor e as bordas do
    formulário, então o limite do Nginx precisa de folga: com 5m exatos, um
    arquivo de 4,99 MB era recusado antes de chegar ao sistema."""
    if CONF is None:
        pytest.skip("configuração do Nginx não encontrada")
    achado = re.search(r"client_max_body_size\s+(\d+)m;", CONF.read_text(encoding="utf-8"))
    assert achado, "client_max_body_size não está definido"
    assert int(achado.group(1)) >= 6
