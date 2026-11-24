"""Monitor do site pela AWS (monitoramento básico do RFC, critério 4 do Demo Day).

O monitor rodava no GitHub a cada 30 minutos: uma queda logo depois de uma
consulta levava meia hora para ser notada. A pedido do orientador, ele foi
para a AWS, onde o sistema já está. Ver docs/especificacoes/monitor-aws.md.

Tudo nasce de um modelo do CloudFormation, infra/monitor-aws.yaml. O código do
vigia mora dentro do próprio modelo (o campo ZipFile), para a autora criar
tudo enviando um arquivo só. Por isso os testes tiram o código de lá e o
executam aqui, com um site de mentira: o que é testado é exatamente o que vai
rodar na AWS.

Duas coisas protegidas:

1. **O modelo** cria o que a especificação promete: a agenda de 1 minuto, os
   três alarmes avisando o e-mail (inclusive na volta ao normal), a permissão
   mínima e os registros que expiram.
2. **O vigia** acusa cada jeito de o site estar fora do ar, inclusive a API viva
   com o banco parado, e não acusa uma oscilação que se resolve sozinha.
"""
import types
import urllib.error

import pytest
import yaml

from .caminhos import achar

MODELO = achar("infra", "monitor-aws.yaml")


@pytest.fixture(scope="module")
def modelo() -> dict:
    """O modelo lido como YAML comum.

    Funciona porque as funções do CloudFormation estão na forma longa
    ("Ref:", "Fn::GetAtt:"). As abreviações com "!" exigiriam um leitor
    especial e o yaml.safe_load recusaria o arquivo.
    """
    if MODELO is None:
        pytest.skip("infra/monitor-aws.yaml não encontrado")
    return yaml.safe_load(MODELO.read_text(encoding="utf-8"))


def _recurso(modelo: dict, nome: str) -> dict:
    recursos = modelo["Resources"]
    assert nome in recursos, f"O modelo não cria o recurso {nome}."
    return recursos[nome]


def _codigo(modelo: dict) -> str:
    return _recurso(modelo, "Vigia")["Properties"]["Code"]["ZipFile"]


@pytest.fixture
def vigia(modelo):
    """O código do vigia executado como um módulo, sem espera entre tentativas."""
    modulo = types.ModuleType("vigia")
    exec(compile(_codigo(modelo), "vigia", "exec"), modulo.__dict__)
    modulo.ESPERA_ENTRE_TENTATIVAS = 0
    return modulo


# --------------------------------------------------------------------- modelo


class TestAgenda:
    def test_roda_a_cada_minuto(self, modelo):
        agenda = _recurso(modelo, "AgendaDoVigia")["Properties"]
        assert agenda["ScheduleExpression"] == "rate(1 minute)", (
            "O motivo da troca foi o tempo até o aviso. Agenda mais espaçada "
            "volta ao problema do monitor do GitHub."
        )
        assert agenda.get("State", "ENABLED") == "ENABLED"

    def test_a_agenda_chama_o_vigia(self, modelo):
        alvos = _recurso(modelo, "AgendaDoVigia")["Properties"]["Targets"]
        assert {"Fn::GetAtt": ["Vigia", "Arn"]} in [alvo["Arn"] for alvo in alvos]

    def test_o_eventbridge_tem_permissao_de_chamar(self, modelo):
        """Sem esta permissão a agenda dispara e a Lambda recusa, calada."""
        permissao = _recurso(modelo, "PermissaoDaAgenda")["Properties"]
        assert permissao["Action"] == "lambda:InvokeFunction"
        assert permissao["Principal"] == "events.amazonaws.com"
        assert permissao["FunctionName"] == {"Ref": "Vigia"}


class TestAlarmes:
    def test_site_fora_do_ar_espera_dois_minutos(self, modelo):
        """Uma oscilação de rede de um minuto não vira e-mail."""
        alarme = _recurso(modelo, "AlarmeSiteForaDoAr")["Properties"]
        assert alarme["Namespace"] == "AWS/Lambda"
        assert alarme["MetricName"] == "Errors"
        assert alarme["Dimensions"] == [{"Name": "FunctionName", "Value": {"Ref": "Vigia"}}]
        assert alarme["Period"] == 60
        assert alarme["EvaluationPeriods"] == 2
        assert alarme["DatapointsToAlarm"] == 2
        assert alarme["Threshold"] == 1
        assert alarme["ComparisonOperator"] == "GreaterThanOrEqualToThreshold"

    def test_monitor_parado_tambem_avisa(self, modelo):
        """O monitor do GitHub parava calado depois de 60 dias sem atividade.

        Sem execução não há dado, e aqui a falta de dado conta como alarme.
        """
        alarme = _recurso(modelo, "AlarmeMonitorParado")["Properties"]
        assert alarme["MetricName"] == "Invocations"
        assert alarme["Dimensions"] == [{"Name": "FunctionName", "Value": {"Ref": "Vigia"}}]
        assert alarme["Period"] == 600
        assert alarme["Threshold"] == 1
        assert alarme["ComparisonOperator"] == "LessThanThreshold"
        assert alarme["TreatMissingData"] == "breaching"

    def test_servidor_travado_olha_a_maquina_informada(self, modelo):
        alarme = _recurso(modelo, "AlarmeServidorTravado")["Properties"]
        assert alarme["Namespace"] == "AWS/EC2"
        assert alarme["MetricName"] == "StatusCheckFailed"
        assert alarme["Dimensions"] == [{"Name": "InstanceId", "Value": {"Ref": "InstanciaDoServidor"}}]
        assert alarme["EvaluationPeriods"] == 2
        assert modelo["Parameters"]["InstanciaDoServidor"]["Type"] == "AWS::EC2::Instance::Id"

    @pytest.mark.parametrize(
        "nome", ["AlarmeSiteForaDoAr", "AlarmeMonitorParado", "AlarmeServidorTravado"]
    )
    def test_avisa_quando_dispara_e_quando_volta(self, modelo, nome):
        alarme = _recurso(modelo, nome)["Properties"]
        assert {"Ref": "Aviso"} in alarme.get("AlarmActions", []), f"{nome} não avisa ninguém."
        assert {"Ref": "Aviso"} in alarme.get("OKActions", []), (
            f"{nome} não avisa quando volta ao normal."
        )

    def test_o_aviso_vai_para_o_email_informado(self, modelo):
        assinaturas = _recurso(modelo, "Aviso")["Properties"]["Subscription"]
        assert {"Protocol": "email", "Endpoint": {"Ref": "EmailDoAviso"}} in assinaturas


class TestVigiaNoModelo:
    def test_confere_o_endereco_do_site(self, modelo):
        variaveis = _recurso(modelo, "Vigia")["Properties"]["Environment"]["Variables"]
        assert variaveis["ENDERECO"] == {"Ref": "Endereco"}
        assert modelo["Parameters"]["Endereco"]["Default"] == "https://taemdia.duckdns.org"

    def test_so_tem_a_permissao_basica(self, modelo):
        """O vigia escreve o próprio registro e mais nada: não lê banco, não
        mexe no servidor, não cria recurso."""
        papel = _recurso(modelo, "PapelDoVigia")["Properties"]
        assert papel["ManagedPolicyArns"] == [
            "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
        ]
        assert "Policies" not in papel

    def test_os_registros_expiram_em_14_dias(self, modelo):
        registros = _recurso(modelo, "RegistrosDoVigia")["Properties"]
        assert registros["RetentionInDays"] == 14
        assert registros["LogGroupName"] == "/aws/lambda/taemdia-vigia"
        assert _recurso(modelo, "Vigia")["Properties"]["FunctionName"] == "taemdia-vigia"

    def test_o_codigo_cabe_no_limite_do_cloudformation(self, modelo):
        assert len(_codigo(modelo)) < 4096, (
            "Código embutido (ZipFile) acima de 4096 caracteres: a AWS recusa o modelo."
        )

    def test_tempo_limite_cobre_as_duas_tentativas(self, modelo):
        """Duas rodadas de duas consultas de até 10 s, mais a espera entre elas."""
        assert _recurso(modelo, "Vigia")["Properties"]["Timeout"] >= 50


# ---------------------------------------------------------------------- vigia

NO_AR = (200, '{"status":"ok","banco":"ok"}')
PAGINA_OK = (200, "<html></html>")


def _site(vigia, respostas_por_rodada):
    """Troca a consulta de verdade por respostas prontas, rodada a rodada."""
    rodadas = iter(respostas_por_rodada)
    atual = {}

    def consultar(url):
        if url.endswith("/api/health"):
            atual.update(next(rodadas))
            return atual["api"]
        return atual["pagina"]

    vigia.consultar = consultar


class TestVigia:
    def test_tudo_no_ar_nao_acusa(self, vigia):
        _site(vigia, [{"api": NO_AR, "pagina": PAGINA_OK}])
        vigia.handler({}, None)

    def test_api_fora_do_ar_acusa(self, vigia):
        fora = {"api": (502, ""), "pagina": PAGINA_OK}
        _site(vigia, [fora, fora])
        with pytest.raises(RuntimeError, match="API respondeu 502"):
            vigia.handler({}, None)

    def test_api_viva_com_o_banco_parado_acusa(self, vigia):
        """O caso traiçoeiro: só o código 200 deixaria passar."""
        sem_banco = {"api": (200, '{"status":"ok","banco":"fora"}'), "pagina": PAGINA_OK}
        _site(vigia, [sem_banco, sem_banco])
        with pytest.raises(RuntimeError, match="banco"):
            vigia.handler({}, None)

    def test_pagina_fora_do_ar_acusa(self, vigia):
        fora = {"api": NO_AR, "pagina": (0, "")}
        _site(vigia, [fora, fora])
        with pytest.raises(RuntimeError, match="página"):
            vigia.handler({}, None)

    def test_falha_que_se_resolve_na_segunda_tentativa_nao_acusa(self, vigia):
        _site(vigia, [{"api": (0, ""), "pagina": PAGINA_OK}, {"api": NO_AR, "pagina": PAGINA_OK}])
        vigia.handler({}, None)


class TestConsulta:
    def test_erro_do_servidor_vira_o_codigo(self, vigia, monkeypatch):
        def responde_503(*_args, **_kwargs):
            raise urllib.error.HTTPError("https://x", 503, "Service Unavailable", {}, None)

        monkeypatch.setattr(vigia.urllib.request, "urlopen", responde_503)
        assert vigia.consultar("https://x/api/health") == (503, "")

    def test_sem_resposta_vira_zero(self, vigia, monkeypatch):
        def sem_rede(*_args, **_kwargs):
            raise urllib.error.URLError("conexão recusada")

        monkeypatch.setattr(vigia.urllib.request, "urlopen", sem_rede)
        assert vigia.consultar("https://x/") == (0, "")
