"""A análise estática precisa estar ligada de verdade, não só configurada.

Este arquivo nasceu de um defeito que passou despercebido por semanas: o passo
do SonarQube existia no CI, o arquivo de configuração existia na raiz, e mesmo
assim a análise **nunca rodou**. Em toda execução ela aparecia como `skipped`,
que é verde na tela e não chama atenção de ninguém.

A causa é uma regra do GitHub Actions que não está escrita em lugar óbvio: a
condição `if` de um passo **não enxerga o `env` declarado nesse mesmo passo**.
Ela lê o `env` do job. Com `SONAR_TOKEN` declarado só dentro do passo, a
condição comparava contra vazio e pulava, e continuaria pulando mesmo depois de
alguém configurar o segredo.

Três coisas são protegidas aqui:

1. **O token no lugar certo.** No `env` do job, senão a condição não o vê.
2. **A configuração existir e apontar para o projeto certo.** Chave errada
   manda a análise para o projeto de outra pessoa, ou para lugar nenhum.
3. **A cobertura chegar junto.** Análise sem o relatório de cobertura mostra
   0% e faz parecer que o projeto não tem teste, o que seria o oposto da
   verdade: são 492 no backend.
"""
import re

import pytest

from .caminhos import achar, achar_pasta

CI = achar(".github", "workflows", "ci.yml")
PROPRIEDADES = achar("sonar-project.properties")

#: Nome do job que roda a análise. O passo do Sonar vive dentro dele.
JOB = "analise:"


@pytest.fixture(scope="module")
def ci() -> str:
    if CI is None:
        pytest.skip("ci.yml não encontrado")
    return CI.read_text(encoding="utf-8")


@pytest.fixture(scope="module")
def propriedades() -> dict[str, str]:
    if PROPRIEDADES is None:
        pytest.skip("sonar-project.properties não encontrado")
    valores = {}
    for linha in PROPRIEDADES.read_text(encoding="utf-8").splitlines():
        limpa = linha.strip()
        if not limpa or limpa.startswith("#") or "=" not in limpa:
            continue
        chave, valor = limpa.split("=", 1)
        valores[chave.strip()] = valor.strip()
    return valores


def _bloco_do_job(texto: str, nome: str) -> str:
    """O trecho do job, do nome dele até o começo do próximo job.

    Os jobs ficam recuados com dois espaços; o seguinte começa na mesma coluna.
    """
    inicio = texto.index(f"  {nome}")
    resto = texto[inicio + 1:]
    achado = re.search(r"\n  \w[\w-]*:\n", resto)
    return resto[: achado.start()] if achado else resto


def _env_do_job(bloco: str) -> str:
    """O bloco `env:` do job, que é o único que a condição `if` enxerga.

    Para distinguir do `env:` de um passo, exige o recuado de job (4 espaços).
    """
    achado = re.search(r"\n    env:\n((?:      .*\n|\n)+)", bloco)
    return achado.group(1) if achado else ""


def test_o_passo_da_analise_existe(ci):
    assert "sonarqube-scan-action" in ci, (
        "Não há passo de análise estática no CI. O playbook do portfólio "
        "pede ferramenta de análise de código."
    )


def test_o_token_esta_no_env_do_job_e_nao_so_no_passo(ci):
    """O defeito que originou este arquivo.

    Declarado só no passo, o token existe para o comando mas **não** para a
    condição que decide se o passo roda. A análise pula em silêncio para
    sempre, e `skipped` não falha o CI nem acende nada.
    """
    bloco = _bloco_do_job(ci, JOB)
    if "sonarqube-scan-action" not in bloco:
        pytest.skip("o passo do Sonar não está neste job")

    assert "SONAR_TOKEN" in _env_do_job(bloco), (
        "SONAR_TOKEN não está no `env` do job. A condição `if` de um passo não "
        "enxerga o `env` declarado no próprio passo: ela lê o do job. Do jeito "
        "que está, a análise aparece como `skipped` em toda execução, mesmo "
        "com o segredo configurado no repositório."
    )


def test_a_condicao_so_depende_de_coisa_que_ela_enxerga(ci):
    """Se a condição citar algo fora do `env` do job, ela é sempre falsa."""
    bloco = _bloco_do_job(ci, JOB)
    if "sonarqube-scan-action" not in bloco:
        pytest.skip("o passo do Sonar não está neste job")

    # A condição do passo do Sonar, se houver.
    trecho = bloco[: bloco.index("sonarqube-scan-action")]
    condicao = re.findall(r"if:\s*(.+)", trecho)
    if not condicao:
        return  # sem condição, o passo sempre roda, e está tudo bem

    usadas = set(re.findall(r"\bsecrets\.(\w+)", condicao[-1]))
    assert not usadas, (
        f"A condição usa secrets.{', secrets.'.join(sorted(usadas))}, e o "
        "contexto `secrets` não está disponível no `if` de um passo. Promova "
        "o segredo a uma variável no `env` do job e compare com ela."
    )


#: Versões da action que a própria Sonar declara sem suporte e com falha de
#: segurança. A mensagem aparece como aviso no log, que ninguém lê, e o passo
#: continua verde: por isso a conferência é aqui.
VERSOES_VULNERAVEIS = ("@v1", "@v2", "@v3", "@v4", "@v5")


def test_a_action_do_sonar_nao_esta_numa_versao_vulneravel(ci):
    achado = re.search(r"sonarqube-scan-action(@[\w.]+)", ci)
    assert achado, "Não achei a versão da action do Sonar."

    versao = achado.group(1)
    vulneravel = [v for v in VERSOES_VULNERAVEIS if versao == v or versao.startswith(v + ".")]
    assert not vulneravel, (
        f"A action do Sonar está em {versao}. A própria Sonar avisa no log que "
        "esta versão não tem mais suporte e contém falha de segurança. O aviso "
        "não reprova o passo, então ele passa despercebido."
    )


def test_a_configuracao_aponta_para_este_projeto(propriedades):
    assert propriedades.get("sonar.projectKey") == "pamelabaron_TaEmDia", (
        "A chave do projeto não é a deste repositório. Análise com chave "
        "errada não aparece em lugar nenhum, e não dá erro."
    )
    assert propriedades.get("sonar.organization") == "pamelabaron"


def _pasta_existe(caminho: str) -> bool:
    """A pasta existe, vista daqui?

    Dentro do container a pasta `/app` **é** a `backend/`, então "backend/app"
    aparece como "app". No GitHub, onde o repositório inteiro está no disco, o
    caminho é literal. As duas formas valem.
    """
    partes = caminho.strip().split("/")
    if achar_pasta(*partes) is not None:
        return True
    return partes[0] == "backend" and achar_pasta(*partes[1:]) is not None


def test_as_pastas_analisadas_existem(propriedades):
    """Pasta inexistente em `sonar.sources` faz a análise não ver nada."""
    fontes = propriedades.get("sonar.sources", "")
    assert fontes, "sonar.sources está vazio: a análise não teria o que ler."

    faltando = [c.strip() for c in fontes.split(",") if not _pasta_existe(c)]
    assert not faltando, f"Pastas que não existem em sonar.sources: {faltando}"


def test_a_cobertura_do_backend_chega_na_analise(propriedades):
    """Sem o relatório, o painel mostra 0% e parece projeto sem teste."""
    caminho = propriedades.get("sonar.python.coverage.reportPaths")
    assert caminho == "backend/coverage.xml", (
        "O caminho do relatório de cobertura não bate com o que o pytest "
        "gera (ver addopts no backend/pytest.ini)."
    )


def test_os_testes_nao_contam_como_codigo_de_producao(propriedades):
    """Arquivo de teste medido junto distorce a nota e esconde problema real."""
    assert "backend/tests" in propriedades.get("sonar.tests", "")
    exclusoes = propriedades.get("sonar.exclusions", "")
    assert "*.spec.ts" in exclusoes, (
        "Os testes do frontend não estão excluídos das fontes."
    )


# --- a cobertura do frontend (portão de qualidade de 03/12/2026) ------------
#
# O Sonar analisa frontend/src, mas só recebia o relatório do backend. Toda
# linha de tela contava como "sem teste", mesmo com 288 testes passando, e a
# cobertura do código novo caiu para 70%, abaixo dos 80% do portão. O PR
# ficou vermelho por um relatório que não chegava, não por falta de teste.

def test_a_cobertura_do_frontend_chega_na_analise(propriedades):
    assert propriedades.get("sonar.javascript.lcov.reportPaths") == "frontend/coverage/lcov.info", (
        "O Sonar não recebe a cobertura do frontend: as telas contam como sem "
        "teste e a cobertura do código novo despenca."
    )


def test_a_analise_roda_depois_dos_dois_jobs(ci):
    """Dentro do job do backend, o relatório do frontend ainda não existe."""
    bloco = _bloco_do_job(ci, JOB)
    assert "sonarqube-scan-action" in bloco, f"O passo do Sonar não está no job {JOB}"
    precisa = re.search(r"needs:\s*\[([^\]]*)\]", bloco)
    assert precisa, "O job da análise não espera os outros jobs (falta `needs`)."
    assert {"backend", "frontend"} <= {n.strip() for n in precisa.group(1).split(",")}


def test_a_analise_baixa_os_dois_relatorios(ci):
    bloco = _bloco_do_job(ci, JOB)
    baixados = set(re.findall(r"download-artifact@\w+\s*\n\s*with:\s*\n\s*name:\s*([\w-]+)", bloco))
    assert {"cobertura", "cobertura-frontend"} <= baixados, (
        f"O job da análise baixa só {sorted(baixados)}; precisa dos dois relatórios."
    )


def test_os_caminhos_do_relatorio_do_frontend_sao_acertados(ci):
    """O Karma escreve "SF:src/app/x.ts" (relativo à pasta frontend), e o Sonar
    lê a partir da raiz do repositório. Sem o acerto, ele não casa nenhum
    arquivo e a cobertura do frontend continua zero."""
    bloco = _bloco_do_job(ci, JOB)
    assert "SF:frontend/src/" in bloco, (
        "Falta reescrever os caminhos do lcov para frontend/src/."
    )


def test_o_job_que_sobe_o_relatorio_do_frontend_continua_subindo(ci):
    frontend = _bloco_do_job(ci, "frontend:")
    assert "name: cobertura-frontend" in frontend


def test_arquivos_de_apoio_dos_testes_nao_contam_como_codigo(propriedades):
    """*.fixtures.ts só existe para os testes do frontend."""
    assert "*.fixtures.ts" in propriedades.get("sonar.exclusions", "")
