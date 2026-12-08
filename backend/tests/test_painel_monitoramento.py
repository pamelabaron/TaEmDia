"""Painel de monitoramento da administração.

Ver docs/especificacoes/painel-de-monitoramento.md.
O painel mostra quem acessou, o que pediu, em quanto tempo o sistema respondeu
e o que quebrou. Só a administração vê (exceção documentada ao RNF07).
"""
import uuid
from datetime import datetime, timedelta, timezone

import pytest

from app.core.security import criar_access_token
from app.modules.monitoramento.coletor import Amostra, Coletor, coletor
from app.modules.monitoramento.porteiro import bloqueios
from app.modules.monitoramento.regras import (
    janela,
    nivel_de_risco,
    saude_da_rota,
    tendencia_pct,
)

AGORA = datetime.now(timezone.utc)


# ===================================================================== regras
class TestRisco:
    """Igual ao do original: bot se revela por rota que não existe e por
    variedade de rotas, não pelo volume."""

    def test_usuario_comum_e_baixo(self):
        assert nivel_de_risco(total=300, rotas_unicas=12, nao_encontrados=0, autenticado=True) == "baixo"

    def test_anonimo_sondando_rotas_inexistentes_e_critico(self):
        assert nivel_de_risco(total=80, rotas_unicas=70, nao_encontrados=75, autenticado=False) == "critico"

    def test_anonimo_com_pouco_acesso_ja_e_medio(self):
        """Não estar logado sozinho soma 15 pontos: é a fronteira do médio."""
        assert nivel_de_risco(total=3, rotas_unicas=2, nao_encontrados=0, autenticado=False) == "medio"

    def test_volume_sozinho_nao_vira_alto(self):
        assert nivel_de_risco(total=5000, rotas_unicas=20, nao_encontrados=0, autenticado=True) == "baixo"

    def test_sem_requisicao_e_baixo(self):
        assert nivel_de_risco(total=0, rotas_unicas=0, nao_encontrados=0, autenticado=True) == "baixo"


class TestSaudeDaRota:
    def test_rapida_e_sem_erro_e_saudavel(self):
        assert saude_da_rota(p95_ms=120, taxa_erro=0.0) == "saudavel"

    def test_lenta_acende_atencao(self):
        assert saude_da_rota(p95_ms=1500, taxa_erro=0.0) == "atencao"

    def test_muito_lenta_e_critica(self):
        assert saude_da_rota(p95_ms=6000, taxa_erro=0.0) == "critico"

    def test_erro_frequente_e_critico(self):
        assert saude_da_rota(p95_ms=50, taxa_erro=0.08) == "critico"


class TestJanelaETendencia:
    def test_periodos_aceitos(self):
        assert janela("1h") == timedelta(hours=1)
        assert janela("14d") == timedelta(days=14)

    def test_periodo_desconhecido_cai_no_padrao(self):
        assert janela("1ano") == timedelta(hours=24)

    def test_tendencia_compara_as_metades(self):
        assert tendencia_pct([1, 1, 3, 3]) == 200.0

    def test_tendencia_sem_base_e_nula(self):
        assert tendencia_pct([0, 0, 5, 5]) is None
        assert tendencia_pct([]) is None


# ===================================================================== coletor
def _amostra(**extra) -> Amostra:
    base = dict(instante=AGORA, rota="/clientes", metodo="GET", status=200,
                duracao_ms=12, ip="10.0.0.1", vendedor_id=None)
    base.update(extra)
    return Amostra(**base)


class TestColetor:
    def test_grava_em_lote(self):
        gravados = []
        c = Coletor(gravar=gravados.append, lote=2)
        for _ in range(5):
            c.registrar(_amostra())
        assert c.descarregar() == 5
        assert [len(lote) for lote in gravados] == [2, 2, 1]

    def test_fila_cheia_descarta_sem_travar(self):
        """Pico de acesso nunca deixa a requisição esperando o monitoramento."""
        c = Coletor(gravar=lambda lote: None, capacidade=2)
        assert c.registrar(_amostra()) is True
        assert c.registrar(_amostra()) is True
        assert c.registrar(_amostra()) is False
        assert c.descartadas == 1

    def test_falha_ao_gravar_nao_derruba_nada(self):
        def quebra(lote):
            raise RuntimeError("banco fora")

        c = Coletor(gravar=quebra)
        c.registrar(_amostra())
        assert c.descarregar() == 0


# ===================================================================== porteiro
@pytest.fixture()
def capturadas(monkeypatch):
    """Troca a gravação no banco por uma lista, para ler o que o porteiro anotou."""
    lista = []
    coletor.esvaziar()
    monkeypatch.setattr(coletor, "gravar", lambda lote: lista.extend(lote))
    yield lista
    coletor.esvaziar()


@pytest.fixture()
def sem_bloqueios():
    bloqueios.limpar()
    yield bloqueios
    bloqueios.limpar()


def _anotadas(lista):
    coletor.descarregar()
    return lista


class TestPorteiro:
    def test_anota_a_rota_padrao_sem_o_id_real(self, cliente_http, cabecalho_auth, vendedor, capturadas):
        cliente_http.get(f"/clientes/{uuid.uuid4()}/perfil", headers=cabecalho_auth)
        a = _anotadas(capturadas)[-1]
        assert a.rota == "/clientes/{cliente_id}/perfil"
        assert a.metodo == "GET"
        assert a.vendedor_id == vendedor.id
        assert a.status == 404
        assert a.duracao_ms >= 0

    def test_anonimo_fica_sem_conta(self, cliente_http, capturadas):
        cliente_http.get("/clientes")
        assert _anotadas(capturadas)[-1].vendedor_id is None

    def test_ip_vem_do_nginx(self, cliente_http, capturadas):
        cliente_http.get("/clientes", headers={"X-Real-IP": "200.1.2.3"})
        assert _anotadas(capturadas)[-1].ip == "200.1.2.3"

    def test_rota_inexistente_fica_com_o_caminho(self, cliente_http, capturadas):
        """Quem sonda o sistema pede caminhos que não existem. Eles são a pista."""
        cliente_http.get("/wp-admin/setup.php")
        assert _anotadas(capturadas)[-1].rota == "/wp-admin/setup.php"

    @pytest.mark.parametrize("caminho", ["/health", "/admin/monitoramento/visao-geral", "/whatsapp/webhook"])
    def test_nao_anota_o_proprio_monitoramento(self, cliente_http, capturadas, caminho):
        cliente_http.get(caminho)
        assert _anotadas(capturadas) == []

    def test_ip_bloqueado_recebe_403(self, cliente_http, capturadas, sem_bloqueios):
        sem_bloqueios.ips.add("66.6.6.6")
        resp = cliente_http.get("/clientes", headers={"X-Real-IP": "66.6.6.6"})
        assert resp.status_code == 403

    def test_ip_bloqueado_ainda_alcanca_o_login(self, cliente_http, capturadas, sem_bloqueios):
        """Rede compartilhada: a administração precisa conseguir entrar e desbloquear."""
        sem_bloqueios.ips.add("66.6.6.6")
        resp = cliente_http.get("/health", headers={"X-Real-IP": "66.6.6.6"})
        assert resp.status_code == 200

    def test_conta_bloqueada_perde_a_sessao_aberta(self, cliente_http, cabecalho_auth, vendedor,
                                                    capturadas, sem_bloqueios):
        sem_bloqueios.contas.add(vendedor.id)
        assert cliente_http.get("/clientes", headers=cabecalho_auth).status_code == 403


# ===================================================================== painel
@pytest.fixture()
def admin(db, monkeypatch):
    from app.core.config import settings
    from tests.conftest import _criar_vendedor

    v = _criar_vendedor(db, "admin@teste.local", "Admin", 7)
    monkeypatch.setattr(settings, "ADMIN_EMAILS", "admin@teste.local")
    return v


@pytest.fixture()
def cab_admin(admin):
    return {"Authorization": f"Bearer {criar_access_token(admin.id)}"}


def _gravar(db, *amostras: Amostra):
    from app.modules.monitoramento.coletor import gravar_no_banco

    gravar_no_banco(list(amostras), sessao=db)


class TestPermissao:
    @pytest.mark.parametrize("caminho", [
        "visao-geral", "linha-do-tempo", "rotas", "erros", "lentas", "atores",
        "web-vitals", "ips-bloqueados",
    ])
    def test_vendedor_comum_recebe_403(self, cliente_http, cabecalho_auth, caminho):
        resp = cliente_http.get(f"/admin/monitoramento/{caminho}", headers=cabecalho_auth)
        assert resp.status_code == 403

    def test_sem_login_recebe_401(self, cliente_http):
        assert cliente_http.get("/admin/monitoramento/visao-geral").status_code == 401


class TestConsultas:
    def test_visao_geral_conta_o_periodo(self, cliente_http, cab_admin, db):
        _gravar(db,
                _amostra(duracao_ms=100),
                _amostra(duracao_ms=300, status=500),
                _amostra(duracao_ms=2500),
                _amostra(instante=AGORA - timedelta(days=3)))  # fora das 24h
        v = cliente_http.get("/admin/monitoramento/visao-geral?periodo=24h", headers=cab_admin).json()
        assert v["total"] == 3
        assert v["erros"] == 1
        assert v["lentas"] == 1
        assert v["latencia_media_ms"] == 967
        assert v["memoria_mb"] is None or v["memoria_mb"] > 0

    def test_rotas_trazem_percentis_e_saude(self, cliente_http, cab_admin, db):
        _gravar(db, *[_amostra(rota="/vendas", duracao_ms=d) for d in (10, 20, 30, 40, 6000)])
        rotas = cliente_http.get("/admin/monitoramento/rotas", headers=cab_admin).json()
        vendas = next(r for r in rotas if r["rota"] == "/vendas")
        assert vendas["total"] == 5
        assert vendas["p50_ms"] == 30
        assert vendas["p99_ms"] == 6000
        assert vendas["saude"] == "critico"

    def test_endereco_sondado_que_nao_existe_fica_fora_da_performance(self, cliente_http, cab_admin, db):
        """Quem sonda o sistema pede dezenas de endereços que não existem. Eles
        não têm desempenho a medir e escondiam as rotas de verdade na tabela.
        Continuam aparecendo em Identidades e em Erros."""
        _gravar(db,
                _amostra(rota="/clientes"),
                _amostra(rota="/wp-admin/setup.php", status=404),
                _amostra(rota="/wp-admin/setup.php", status=404))
        rotas = cliente_http.get("/admin/monitoramento/rotas", headers=cab_admin).json()
        assert [r["rota"] for r in rotas] == ["/clientes"]
        erros = cliente_http.get("/admin/monitoramento/erros", headers=cab_admin).json()
        assert erros["itens"][0]["rota"] == "/wp-admin/setup.php"

    def test_rota_de_verdade_com_alguns_404_continua_na_performance(self, cliente_http, cab_admin, db):
        _gravar(db, _amostra(rota="/clientes/{cliente_id}/perfil", status=404),
                _amostra(rota="/clientes/{cliente_id}/perfil", status=200))
        rotas = cliente_http.get("/admin/monitoramento/rotas", headers=cab_admin).json()
        assert rotas[0]["total"] == 2

    def test_erros_agrupam_por_rota_e_status(self, cliente_http, cab_admin, db):
        _gravar(db, _amostra(status=500), _amostra(status=500), _amostra(status=404, rota="/x"))
        erros = cliente_http.get("/admin/monitoramento/erros", headers=cab_admin).json()
        assert erros["total"] == 3
        assert erros["itens"][0] == {**erros["itens"][0], "rota": "/clientes", "status": 500, "quantidade": 2}

    def test_atores_juntam_os_ips_de_uma_conta(self, cliente_http, cab_admin, db, vendedor):
        _gravar(db,
                _amostra(vendedor_id=vendedor.id, ip="1.1.1.1"),
                _amostra(vendedor_id=vendedor.id, ip="2.2.2.2", rota="/vendas"),
                _amostra(ip="9.9.9.9"))
        atores = cliente_http.get("/admin/monitoramento/atores", headers=cab_admin).json()
        conta = next(a for a in atores if a["vendedor_id"] == str(vendedor.id))
        assert conta["email"] == vendedor.google_email
        assert sorted(conta["ips"]) == ["1.1.1.1", "2.2.2.2"]
        assert conta["total"] == 2 and conta["rotas"] == 2
        anonimo = next(a for a in atores if a["vendedor_id"] is None)
        assert anonimo["ips"] == ["9.9.9.9"]
        assert anonimo["risco"] in {"baixo", "medio", "alto", "critico"}

    def test_detalhe_do_ator_traz_os_passos_mais_recentes_primeiro(self, cliente_http, cab_admin, db, vendedor):
        _gravar(db,
                _amostra(vendedor_id=vendedor.id, rota="/clientes", instante=AGORA - timedelta(minutes=5)),
                _amostra(vendedor_id=vendedor.id, rota="/vendas", instante=AGORA))
        d = cliente_http.get(f"/admin/monitoramento/ator?vendedor_id={vendedor.id}", headers=cab_admin).json()
        assert [p["rota"] for p in d["passos"]] == ["/vendas", "/clientes"]

    def test_linha_do_tempo_preenche_as_horas_vazias(self, cliente_http, cab_admin, db):
        _gravar(db, _amostra())
        lt = cliente_http.get("/admin/monitoramento/linha-do-tempo?periodo=24h", headers=cab_admin).json()
        assert len(lt["pontos"]) >= 24
        assert sum(p["total"] for p in lt["pontos"]) == 1


class TestBloqueios:
    def test_bloquear_e_desbloquear_ip(self, cliente_http, cab_admin, sem_bloqueios):
        r = cliente_http.post("/admin/monitoramento/ips-bloqueados",
                              json={"ip": "66.6.6.6", "motivo": "sondagem"}, headers=cab_admin)
        assert r.status_code == 201
        assert "66.6.6.6" in sem_bloqueios.ips
        lista = cliente_http.get("/admin/monitoramento/ips-bloqueados", headers=cab_admin).json()
        assert lista[0]["ip"] == "66.6.6.6"
        assert cliente_http.delete("/admin/monitoramento/ips-bloqueados/66.6.6.6",
                                   headers=cab_admin).status_code == 204
        assert "66.6.6.6" not in sem_bloqueios.ips

    def test_ip_invalido_e_recusado(self, cliente_http, cab_admin):
        r = cliente_http.post("/admin/monitoramento/ips-bloqueados", json={"ip": "não é ip"}, headers=cab_admin)
        assert r.status_code == 422

    def test_bloquear_conta_corta_na_hora(self, cliente_http, cab_admin, vendedor, cabecalho_auth, db,
                                          sem_bloqueios):
        r = cliente_http.post(f"/admin/monitoramento/contas/{vendedor.id}/bloquear", headers=cab_admin)
        assert r.status_code == 204
        db.refresh(vendedor)
        assert vendedor.ativo is False
        assert cliente_http.get("/clientes", headers=cabecalho_auth).status_code == 403

        cliente_http.post(f"/admin/monitoramento/contas/{vendedor.id}/desbloquear", headers=cab_admin)
        db.refresh(vendedor)
        assert vendedor.ativo is True
        assert cliente_http.get("/clientes", headers=cabecalho_auth).status_code == 200

    def test_administracao_nao_bloqueia_a_si_mesma(self, cliente_http, cab_admin, admin):
        r = cliente_http.post(f"/admin/monitoramento/contas/{admin.id}/bloquear", headers=cab_admin)
        assert r.status_code == 400

    def test_bloqueios_sao_relidos_do_banco(self, db, vendedor, sem_bloqueios):
        """O outro processo da API descobre o bloqueio na releitura."""
        from app.modules.monitoramento.models import IpBloqueado

        db.add(IpBloqueado(ip="7.7.7.7"))
        vendedor.ativo = False
        db.commit()
        sem_bloqueios.recarregar(sessao=db)
        assert "7.7.7.7" in sem_bloqueios.ips
        assert vendedor.id in sem_bloqueios.contas


class TestWebVitals:
    def test_qualquer_conta_logada_envia(self, cliente_http, cabecalho_auth):
        r = cliente_http.post("/web-vitals", headers=cabecalho_auth,
                              json={"nome": "LCP", "valor": 1240, "nota": "good", "pagina": "/clientes"})
        assert r.status_code == 204

    def test_metrica_desconhecida_e_recusada(self, cliente_http, cabecalho_auth):
        r = cliente_http.post("/web-vitals", headers=cabecalho_auth,
                              json={"nome": "XYZ", "valor": 1, "nota": "good", "pagina": "/"})
        assert r.status_code == 422

    def test_painel_agrupa_por_metrica_e_tela(self, cliente_http, cabecalho_auth, cab_admin):
        for v in (1000, 2000, 5000):
            cliente_http.post("/web-vitals", headers=cabecalho_auth,
                              json={"nome": "LCP", "valor": v, "nota": "good", "pagina": "/clientes"})
        itens = cliente_http.get("/admin/monitoramento/web-vitals", headers=cab_admin).json()
        lcp = next(i for i in itens if i["nome"] == "LCP" and i["pagina"] == "/clientes")
        assert lcp["amostras"] == 3
        assert lcp["p75"] == 5000


class TestLimpeza:
    def test_apaga_so_o_que_passou_de_14_dias(self, db):
        from app.modules.monitoramento.models import RequisicaoLog
        from app.modules.monitoramento.repository import MonitoramentoRepository

        _gravar(db, _amostra(instante=AGORA - timedelta(days=15)), _amostra(instante=AGORA - timedelta(days=13)))
        apagadas = MonitoramentoRepository(db).apagar_antigos(dias=14)
        assert apagadas == 1
        assert db.query(RequisicaoLog).count() == 1


def test_agendador_limpa_o_monitoramento_todo_dia(db, monkeypatch):
    """A retenção de 14 dias (LGPD) só vale se alguém apagar: é o agendador."""
    from app.modules.agente import agendador
    from app.modules.monitoramento.models import RequisicaoLog

    class _SessaoQueNaoFecha:
        def __init__(self, s):
            self._s = s

        def __getattr__(self, nome):
            return getattr(self._s, nome)

        def close(self):
            pass

    monkeypatch.setattr(agendador, "SessionLocal", lambda: _SessaoQueNaoFecha(db))
    _gravar(db, _amostra(instante=AGORA - timedelta(days=20)), _amostra())
    agendador.job_limpar_monitoramento()
    assert db.query(RequisicaoLog).count() == 1
    assert any(j.id == "limpeza_monitoramento" for j in agendador.iniciar_agendador().get_jobs())
    agendador.parar_agendador()
