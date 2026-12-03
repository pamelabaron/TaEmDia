"""Um WhatsApp por vendedor (RFC 5.3.7, UC09, RNF07).

Cada vendedor conecta o próprio número. A conexão de cada um é uma "instância"
na Evolution API, com nome derivado do id do vendedor. O webhook descobre de
quem é a mensagem pelo nome da instância.

Ver docs/especificacoes/whatsapp-por-vendedor.md.
"""
import uuid

import httpx

from app.modules.clientes.regras import variantes_do_numero
from app.modules.whatsapp.client import EvolutionWhatsAppClient, get_whatsapp_client
from app.modules.whatsapp.evolution_webhook import ler_mensagem
from app.modules.whatsapp.instancias import nome_da_instancia, vendedor_da_instancia

VENDEDOR = uuid.UUID("3f2a0c1e-8d4b-4f6a-9c2e-1b7d5e9a0f11")


# ------------------------------------------------------------ nome da instância
class TestNomeDaInstancia:
    def test_leva_o_prefixo_e_o_id(self):
        assert nome_da_instancia(VENDEDOR) == f"taemdia-{VENDEDOR}"

    def test_ida_e_volta(self):
        assert vendedor_da_instancia(nome_da_instancia(VENDEDOR)) == VENDEDOR

    def test_instancia_de_outro_sistema_nao_tem_dono(self):
        assert vendedor_da_instancia("outro-sistema") is None

    def test_prefixo_certo_com_id_quebrado_nao_tem_dono(self):
        assert vendedor_da_instancia("taemdia-nao-e-uuid") is None

    def test_nome_vazio_nao_tem_dono(self):
        assert vendedor_da_instancia(None) is None


# ---------------------------------------------------- leitura do webhook real
def _evento(texto="1", remote="5547999990001@s.whatsapp.net", from_me=False,
            evento="messages.upsert", mensagem=None, **chave_extra):
    """Corpo no formato que a Evolution API v2 manda para o webhook global."""
    return {
        "event": evento,
        "instance": nome_da_instancia(VENDEDOR),
        "data": {
            "key": {"remoteJid": remote, "fromMe": from_me, "id": "ABC", **chave_extra},
            "pushName": "Devedor",
            "message": mensagem if mensagem is not None else {"conversation": texto},
            "messageType": "conversation",
        },
    }


class TestLerMensagem:
    def test_texto_simples(self):
        m = ler_mensagem(_evento("1"))
        assert m is not None
        assert (m.instancia, m.numero, m.texto) == (nome_da_instancia(VENDEDOR), "5547999990001", "1")

    def test_texto_estendido(self):
        m = ler_mensagem(_evento(mensagem={"extendedTextMessage": {"text": "2"}}))
        assert m is not None and m.texto == "2"

    def test_mensagem_que_o_proprio_vendedor_mandou_e_ignorada(self):
        assert ler_mensagem(_evento(from_me=True)) is None

    def test_mensagem_de_grupo_e_ignorada(self):
        assert ler_mensagem(_evento(remote="120363000000@g.us")) is None

    def test_outro_evento_e_ignorado(self):
        assert ler_mensagem(_evento(evento="connection.update")) is None

    def test_mensagem_sem_texto_e_ignorada(self):
        assert ler_mensagem(_evento(mensagem={"imageMessage": {"url": "x"}})) is None

    def test_corpo_estranho_nao_quebra(self):
        assert ler_mensagem({}) is None
        assert ler_mensagem({"event": "messages.upsert", "data": "lixo"}) is None

    def test_numero_vem_do_campo_alternativo_quando_o_principal_e_lid(self):
        # Versões novas do WhatsApp identificam o contato por um código
        # ("@lid") e mandam o telefone num campo à parte.
        m = ler_mensagem(_evento(remote="123456789@lid",
                                 remoteJidAlt="5547999990001@s.whatsapp.net"))
        assert m is not None and m.numero == "5547999990001"

    def test_sem_telefone_nenhum_e_ignorada(self):
        assert ler_mensagem(_evento(remote="123456789@lid")) is None


# ------------------------------------------------- o nono dígito do celular
class TestVariantesDoNumero:
    def test_celular_com_nove_tambem_procura_sem(self):
        assert set(variantes_do_numero("5547999990001")) == {"5547999990001", "554799990001"}

    def test_celular_sem_nove_tambem_procura_com(self):
        assert set(variantes_do_numero("554799990001")) == {"554799990001", "5547999990001"}

    def test_fixo_continua_so_ele(self):
        # Fixo começa com 2 a 5 e nunca ganhou o nono dígito.
        assert variantes_do_numero("554733334444") == ["554733334444"]

    def test_numero_estrangeiro_continua_so_ele(self):
        assert variantes_do_numero("14155550100") == ["14155550100"]


# --------------------------------------------------- cliente por vendedor
class RespostaFalsa:
    def __init__(self, status_code=200, dados=None):
        self.status_code = status_code
        self._dados = dados or {}
        self.text = ""

    def json(self):
        return self._dados


class TestClientePorVendedor:
    def test_com_chave_usa_a_instancia_do_vendedor(self, monkeypatch):
        from app.core.config import settings

        monkeypatch.setattr(settings, "EVOLUTION_API_URL", "http://evolution:8080")
        monkeypatch.setattr(settings, "EVOLUTION_API_KEY", "chave")
        cliente = get_whatsapp_client(VENDEDOR)
        assert isinstance(cliente, EvolutionWhatsAppClient)
        assert cliente.instancia == nome_da_instancia(VENDEDOR)

    def test_instancia_que_nao_existe_e_criada_e_traz_o_qrcode(self, monkeypatch):
        chamadas = []

        class ClienteFalso:
            def __init__(self, *a, **kw):
                pass

            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def get(self, url="", **kw):
                chamadas.append(("GET", url))
                if "/instance/connectionState/" in url:
                    return RespostaFalsa(404, {"response": {"message": ["does not exist"]}})
                if "/instance/connect/" in url:
                    return RespostaFalsa(200, {"base64": "data:image/png;base64,QR"})
                return RespostaFalsa(404)

            def post(self, url="", json=None, **kw):
                chamadas.append(("POST", url, json))
                return RespostaFalsa(201, {"instance": {"instanceName": json["instanceName"]}})

        monkeypatch.setattr(httpx, "Client", ClienteFalso)
        cliente = EvolutionWhatsAppClient("http://evolution:8080", "chave", nome_da_instancia(VENDEDOR))

        status = cliente.status()

        criacao = [c for c in chamadas if c[0] == "POST"]
        assert len(criacao) == 1
        assert criacao[0][1].endswith("/instance/create")
        assert criacao[0][2]["instanceName"] == nome_da_instancia(VENDEDOR)
        assert status.conectado is False
        assert status.qrcode == "data:image/png;base64,QR"


# --------------------------------------------------------------- agendador
class _SessaoQueNaoFecha:
    """A sessão do teste, sem o close() do agendador."""
    def __init__(self, db):
        self._db = db

    def __getattr__(self, nome):
        return getattr(self._db, nome)

    def close(self):
        pass


def test_cada_vendedor_cobra_pelo_proprio_whatsapp(db, vendedor, monkeypatch):
    from app.modules.agente import agendador
    from app.modules.cobrancas.service import CobrancaService
    from app.modules.whatsapp.client import SimuladorWhatsAppClient
    from tests.conftest import _criar_vendedor

    outra = _criar_vendedor(db, "outra@teste.local", "Outra", 7)
    criados, usados = {}, {}

    def fabrica(vendedor_id):
        criados[vendedor_id] = SimuladorWhatsAppClient()
        return criados[vendedor_id]

    monkeypatch.setattr(agendador, "dentro_horario_comercial", lambda: True)
    monkeypatch.setattr(agendador, "get_whatsapp_client", fabrica)
    monkeypatch.setattr(agendador, "SessionLocal", lambda: _SessaoQueNaoFecha(db))
    monkeypatch.setattr(CobrancaService, "reenviar_pendentes", lambda self, vid, hoje=None: 0)
    monkeypatch.setattr(CobrancaService, "varrer_e_cobrar",
                        lambda self, vid, dias, **kw: usados.__setitem__(vid, self.whatsapp) or [])

    agendador.job_varredura_cobrancas()

    assert usados[vendedor.id] is criados[vendedor.id]
    assert usados[outra.id] is criados[outra.id]



def test_robo_nao_cobra_quem_esta_com_a_assinatura_vencida(db, vendedor, vendedor_vencido, monkeypatch):
    """O "Cobrar agora" responde 402 para quem venceu. O robô segue a mesma regra."""
    from app.modules.agente import agendador
    from app.modules.cobrancas.service import CobrancaService
    from app.modules.whatsapp.client import SimuladorWhatsAppClient

    cobrados = []
    monkeypatch.setattr(agendador, "dentro_horario_comercial", lambda: True)
    monkeypatch.setattr(agendador, "get_whatsapp_client", lambda vid: SimuladorWhatsAppClient())
    monkeypatch.setattr(agendador, "SessionLocal", lambda: _SessaoQueNaoFecha(db))
    monkeypatch.setattr(CobrancaService, "reenviar_pendentes", lambda self, vid, hoje=None: 0)
    monkeypatch.setattr(CobrancaService, "varrer_e_cobrar",
                        lambda self, vid, dias, **kw: cobrados.append(vid) or [])

    agendador.job_varredura_cobrancas()

    assert vendedor.id in cobrados
    assert vendedor_vencido.id not in cobrados

# ------------------------------------------- o que a tela de conexão mostra
def _cliente_com_respostas(monkeypatch, respostas):
    """Cliente da Evolution com respostas falsas, escolhidas por trecho do endereço."""
    class ClienteFalso:
        def __init__(self, *a, **kw):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def get(self, url="", **kw):
            for trecho, resposta in respostas.items():
                if trecho in url:
                    if isinstance(resposta, Exception):
                        raise resposta
                    return resposta
            return RespostaFalsa(404)

        def post(self, url="", **kw):
            return RespostaFalsa(201)

    monkeypatch.setattr(httpx, "Client", ClienteFalso)
    return EvolutionWhatsAppClient("http://evolution:8080", "chave", nome_da_instancia(VENDEDOR))


class RespostaLista(RespostaFalsa):
    def __init__(self, itens):
        super().__init__(200)
        self._itens = itens

    def json(self):
        return self._itens


TERMOS_TECNICOS = ("Estado:", "Instância", "HTTP", "Evolution", "connecting")


class TestTelaDeConexao:
    def test_conectado_mostra_qual_numero_entrou(self, monkeypatch):
        """Para a pessoa conferir que conectou o chip certo."""
        cliente = _cliente_com_respostas(monkeypatch, {
            "/instance/connectionState/": RespostaFalsa(200, {"instance": {"state": "open"}}),
            "/instance/fetchInstances": RespostaLista([{"ownerJid": "5547999990001@s.whatsapp.net"}]),
        })
        status = cliente.status()
        assert status.conectado is True
        assert status.numero == "(47) 99999-0001"

    def test_sem_conseguir_ler_o_numero_continua_conectado(self, monkeypatch):
        cliente = _cliente_com_respostas(monkeypatch, {
            "/instance/connectionState/": RespostaFalsa(200, {"instance": {"state": "open"}}),
            "/instance/fetchInstances": httpx.ConnectError("caiu"),
        })
        status = cliente.status()
        assert status.conectado is True
        assert status.numero is None

    def test_esperando_o_qr_code_fala_a_lingua_de_quem_usa(self, monkeypatch):
        cliente = _cliente_com_respostas(monkeypatch, {
            "/instance/connectionState/": RespostaFalsa(200, {"instance": {"state": "connecting"}}),
            "/instance/connect/": RespostaFalsa(200, {"base64": "data:image/png;base64,QR"}),
        })
        status = cliente.status()
        assert status.qrcode
        assert not any(termo in status.detalhe for termo in TERMOS_TECNICOS), status.detalhe

    def test_servico_fora_do_ar_nao_mostra_nome_de_ferramenta(self, monkeypatch):
        cliente = _cliente_com_respostas(monkeypatch, {
            "/instance/connectionState/": httpx.ConnectError("sem rede"),
        })
        status = cliente.status()
        assert status.conectado is False
        assert not any(termo in status.detalhe for termo in TERMOS_TECNICOS), status.detalhe
