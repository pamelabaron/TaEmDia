"""A API aplica as migrações antes de ligar, nos dois ambientes.

Em produção isso sempre foi assim. No desenvolvimento, não: a API ligava
direto, e quem clonava o projeto e rodava "docker compose up" ficava com o
banco sem tabelas. O COMO-RODAR.md também não falava do passo, e a API
respondia erro em toda tela, sem dizer o motivo.

Este teste lê os dois arquivos do compose e trava a ordem: primeiro o
"alembic upgrade head", depois o "uvicorn".
"""
import pytest
import yaml

from .caminhos import achar

ARQUIVOS = ["docker-compose.yml", "docker-compose.prod.yml"]


def _comando_da_api(nome: str) -> str:
    arquivo = achar(nome)
    if arquivo is None:
        pytest.skip(f"{nome} não encontrado")
    comando = yaml.safe_load(arquivo.read_text(encoding="utf-8"))["services"]["backend"]["command"]
    # O compose aceita o comando como texto ou como lista.
    return comando if isinstance(comando, str) else " ".join(comando)


@pytest.mark.parametrize("nome", ARQUIVOS)
def test_a_api_aplica_as_migracoes_antes_de_ligar(nome):
    comando = _comando_da_api(nome)
    assert "alembic upgrade head" in comando, f"{nome}: a API liga sem aplicar as migrações"
    assert comando.index("alembic upgrade head") < comando.index("uvicorn"), (
        f"{nome}: as migrações precisam vir antes de ligar a API"
    )


@pytest.mark.parametrize("nome", ARQUIVOS)
def test_a_api_so_liga_se_as_migracoes_deram_certo(nome):
    """Com "&&", migração que falha impede a API de subir com o banco pela metade."""
    comando = _comando_da_api(nome)
    assert "alembic upgrade head &&" in comando
