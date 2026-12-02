"""Exclusão da própria conta, com prazo para voltar atrás.

Regras (ver docs/especificacoes/exclusao-de-conta.md):

- RN-E01: a conta excluída fica guardada até o maior entre 30 dias depois do
  pedido e o último dia da assinatura. Nesse prazo, entrar de novo reativa tudo.
- RN-E02: passado o prazo, os dados são apagados de vez.
- RN-E03: os dias de teste valem uma vez por e-mail, mesmo depois de apagada a
  conta. Fica guardada só a impressão (hash) do e-mail, não o e-mail.
- RN-E04: enquanto está excluída, a conta não cobra ninguém e a sessão aberta
  cai na hora.
- A administração não exclui a própria conta pela tela.
"""
from datetime import date, timedelta

import pytest

from app.modules.conta import regras


# --- regras puras ------------------------------------------------------------

HOJE = date(2026, 12, 2)


class TestPrazoDeGuarda:
    def test_sem_assinatura_guarda_30_dias(self):
        assert regras.guardar_ate(HOJE, None) == HOJE + timedelta(days=30)

    def test_assinatura_que_vence_antes_nao_encurta_os_30_dias(self):
        assert regras.guardar_ate(HOJE, HOJE + timedelta(days=5)) == HOJE + timedelta(days=30)

    def test_assinatura_que_vence_depois_estica_o_prazo(self):
        fim = HOJE + timedelta(days=50)
        assert regras.guardar_ate(HOJE, fim) == fim

    def test_assinatura_ja_vencida_nao_muda_nada(self):
        assert regras.guardar_ate(HOJE, HOJE - timedelta(days=10)) == HOJE + timedelta(days=30)


class TestPodeReativar:
    def test_no_ultimo_dia_ainda_pode(self):
        assert regras.pode_reativar(HOJE, HOJE) is True

    def test_no_dia_seguinte_nao_pode(self):
        assert regras.pode_reativar(HOJE, HOJE + timedelta(days=1)) is False


class TestImpressaoDoEmail:
    def test_ignora_maiusculas_e_espacos(self):
        assert regras.impressao_do_email(" Ana@Exemplo.com ") == regras.impressao_do_email("ana@exemplo.com")

    def test_nao_guarda_o_email_legivel(self):
        impressao = regras.impressao_do_email("ana@exemplo.com")
        assert "ana" not in impressao
        assert len(impressao) == 64

    def test_emails_diferentes_dao_impressoes_diferentes(self):
        assert regras.impressao_do_email("a@x.com") != regras.impressao_do_email("b@x.com")


# --- pelo sistema --------------------------------------------------------------

from app.modules.assinatura.models import Assinatura, PagamentoAssinatura  # noqa: E402
from app.modules.auth.repository import VendedorRepository  # noqa: E402
from app.modules.auth.service import AuthService  # noqa: E402
from app.modules.clientes.models import Cliente  # noqa: E402
from app.modules.cobrancas.regras import hoje_brasilia  # noqa: E402
from app.core.relogio import agora_utc  # noqa: E402
from app.modules.conta.repository import ContaRepository  # noqa: E402
from app.modules.conta.service import ContaService  # noqa: E402
from app.modules.vendedores.models import Vendedor  # noqa: E402


def _cliente(db, vendedor_id):
    c = Cliente(vendedor_id=vendedor_id, nome="Maria", whatsapp_numero="5547999990000")
    db.add(c)
    db.commit()
    return c


@pytest.fixture()
def auth(db):
    return AuthService(VendedorRepository(db))


@pytest.fixture()
def conta(db):
    return ContaService(ContaRepository(db))


class TestExcluirPelaApi:
    def test_excluir_marca_a_conta_e_devolve_o_prazo(self, cliente_http, cabecalho_auth, vendedor, db):
        r = cliente_http.request("DELETE", "/auth/me", headers=cabecalho_auth,
                                 json={"confirmacao": "teste@exemplo.com"})
        assert r.status_code == 200
        assert r.json()["guardada_ate"] == str(hoje_brasilia() + timedelta(days=30))
        db.refresh(vendedor)
        assert vendedor.excluida_em is not None

    def test_confirmacao_errada_nao_exclui(self, cliente_http, cabecalho_auth, vendedor, db):
        r = cliente_http.request("DELETE", "/auth/me", headers=cabecalho_auth,
                                 json={"confirmacao": "outro@exemplo.com"})
        assert r.status_code == 400
        db.refresh(vendedor)
        assert vendedor.excluida_em is None

    def test_confirmacao_aceita_maiusculas(self, cliente_http, cabecalho_auth, vendedor):
        r = cliente_http.request("DELETE", "/auth/me", headers=cabecalho_auth,
                                 json={"confirmacao": " TESTE@exemplo.com "})
        assert r.status_code == 200

    def test_quem_tem_assinatura_vencida_tambem_pode_excluir(self, cliente_http, cabecalho_vencido):
        r = cliente_http.request("DELETE", "/auth/me", headers=cabecalho_vencido,
                                 json={"confirmacao": "vencido@exemplo.com"})
        assert r.status_code == 200

    def test_assinatura_paga_longa_estica_o_prazo(self, cliente_http, cabecalho_auth, vendedor, db):
        linha = db.query(Assinatura).filter_by(vendedor_id=vendedor.id).one()
        linha.valido_ate = hoje_brasilia() + timedelta(days=50)
        linha.origem = "pago"
        db.commit()
        r = cliente_http.request("DELETE", "/auth/me", headers=cabecalho_auth,
                                 json={"confirmacao": "teste@exemplo.com"})
        assert r.json()["guardada_ate"] == str(hoje_brasilia() + timedelta(days=50))

    def test_administracao_nao_exclui_a_propria_conta(self, cliente_http, cabecalho_auth, vendedor,
                                                     db, monkeypatch):
        from app.core.config import settings
        monkeypatch.setattr(settings, "ADMIN_EMAILS", "teste@exemplo.com")
        r = cliente_http.request("DELETE", "/auth/me", headers=cabecalho_auth,
                                 json={"confirmacao": "teste@exemplo.com"})
        assert r.status_code == 403
        db.refresh(vendedor)
        assert vendedor.excluida_em is None

    def test_sessao_aberta_cai_depois_de_excluir(self, cliente_http, cabecalho_auth, vendedor):
        from app.modules.monitoramento.porteiro import bloqueios
        bloqueios.limpar()
        try:
            cliente_http.request("DELETE", "/auth/me", headers=cabecalho_auth,
                                 json={"confirmacao": "teste@exemplo.com"})
            r = cliente_http.get("/clientes", headers=cabecalho_auth)
            assert r.status_code == 401
        finally:
            bloqueios.limpar()

    def test_token_novo_passa_mesmo_com_lista_antiga(self, cliente_http, vendedor):
        """Produção tem 2 processos, cada um com a sua lista em memória. Quem
        reativa num processo ganha token novo, e o outro, que ainda acha a conta
        excluída por até 1 minuto, não pode derrubar essa sessão nova."""
        from datetime import datetime, timezone

        from app.core.security import criar_access_token
        from app.modules.monitoramento.porteiro import bloqueios
        bloqueios.limpar()
        try:
            uma_hora_atras = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=1)
            bloqueios.excluidas[vendedor.id] = uma_hora_atras
            token = criar_access_token(vendedor.id)
            r = cliente_http.get("/clientes", headers={"Authorization": f"Bearer {token}"})
            assert r.status_code == 200
        finally:
            bloqueios.limpar()

    def test_outro_processo_descobre_a_exclusao_ao_reler(self, db, vendedor, conta):
        from app.modules.monitoramento.porteiro import Bloqueios
        conta.excluir(vendedor.id, "teste@exemplo.com", eh_admin=lambda _: False)
        outro = Bloqueios()
        outro.recarregar(db)
        assert vendedor.id in outro.excluidas


class TestReativar:
    def test_entrar_no_prazo_reativa_com_tudo(self, db, vendedor, conta, auth):
        _cliente(db, vendedor.id)
        conta.excluir(vendedor.id, "teste@exemplo.com", eh_admin=lambda _: False)
        v, _ = auth.login_ou_cadastro(email="teste@exemplo.com", nome="Vendedor Teste")
        assert v.id == vendedor.id
        assert v.excluida_em is None
        assert db.query(Cliente).filter_by(vendedor_id=vendedor.id).count() == 1

    def test_login_avisa_que_reativou(self, db, vendedor, conta, auth):
        conta.excluir(vendedor.id, "teste@exemplo.com", eh_admin=lambda _: False)
        auth.login_ou_cadastro(email="teste@exemplo.com", nome="Vendedor Teste")
        assert auth.reativou is True

    def test_login_comum_nao_avisa(self, vendedor, auth):
        auth.login_ou_cadastro(email="teste@exemplo.com", nome="Vendedor Teste")
        assert auth.reativou is False

    def test_reativar_mantem_a_data_da_assinatura(self, db, vendedor, conta, auth):
        antes = db.query(Assinatura).filter_by(vendedor_id=vendedor.id).one().valido_ate
        conta.excluir(vendedor.id, "teste@exemplo.com", eh_admin=lambda _: False)
        auth.login_ou_cadastro(email="teste@exemplo.com", nome="Vendedor Teste")
        db.expire_all()
        assert db.query(Assinatura).filter_by(vendedor_id=vendedor.id).one().valido_ate == antes

    def test_reativar_nao_desfaz_bloqueio_da_administracao(self, db, vendedor, conta, auth):
        vendedor.ativo = False
        db.commit()
        conta.excluir(vendedor.id, "teste@exemplo.com", eh_admin=lambda _: False)
        v, _ = auth.login_ou_cadastro(email="teste@exemplo.com", nome="Vendedor Teste")
        assert v.ativo is False

    def test_entrar_depois_do_prazo_comeca_do_zero(self, db, vendedor, conta, auth):
        """A limpeza da madrugada ainda não passou, mas o prazo já: o login
        apaga na hora e a pessoa recomeça do zero."""
        antigo = vendedor.id
        _cliente(db, antigo)
        vendedor.excluida_em = agora_utc() - timedelta(days=31)
        # O teste de 7 dias do fixture esticaria o prazo; aqui ele já acabou.
        db.query(Assinatura).filter_by(vendedor_id=antigo).one().valido_ate = (
            hoje_brasilia() - timedelta(days=20))
        db.commit()
        v, _ = auth.login_ou_cadastro(email="teste@exemplo.com", nome="Vendedor Teste")
        assert v.id != antigo
        assert db.query(Cliente).count() == 0


class TestTesteGratisUmaVezPorEmail:
    def test_conta_nova_ganha_teste(self, db, auth):
        v, _ = auth.login_ou_cadastro(email="nova@exemplo.com", nome="Nova")
        assert db.query(Assinatura).filter_by(vendedor_id=v.id).one().origem == "teste"

    def test_quem_volta_depois_de_apagado_nao_ganha_teste_de_novo(self, db, auth, conta):
        v, _ = auth.login_ou_cadastro(email="esperta@exemplo.com", nome="Esperta")
        antigo = v.id
        conta.excluir(antigo, "esperta@exemplo.com", eh_admin=lambda _: False)
        conta.apagar_vencidas(hoje=hoje_brasilia() + timedelta(days=31))
        nova, _ = auth.login_ou_cadastro(email="Esperta@Exemplo.com", nome="Esperta")
        assert nova.id != antigo
        assert db.query(Assinatura).filter_by(vendedor_id=nova.id).first() is None

    def test_o_email_legivel_nao_fica_guardado(self, db, auth, conta):
        from sqlalchemy import text
        v, _ = auth.login_ou_cadastro(email="sigilo@exemplo.com", nome="Sigilo")
        conta.excluir(v.id, "sigilo@exemplo.com", eh_admin=lambda _: False)
        conta.apagar_vencidas(hoje=hoje_brasilia() + timedelta(days=31))
        linhas = db.execute(text("SELECT impressao FROM email_com_teste")).scalars().all()
        assert linhas and all("sigilo" not in x for x in linhas)


class TestApagarDeVez:
    def test_dentro_do_prazo_nada_e_apagado(self, db, vendedor, conta):
        _cliente(db, vendedor.id)
        conta.excluir(vendedor.id, "teste@exemplo.com", eh_admin=lambda _: False)
        assert conta.apagar_vencidas(hoje=hoje_brasilia() + timedelta(days=30)) == 0
        assert db.get(Vendedor, vendedor.id) is not None

    def test_depois_do_prazo_apaga_a_conta_e_os_dados(self, db, vendedor, conta):
        _cliente(db, vendedor.id)
        db.add(PagamentoAssinatura(vendedor_id=vendedor.id, valor=30, arquivo_nome="c.pdf",
                                   arquivo_caminho="nao-existe.pdf", arquivo_tipo="application/pdf"))
        db.commit()
        antigo = vendedor.id
        conta.excluir(antigo, "teste@exemplo.com", eh_admin=lambda _: False)
        assert conta.apagar_vencidas(hoje=hoje_brasilia() + timedelta(days=31)) == 1
        db.expire_all()
        assert db.get(Vendedor, antigo) is None
        assert db.query(Cliente).count() == 0
        assert db.query(Assinatura).count() == 0
        assert db.query(PagamentoAssinatura).count() == 0

    def test_conta_nao_excluida_nunca_e_apagada(self, db, vendedor, conta):
        assert conta.apagar_vencidas(hoje=hoje_brasilia() + timedelta(days=999)) == 0
        assert db.get(Vendedor, vendedor.id) is not None

    def test_apaga_o_arquivo_do_comprovante(self, db, vendedor, conta, tmp_path, monkeypatch):
        from app.core.config import settings
        pasta = tmp_path / "uploads"
        monkeypatch.setattr(settings, "UPLOADS_DIR", str(pasta))
        pasta.mkdir(parents=True, exist_ok=True)
        (pasta / "comprovante.pdf").write_bytes(b"%PDF")
        db.add(PagamentoAssinatura(vendedor_id=vendedor.id, valor=30, arquivo_nome="c.pdf",
                                   arquivo_caminho=str(pasta / "comprovante.pdf"), arquivo_tipo="application/pdf"))
        db.commit()
        conta.excluir(vendedor.id, "teste@exemplo.com", eh_admin=lambda _: False)
        conta.apagar_vencidas(hoje=hoje_brasilia() + timedelta(days=31))
        assert not (pasta / "comprovante.pdf").exists()


class TestAgendador:
    def test_conta_excluida_nao_entra_nas_cobrancas(self, db, vendedor, conta):
        from app.modules.agente.agendador import _vendedores_ativos
        conta.excluir(vendedor.id, "teste@exemplo.com", eh_admin=lambda _: False)
        assert vendedor.id not in {v.id for v in _vendedores_ativos(db)}
