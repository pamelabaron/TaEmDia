"""Regras do resumo do dia (RN-R01 e RN-R02).

O resumo já existia, mas só como texto pronto para o WhatsApp. Para aparecer na
tela e virar PDF, o cálculo foi separado da formatação: aqui ficam os números,
como função pura, e cada saída (WhatsApp, tela, PDF) escreve do seu jeito.
"""
from collections import namedtuple
from datetime import date, timedelta

import pytest

from app.modules.relatorios.resumo import (
    DIAS_DA_JANELA,
    consolidar,
    dentro_da_janela,
)

HOJE = date(2026, 9, 24)

Log = namedtuple("Log", "status cliente_id tipo")
Resposta = namedtuple("Resposta", "opcao cliente_id")
Parcela = namedtuple("Parcela", "valor")


class TestJanelaDeSeteDias:
    """RN-R01: só os últimos 7 dias podem ser consultados."""

    def test_hoje_vale(self):
        assert dentro_da_janela(HOJE, HOJE)

    def test_seis_dias_atras_vale(self):
        assert dentro_da_janela(HOJE - timedelta(days=6), HOJE)

    def test_sete_dias_atras_ja_saiu(self):
        """Sete dias contando hoje significa hoje e mais seis para trás."""
        assert not dentro_da_janela(HOJE - timedelta(days=7), HOJE)

    def test_amanha_nao_vale(self):
        assert not dentro_da_janela(HOJE + timedelta(days=1), HOJE)

    def test_a_janela_sao_sete_dias(self):
        assert DIAS_DA_JANELA == 7


class TestConsolidacao:
    def test_dia_sem_nada_nao_teve_atividade(self):
        r = consolidar(HOJE, [], [], [])
        assert r.houve_atividade is False
        assert r.cobrancas_enviadas == 0
        assert r.valor_recebido == 0

    def test_conta_enviadas_e_falhas_separadamente(self):
        logs = [
            Log("enviado", "c1", "atraso"),
            Log("enviado", "c2", "lembrete"),
            Log("pendente", "c3", "atraso"),
        ]
        r = consolidar(HOJE, logs, [], [])
        assert r.cobrancas_enviadas == 2
        assert r.cobrancas_falharam == 1
        assert r.houve_atividade is True

    def test_soma_o_valor_recebido(self):
        r = consolidar(HOJE, [], [], [Parcela(100.50), Parcela(49.50)])
        assert r.pagamentos == 2
        assert r.valor_recebido == 150.0

    def test_agrupa_as_respostas_por_opcao(self):
        respostas = [
            Resposta("1_ja_paguei", "c1"),
            Resposta("1_ja_paguei", "c2"),
            Resposta("3_nao_consigo", "c3"),
        ]
        r = consolidar(HOJE, [], respostas, [])
        assert r.respostas["1_ja_paguei"] == 2
        assert r.respostas["3_nao_consigo"] == 1
        assert r.respostas["2_pago_hoje"] == 0

    def test_sem_resposta_conta_clientes_que_receberam_e_nao_responderam(self):
        logs = [Log("enviado", "c1", "atraso"), Log("enviado", "c2", "atraso")]
        respostas = [Resposta("1_ja_paguei", "c1")]
        r = consolidar(HOJE, logs, respostas, [])
        assert r.sem_resposta == 1

    def test_o_mesmo_cliente_cobrado_duas_vezes_conta_uma_no_sem_resposta(self):
        """Duas mensagens para a mesma pessoa não são duas pessoas caladas."""
        logs = [Log("enviado", "c1", "lembrete"), Log("enviado", "c1", "atraso")]
        r = consolidar(HOJE, logs, [], [])
        assert r.cobrancas_enviadas == 2
        assert r.sem_resposta == 1

    def test_falha_de_envio_nao_entra_no_sem_resposta(self):
        """Quem nunca recebeu a mensagem não está deixando de responder."""
        logs = [Log("pendente", "c9", "atraso")]
        r = consolidar(HOJE, logs, [], [])
        assert r.sem_resposta == 0


class TestNumeroQueRecebeOResumo:
    """RN-R03: o resumo pode ir para um número diferente do que cobra.

    Quem cobra é o número do agente. Quem acompanha o negócio pode ser outra
    pessoa, ou a mesma pessoa em outro aparelho.
    """

    def test_usa_o_numero_configurado_quando_existe(self):
        from app.modules.relatorios.resumo import numero_do_resumo
        assert numero_do_resumo("5547999990000", "5547911110000") == "5547999990000"

    def test_cai_no_numero_do_agente_quando_nao_configurado(self):
        from app.modules.relatorios.resumo import numero_do_resumo
        assert numero_do_resumo(None, "5547911110000") == "5547911110000"

    def test_campo_em_branco_conta_como_nao_configurado(self):
        """Campo apagado na tela chega como texto vazio, não como nulo."""
        from app.modules.relatorios.resumo import numero_do_resumo
        assert numero_do_resumo("   ", "5547911110000") == "5547911110000"

    def test_sem_nenhum_dos_dois_nao_ha_para_onde_enviar(self):
        from app.modules.relatorios.resumo import numero_do_resumo
        assert numero_do_resumo(None, None) is None
        assert numero_do_resumo("", "") is None


class TestRespostasDetalhadas:
    """O PDF do resumo lista cada resposta: quem, de qual número, a que horas e o quê."""

    def test_cada_resposta_vira_uma_linha_completa(self):
        from datetime import datetime
        from app.modules.relatorios.resumo import RespostaDoDia, respostas_detalhadas

        # 17:32 em UTC são 14:32 em Brasília.
        registros = [("Ana Souza", "5547999990001", datetime(2026, 9, 24, 17, 32), "1_ja_paguei")]
        assert respostas_detalhadas(registros) == [
            RespostaDoDia("Ana Souza", "(47) 99999-0001", "14:32", "Já paguei"),
        ]

    def test_resposta_da_noite_sai_no_horario_de_brasilia(self):
        """Gravada à 1h10 UTC do dia seguinte, aconteceu às 22h10 em Brasília."""
        from datetime import datetime
        from app.modules.relatorios.resumo import respostas_detalhadas

        registros = [("Carlos", "5547999990002", datetime(2026, 9, 25, 1, 10), "3_nao_consigo")]
        assert respostas_detalhadas(registros)[0].horario == "22:10"

    def test_em_ordem_de_horario(self):
        from datetime import datetime
        from app.modules.relatorios.resumo import respostas_detalhadas

        registros = [
            ("Tarde", "5547999990001", datetime(2026, 9, 24, 19, 0), "2_pago_hoje"),
            ("Manhã", "5547999990002", datetime(2026, 9, 24, 12, 0), "1_ja_paguei"),
        ]
        assert [r.cliente for r in respostas_detalhadas(registros)] == ["Manhã", "Tarde"]


class TestPdfDoResumo:
    def _resumo(self, detalhes):
        from dataclasses import replace
        r = consolidar(HOJE, [], [Resposta("1_ja_paguei", 1)], [])
        return replace(r, detalhes=detalhes)

    def test_pdf_lista_cliente_numero_horario_e_resposta(self):
        from app.modules.relatorios.pdf import montar_html_resumo
        from app.modules.relatorios.resumo import ROTULO_OPCAO, RespostaDoDia

        html = montar_html_resumo(
            self._resumo([RespostaDoDia("Ana Souza", "(47) 99999-0001", "14:32", "Já paguei")]),
            ROTULO_OPCAO, "Vendedora",
        )
        assert "Respostas do dia" in html
        for celula in ("Ana Souza", "(47) 99999-0001", "14:32", "Já paguei"):
            assert f"<td>{celula}</td>" in html

    def test_nome_do_cliente_nao_vira_html(self):
        from app.modules.relatorios.pdf import montar_html_resumo
        from app.modules.relatorios.resumo import ROTULO_OPCAO, RespostaDoDia

        html = montar_html_resumo(
            self._resumo([RespostaDoDia("<b>Ana</b>", "(47) 99999-0001", "14:32", "Já paguei")]),
            ROTULO_OPCAO, "Vendedora",
        )
        assert "<b>Ana</b>" not in html
        assert "&lt;b&gt;Ana&lt;/b&gt;" in html

    def test_dia_sem_resposta_avisa_em_vez_de_sumir_com_a_lista(self):
        """Sem o aviso, quem abre o PDF acha que a lista não existe."""
        from app.modules.relatorios.pdf import montar_html_resumo
        from app.modules.relatorios.resumo import ROTULO_OPCAO

        r = consolidar(HOJE, [Log("enviado", 1, "atraso")], [], [])
        html = montar_html_resumo(r, ROTULO_OPCAO, "Vendedora")
        assert "Respostas do dia" in html
        assert "Nenhuma resposta neste dia." in html


class TestCoresDosPdfs:
    """Os PDFs seguem o roxo do sistema, não o verde nem o azul antigos."""

    ANTIGAS = ("#1f824d", "#29945b", "#1565c0", "#1c2b23", "#e3ebe6", "#5f7369", "#f0f4f8")

    def test_resumo_em_roxo(self):
        from app.modules.relatorios.pdf import ROXO, montar_html_resumo
        from app.modules.relatorios.resumo import ROTULO_OPCAO

        html = montar_html_resumo(consolidar(HOJE, [Log("enviado", 1, "atraso")], [], []),
                                  ROTULO_OPCAO, "Vendedora").lower()
        assert ROXO in html
        for cor in self.ANTIGAS:
            assert cor not in html

    def test_relatorio_financeiro_em_roxo(self):
        from app.modules.relatorios.pdf import ROXO, montar_html

        html = montar_html("Vendedora", HOJE, HOJE, {}, [], hoje=HOJE).lower()
        assert ROXO in html
        for cor in self.ANTIGAS:
            assert cor not in html

    def test_valor_em_aberto_alinhado_com_os_valores(self):
        """O título da coluna fica à direita, em cima dos números.

        A classe "num" já estava no título, mas a regra "table.dados th" (mais
        específica) alinhava todo título à esquerda e ganhava dela.
        """
        import re
        from app.modules.relatorios.pdf import ESTILO, montar_html

        kpis = {"clientes_em_atraso": [{"nome": "Pamela", "valor_atrasado": 111.11}]}
        html = montar_html("Vendedora", HOJE, HOJE, kpis, [], hoje=HOJE)
        assert "<th class='num'>Valor em aberto</th>" in html
        assert re.search(r"table\.dados th\.num\s*\{[^}]*text-align:\s*right", ESTILO)
