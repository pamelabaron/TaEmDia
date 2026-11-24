"""Monitoramento básico: alguém precisa ficar sabendo quando o site cai.

O critério 4 da avaliação do Demo Day pede "monitoramento básico". Até aqui o
projeto não tinha nenhum: se o sistema caísse de madrugada, a primeira pessoa
a saber seria a vendedora, de manhã, pelo cliente que não recebeu a cobrança.

O monitor fica na AWS (infra/monitor-aws.yaml) e consulta o /health a cada
minuto. Os testes do modelo e do vigia estão em test_monitor_aws.py.

Aqui fica a outra metade: **o /health tem que dizer a verdade.** Antes ele
respondia "ok" sem olhar o banco: com o PostgreSQL fora do ar, a API continuava
jurando que estava tudo bem, e o monitor ficaria tranquilo com o sistema
quebrado. Agora ele pergunta ao banco e responde 503 quando não há resposta.
"""
from sqlalchemy.exc import OperationalError

from app.db.session import get_db
from app.main import app


class TestHealthDizAVerdade:
    def test_com_o_banco_no_ar_responde_ok(self, cliente_http):
        resposta = cliente_http.get("/health")
        assert resposta.status_code == 200
        assert resposta.json()["status"] == "ok"
        assert resposta.json()["banco"] == "ok"

    def test_com_o_banco_fora_responde_503(self, cliente_http):
        """O caso que importa: o processo da API está vivo, o banco não."""

        class BancoFora:
            def execute(self, *_args, **_kwargs):
                raise OperationalError("SELECT 1", {}, Exception("conexão recusada"))

        app.dependency_overrides[get_db] = lambda: BancoFora()
        try:
            resposta = cliente_http.get("/health")
        finally:
            app.dependency_overrides.pop(get_db, None)

        assert resposta.status_code == 503, (
            "Com o banco fora do ar o /health respondeu sucesso, e o monitor "
            "não avisaria nada com o sistema parado."
        )
        assert resposta.json()["banco"] != "ok"

    def test_nao_exige_login(self, cliente_http):
        """Quem consulta é o vigia do monitor, que não tem conta."""
        assert cliente_http.get("/health").status_code != 401

    def test_o_corpo_traz_o_que_o_vigia_procura(self, cliente_http):
        """O vigia procura o texto "banco":"ok" no corpo, sem espaços.

        Se a API um dia passar a responder com espaço depois dos dois-pontos,
        o vigia remove os espaços antes de procurar. Este teste prende o
        formato do lado da API.
        """
        assert '"banco":"ok"' in cliente_http.get("/health").text.replace(" ", "")
