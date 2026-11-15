"""O serviço do WhatsApp (Evolution API) precisa subir de verdade.

Em 2026-11-11, ao ligar o WhatsApp real, descobrimos três coisas que nenhum
teste via, porque o serviço nunca tinha rodado:

1. a imagem "atendai/evolution-api" saiu do Docker Hub: o download falhava;
2. a versão 2 exige banco de dados ("Database provider invalid" ao subir);
3. sem ligar o evento de mensagem recebida, a Evolution não avisa o sistema
   quando o devedor responde, e as respostas somem sem erro nenhum.

Este teste lê os dois arquivos do compose e trava as três decisões.
"""
import pytest
import yaml

from .caminhos import achar

ARQUIVOS = ["docker-compose.yml", "docker-compose.prod.yml"]


def _evolution(nome: str) -> dict:
    arquivo = achar(nome)
    if arquivo is None:
        pytest.skip(f"{nome} não encontrado")
    return yaml.safe_load(arquivo.read_text(encoding="utf-8"))["services"]["evolution"]


def _ambiente(servico: dict) -> dict:
    return {str(c): str(v) for c, v in (servico.get("environment") or {}).items()}


@pytest.mark.parametrize("nome", ARQUIVOS)
def test_usa_a_imagem_que_existe(nome):
    assert _evolution(nome)["image"].startswith("evoapicloud/evolution-api:v2.")


@pytest.mark.parametrize("nome", ARQUIVOS)
def test_tem_banco_de_dados(nome):
    ambiente = _ambiente(_evolution(nome))
    assert ambiente.get("DATABASE_PROVIDER") == "postgresql"
    assert "@db:5432/evolution" in ambiente.get("DATABASE_CONNECTION_URI", "")


@pytest.mark.parametrize("nome", ARQUIVOS)
def test_avisa_quando_chega_mensagem(nome):
    ambiente = _ambiente(_evolution(nome))
    assert ambiente.get("WEBHOOK_GLOBAL_ENABLED") == "true"
    assert ambiente.get("WEBHOOK_EVENTS_MESSAGES_UPSERT") == "true"
    assert "/whatsapp/webhook?token=" in ambiente.get("WEBHOOK_GLOBAL_URL", "")


def test_em_producao_tem_teto_de_memoria():
    """O servidor tem 909 MB. Sem teto, o WhatsApp pode tomar a memória da API."""
    assert _evolution("docker-compose.prod.yml").get("mem_limit")
