"""Resumo diário por e-mail (UC10, RN-R02, RN-R03).

A tela oferecia os canais E-mail e Ambos, e o agendador ignorava a escolha:
mandava sempre pelo WhatsApp, e o e-mail nunca chegava.

Ver docs/especificacoes/resumo-por-email.md.
"""
from datetime import date, datetime, time, timedelta

import pytest

from app.modules.agente.service import AgenteService
from app.modules.cobrancas.models import CobrancaLog
from app.modules.cobrancas.regras import FUSO_BRASILIA, agora_brasilia, janela_utc_do_dia
from app.modules.cobrancas.repository import (
    CobrancaLogRepository,
    CobrancaParcelaRepository,
    RespostaRepository,
)
from app.modules.correio import client as correio
from app.modules.correio.client import (
    Anexo,
    SimuladorEmailClient,
    SmtpEmailClient,
    get_email_client,
)
from app.modules.whatsapp.client import SimuladorWhatsAppClient

HOJE = agora_brasilia().date()


# ===================================================== o cliente de e-mail
class SmtpFalso:
    """Faz o papel do servidor do Gmail e guarda o que recebeu."""

    instancias: list["SmtpFalso"] = []
    erro_ao_conectar: Exception | None = None

    def __init__(self, host, porta, timeout=None):
        if SmtpFalso.erro_ao_conectar:
            raise SmtpFalso.erro_ao_conectar
        self.host, self.porta, self.timeout = host, porta, timeout
        self.tls = False
        self.login_feito = None
        self.mensagens = []
        SmtpFalso.instancias.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def starttls(self, context=None):
        self.tls = True

    def login(self, usuario, senha):
        self.login_feito = (usuario, senha)

    def send_message(self, mensagem):
        self.mensagens.append(mensagem)


@pytest.fixture()
def smtp_falso(monkeypatch):
    SmtpFalso.instancias = []
    SmtpFalso.erro_ao_conectar = None
    monkeypatch.setattr(correio.smtplib, "SMTP", SmtpFalso)
    return SmtpFalso


def _gmail():
    return SmtpEmailClient(host="smtp.gmail.com", porta=587, usuario="projeto@gmail.com",
                           senha="senha-de-app", remetente="TáEmDia <projeto@gmail.com>")


class TestClienteGmail:
    def test_envia_com_tls_e_login(self, smtp_falso):
        resultado = _gmail().enviar("vendedora@exemplo.com", "Assunto", "Corpo")

        assert resultado.sucesso is True
        conexao = smtp_falso.instancias[0]
        assert (conexao.host, conexao.porta) == ("smtp.gmail.com", 587)
        assert conexao.tls is True, "Sem TLS a senha viajaria aberta"
        assert conexao.login_feito == ("projeto@gmail.com", "senha-de-app")
        assert conexao.timeout, "Sem tempo limite, um servidor mudo seguraria o agendador"

    def test_monta_remetente_destino_assunto_e_corpo(self, smtp_falso):
        _gmail().enviar("vendedora@exemplo.com", "Resumo do dia", "Cobranças enviadas: 3")
        msg = smtp_falso.instancias[0].mensagens[0]
        assert msg["To"] == "vendedora@exemplo.com"
        assert msg["From"] == "TáEmDia <projeto@gmail.com>"
        assert msg["Subject"] == "Resumo do dia"
        assert "Cobranças enviadas: 3" in msg.get_body(("plain",)).get_content()

    def test_leva_o_anexo(self, smtp_falso):
        _gmail().enviar("v@exemplo.com", "A", "B",
                        anexos=[Anexo(nome="resumo.pdf", conteudo=b"%PDF-1.4 teste")])
        anexos = list(smtp_falso.instancias[0].mensagens[0].iter_attachments())
        assert len(anexos) == 1
        assert anexos[0].get_filename() == "resumo.pdf"
        assert anexos[0].get_content_type() == "application/pdf"
        assert anexos[0].get_content() == b"%PDF-1.4 teste"

    def test_falha_de_conexao_vira_resultado_e_nao_excecao(self, smtp_falso):
        smtp_falso.erro_ao_conectar = OSError("sem rede")
        resultado = _gmail().enviar("v@exemplo.com", "A", "B")
        assert resultado.sucesso is False
        assert resultado.detalhe

    def test_senha_errada_vira_resultado_e_nao_excecao(self, smtp_falso, monkeypatch):
        import smtplib

        def recusa(self, usuario, senha):
            raise smtplib.SMTPAuthenticationError(535, b"senha errada")

        monkeypatch.setattr(SmtpFalso, "login", recusa)
        resultado = _gmail().enviar("v@exemplo.com", "A", "B")
        assert resultado.sucesso is False
        assert "senha" in resultado.detalhe.lower()


class TestEscolhaDoCliente:
    def test_sem_senha_usa_o_simulador(self, monkeypatch):
        from app.core.config import settings

        monkeypatch.setattr(settings, "SMTP_USUARIO", "projeto@gmail.com")
        monkeypatch.setattr(settings, "SMTP_SENHA", "")
        assert isinstance(get_email_client(), SimuladorEmailClient)

    def test_com_usuario_e_senha_usa_o_gmail(self, monkeypatch):
        from app.core.config import settings

        monkeypatch.setattr(settings, "SMTP_USUARIO", "projeto@gmail.com")
        monkeypatch.setattr(settings, "SMTP_SENHA", "senha-de-app")
        cliente = get_email_client()
        assert isinstance(cliente, SmtpEmailClient)
        assert cliente.remetente  # sem EMAIL_REMETENTE, usa o próprio usuário

    def test_os_testes_nunca_mandam_e_mail_de_verdade(self):
        """O conftest zera a senha: rodar a suíte não manda e-mail pela conta do projeto."""
        assert isinstance(get_email_client(), SimuladorEmailClient)


# ===================================================== o resumo por e-mail
@pytest.fixture()
def correio_simulado():
    return SimuladorEmailClient()


@pytest.fixture()
def agente(db, correio_simulado):
    return AgenteService(
        CobrancaParcelaRepository(db), RespostaRepository(db),
        CobrancaLogRepository(db), SimuladorWhatsAppClient(), correio=correio_simulado,
    )


@pytest.fixture()
def dia_com_movimento(db, vendedor):
    """Uma cobrança enviada hoje: o resumo tem o que contar (RN-R02)."""
    db.add(CobrancaLog(vendedor_id=vendedor.id, cliente_id=None, tipo="atraso",
                       conteudo="cobrança", status="enviado"))
    db.commit()


class TestResumoPorEmail:
    def test_envia_o_resumo_com_o_pdf_anexo(self, agente, correio_simulado, vendedor, dia_com_movimento):
        log = agente.enviar_resumo_por_email(vendedor.id, "vendedora@exemplo.com", HOJE, "Pâmela")

        assert log is not None and log.status == "enviado"
        assert log.tipo == "resumo_email"
        para, assunto, texto, anexos = correio_simulado.enviados[0]
        assert para == "vendedora@exemplo.com"
        assert HOJE.strftime("%d/%m/%Y") in assunto
        assert "Cobranças enviadas: 1" in texto
        assert "*" not in texto, "Os asteriscos de negrito são do WhatsApp; no e-mail viram lixo"
        assert anexos[0].nome == f"resumo-{HOJE.isoformat()}.pdf"
        assert anexos[0].conteudo.startswith(b"%PDF")

    def test_o_texto_traz_cada_resposta_com_cliente_horario_e_resposta(
            self, agente, correio_simulado, db, vendedor):
        """O e-mail é completo: quem respondeu, de qual número, a que horas e o quê."""
        from app.modules.clientes.models import Cliente
        from app.modules.cobrancas.models import RespostaDevedor

        cliente = Cliente(vendedor_id=vendedor.id, nome="Rosangela", whatsapp_numero="5547999990001")
        db.add(cliente)
        db.commit()
        # O dia de Brasília começa às 3h UTC: mais 17 horas são 17h em Brasília.
        inicio, _ = janela_utc_do_dia(HOJE)
        db.add(RespostaDevedor(vendedor_id=vendedor.id, cliente_id=cliente.id,
                               opcao="1_ja_paguei", recebido_em=inicio + timedelta(hours=17)))
        db.commit()

        agente.enviar_resumo_por_email(vendedor.id, "v@exemplo.com", HOJE, "Pâmela")
        _, _, texto, _ = correio_simulado.enviados[0]
        assert "Respostas do dia" in texto
        assert "17:00 · Rosangela · (47) 99999-0001 · Já paguei" in texto

    def test_dia_parado_nao_gera_envio(self, agente, correio_simulado, vendedor):
        assert agente.enviar_resumo_por_email(vendedor.id, "v@exemplo.com", HOJE, "Pâmela") is None
        assert correio_simulado.enviados == []

    def test_um_por_dia(self, agente, correio_simulado, vendedor, dia_com_movimento):
        agente.enviar_resumo_por_email(vendedor.id, "v@exemplo.com", HOJE, "Pâmela")
        assert agente.enviar_resumo_por_email(vendedor.id, "v@exemplo.com", HOJE, "Pâmela") is None
        assert len(correio_simulado.enviados) == 1

    def test_o_e_mail_nao_conta_como_o_resumo_do_whatsapp(self, agente, vendedor, dia_com_movimento):
        """No canal "ambos" cada canal tem o seu: um não pode calar o outro."""
        agente.enviar_resumo_por_email(vendedor.id, "v@exemplo.com", HOJE, "Pâmela")
        assert agente.enviar_resumo(vendedor.id, "5547999990000", HOJE) is not None

    def test_falha_fica_registrada_como_pendente(self, db, vendedor, dia_com_movimento):
        class CorreioFora:
            def enviar(self, *a, **kw):
                return correio.ResultadoEnvio(sucesso=False, detalhe="Falha de conexão: sem rede")

        agente = AgenteService(CobrancaParcelaRepository(db), RespostaRepository(db),
                               CobrancaLogRepository(db), SimuladorWhatsAppClient(), correio=CorreioFora())
        log = agente.enviar_resumo_por_email(vendedor.id, "v@exemplo.com", HOJE, "Pâmela")
        assert log.status == "pendente"
        # Falhou: a rodada seguinte do agendador pode tentar de novo.
        assert not CobrancaLogRepository(db).resumo_enviado_no_dia(vendedor.id, HOJE, tipo="resumo_email")


class TestResumoDeEmailNaoEhCobranca:
    """O histórico separa resumo de cobrança em vários lugares. O tipo novo
    não pode entrar na conta das cobranças."""

    def test_nao_entra_no_limite_de_tres_por_dia(self, db, vendedor):
        from app.modules.clientes.models import Cliente

        cliente = Cliente(vendedor_id=vendedor.id, nome="Rosa", whatsapp_numero="5547999990001")
        db.add(cliente)
        db.commit()
        db.add(CobrancaLog(vendedor_id=vendedor.id, cliente_id=cliente.id, tipo="resumo_email",
                           conteudo="x", status="enviado"))
        db.commit()
        assert CobrancaLogRepository(db).contar_do_dia(vendedor.id, cliente.id, HOJE) == 0

    def test_nao_aparece_como_cobranca_enviada_no_resumo(self, agente, db, vendedor, dia_com_movimento):
        db.add(CobrancaLog(vendedor_id=vendedor.id, cliente_id=None, tipo="resumo_email",
                           conteudo="x", status="enviado"))
        db.commit()
        assert agente.dados_do_resumo(vendedor.id, HOJE).cobrancas_enviadas == 1

    def test_nao_entra_na_fila_de_reenvio_das_cobrancas(self, db, vendedor):
        db.add(CobrancaLog(vendedor_id=vendedor.id, cliente_id=None, tipo="resumo_email",
                           conteudo="x", status="pendente"))
        db.commit()
        assert CobrancaLogRepository(db).pendentes_de_reenvio(vendedor.id) == []


# ============================================ o dia do resumo é o de Brasília
def test_cobranca_das_22h_entra_no_resumo_do_proprio_dia(agente, db, vendedor):
    """22h em Brasília já é 1h do dia seguinte em UTC, e é em UTC que o
    registro é gravado. O resumo contava pelo dia em UTC e jogava essa
    cobrança para o resumo de amanhã."""
    dia = date(2026, 11, 6)
    _inicio, fim = janela_utc_do_dia(dia)
    as_22h_utc = fim - timedelta(hours=2)  # 22h de Brasília, gravado em UTC sem fuso
    db.add(CobrancaLog(vendedor_id=vendedor.id, cliente_id=None, tipo="atraso",
                       conteudo="cobrança das 22h", status="enviado", criado_em=as_22h_utc))
    db.commit()

    assert agente.dados_do_resumo(vendedor.id, dia).cobrancas_enviadas == 1
    assert agente.dados_do_resumo(vendedor.id, dia + timedelta(days=1)).cobrancas_enviadas == 0


# ========================================================== o agendador
class _SessaoQueNaoFecha:
    def __init__(self, db):
        self._db = db

    def __getattr__(self, nome):
        return getattr(self._db, nome)

    def close(self):
        pass


@pytest.fixture()
def agendador_no_horario(db, vendedor, monkeypatch, dia_com_movimento):
    """Agendador às 20h00 de hoje, com o resumo marcado para as 20h00."""
    from app.modules.agente import agendador
    from app.modules.configuracoes.repository import ConfiguracaoRepository

    config = ConfiguracaoRepository(db).buscar(vendedor.id) or ConfiguracaoRepository(db).criar(vendedor.id)
    config.horario_resumo = time(20, 0)
    config.resumo_ativo = True
    config.email_resumo = "vendedora@exemplo.com"
    db.commit()

    whatsapp, email = SimuladorWhatsAppClient(), SimuladorEmailClient()
    monkeypatch.setattr(agendador, "get_whatsapp_client", lambda vid: whatsapp)
    monkeypatch.setattr(agendador, "get_email_client", lambda: email)
    monkeypatch.setattr(agendador, "SessionLocal", lambda: _SessaoQueNaoFecha(db))
    monkeypatch.setattr(agendador, "agora_brasilia",
                        lambda: datetime.combine(HOJE, time(20, 0), tzinfo=FUSO_BRASILIA))

    def rodar(canal: str):
        config.canal_resumo = canal
        db.commit()
        agendador.job_resumo_diario()
        return whatsapp.enviadas, email.enviados

    return rodar


@pytest.mark.parametrize("canal,no_whatsapp,no_email", [
    ("whatsapp", 1, 0),
    ("email", 0, 1),
    ("ambos", 1, 1),
])
def test_o_agendador_manda_pelo_canal_escolhido(agendador_no_horario, canal, no_whatsapp, no_email):
    whatsapp, email = agendador_no_horario(canal)
    assert (len(whatsapp), len(email)) == (no_whatsapp, no_email)
    if email:
        assert email[0][0] == "vendedora@exemplo.com"
