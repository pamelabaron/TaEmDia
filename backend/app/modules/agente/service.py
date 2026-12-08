"""Agente de cobrança: processa as respostas dos devedores e gera o resumo diário
(RFC 5.3.5)."""
import uuid
from dataclasses import dataclass, replace
from datetime import date, datetime, time

from app.core.relogio import agora_utc
from app.modules.clientes.regras import variantes_do_numero
from app.modules.cobrancas.models import CobrancaLog, RespostaDevedor
from app.modules.correio.client import Anexo, EmailClient, get_email_client
from app.modules.cobrancas.regras import (

    formatar_dinheiro,
    interpretar_resposta,
)
from app.modules.cobrancas.repository import (
    CobrancaLogRepository,
    CobrancaParcelaRepository,
    RespostaRepository,
)
from app.modules.whatsapp.client import WhatsAppClient

# Rótulos e cálculo moram juntos, para tela, PDF e WhatsApp
# usarem os mesmos nomes e os mesmos números.
from app.modules.relatorios.resumo import (  # noqa: E402
    ROTULO_OPCAO,
    ResumoDoDia,
    consolidar,
    respostas_detalhadas,
    texto_das_respostas,
)


@dataclass
class ResultadoResposta:
    processada: bool
    motivo: str
    opcao: str | None = None


class AgenteService:
    def __init__(
        self,
        parcela_repo: CobrancaParcelaRepository,
        resposta_repo: RespostaRepository,
        log_repo: CobrancaLogRepository,
        whatsapp: WhatsAppClient,
        correio: EmailClient | None = None,
    ):
        self.parcela_repo = parcela_repo
        self.resposta_repo = resposta_repo
        self.log_repo = log_repo
        self.whatsapp = whatsapp
        # O e-mail só é usado pelo resumo. Sem um cliente dado, vale o da
        # configuração (Gmail do projeto ou simulador).
        self.correio = correio if correio is not None else get_email_client()

    # ------------------------------------------------- respostas do devedor
    def processar_resposta(
        self, vendedor_id: uuid.UUID, numero: str, texto: str
    ) -> ResultadoResposta:
        """Processa uma mensagem recebida de um devedor (UC09).

        `vendedor_id` é o dono do WhatsApp que recebeu a mensagem: a busca fica
        na carteira dele (RNF07).
        """
        encontrado = self.parcela_repo.aberta_mais_antiga_por_numero(
            vendedor_id, variantes_do_numero(numero)
        )
        if encontrado is None:
            return ResultadoResposta(False, "numero_sem_parcela_aberta")
        parcela, venda, cliente = encontrado

        opcao = interpretar_resposta(texto)
        if opcao is None:
            # Texto livre não muda nada no sistema e não recebe resposta
            # automática. O número é o WhatsApp do próprio vendedor: a mensagem
            # chega no celular dele, e é ele quem responde.
            return ResultadoResposta(False, "texto_livre_ignorado")

        # RN12/FE04: a mesma opção só é processada uma vez por parcela.
        if self.resposta_repo.ja_registrada(parcela.id, opcao):
            return ResultadoResposta(False, "resposta_duplicada", opcao)

        self.resposta_repo.registrar(
            RespostaDevedor(
                vendedor_id=venda.vendedor_id,
                cliente_id=cliente.id,
                parcela_id=parcela.id,
                opcao=opcao,
            )
        )

        # Opção 1 NÃO confirma o pagamento: apenas sinaliza para o vendedor conferir.
        if opcao == "1_ja_paguei":
            parcela.aguardando_confirmacao = True
            self.parcela_repo.salvar()

        return ResultadoResposta(True, "registrada", opcao)

    # ----------------------------------------------------- resumo analítico
    def dados_do_resumo(self, vendedor_id: uuid.UUID, dia: date) -> ResumoDoDia:
        """Busca os eventos do dia e devolve os números já consolidados.

        Quem escreve o texto é quem consome: a mensagem do WhatsApp, a tela e o
        PDF partem daqui, então não há como um dizer um número e outro dizer
        outro.
        """
        # O dia é o de Brasília (contado em UTC, o que saía entre 21h e
        # meia-noite entrava no resumo do dia seguinte), e sem teto de linhas.
        logs = self.log_repo.cobrancas_do_dia(vendedor_id, dia)
        respostas = self.resposta_repo.do_dia(vendedor_id, dia)
        pagamentos = self.parcela_repo.pagas_no_dia(vendedor_id, dia)
        detalhes = respostas_detalhadas(self.resposta_repo.do_dia_com_cliente(vendedor_id, dia))
        return replace(consolidar(dia, logs, respostas, pagamentos), detalhes=tuple(detalhes))

    def montar_resumo(self, vendedor_id: uuid.UUID, dia: date) -> str | None:
        """Texto do resumo para o WhatsApp. Retorna None se o dia não teve
        atividade (RN-R02: dia parado não gera envio)."""
        r = self.dados_do_resumo(vendedor_id, dia)
        if not r.houve_atividade:
            return None

        linhas = [
            f"*Resumo do dia {dia.strftime('%d/%m/%Y')}*",
            "",
            f"📤 Cobranças enviadas: {r.cobrancas_enviadas}",
            f"✅ Pagamentos confirmados: {r.pagamentos}",
            f"💰 Valor recebido: {formatar_dinheiro(r.valor_recebido)}",
            "",
            "*Respostas recebidas*",
        ]
        for chave, rotulo in ROTULO_OPCAO.items():
            linhas.append(f"• {rotulo}: {r.respostas.get(chave, 0)}")
        linhas.append("")
        linhas.append(f"🔕 Clientes sem resposta: {r.sem_resposta}")
        if r.cobrancas_falharam:
            linhas.append(f"⚠️ Mensagens não entregues: {r.cobrancas_falharam}")
        return "\n".join(linhas)


    def enviar_resumo(
        self, vendedor_id: uuid.UUID, numero_vendedor: str, dia: date
    ) -> CobrancaLog | None:
        """Envia o resumo diário ao WhatsApp do vendedor (UC10).

        Um por dia: se o resumo deste dia já saiu, não manda de novo, mesmo que
        o agendador passe outra vez dentro da janela do horário configurado.
        """
        if self.log_repo.resumo_enviado_no_dia(vendedor_id, dia):
            return None
        texto = self.montar_resumo(vendedor_id, dia)
        if texto is None or not numero_vendedor:
            return None
        resultado = self.whatsapp.enviar_mensagem(numero_vendedor, texto)
        return self.log_repo.registrar(
            CobrancaLog(
                vendedor_id=vendedor_id,
                cliente_id=None,  # o resumo vai para o vendedor, não para um cliente
                parcela_id=None,
                tipo="resumo",
                conteudo=texto,
                status="enviado" if resultado.sucesso else "pendente",
                detalhe=resultado.detalhe or None,
                enviado_em=agora_utc() if resultado.sucesso else None,
            )
        )

    def enviar_resumo_por_email(
        self, vendedor_id: uuid.UUID, email: str, dia: date, nome_vendedor: str
    ) -> CobrancaLog | None:
        """Envia o resumo do dia por e-mail, com o PDF do dia em anexo (UC10).

        Mesmas regras do WhatsApp: dia parado não gera envio (RN-R02) e sai um
        por dia. O controle de "um por dia" é por canal: no canal "ambos" o
        e-mail não cala o WhatsApp, nem o contrário.
        Ver docs/especificacoes/resumo-por-email.md.
        """
        from app.modules.relatorios.pdf import gerar_pdf, montar_html_resumo

        if not email or self.log_repo.resumo_enviado_no_dia(vendedor_id, dia, tipo="resumo_email"):
            return None
        texto = self.montar_resumo(vendedor_id, dia)
        if texto is None:
            return None
        # O negrito do WhatsApp é feito com asteriscos; no e-mail eles aparecem.
        texto = texto.replace("*", "")
        dados = self.dados_do_resumo(vendedor_id, dia)
        # O e-mail é completo: além dos números, cada resposta com quem, de
        # qual número, a que horas e o quê (o mesmo que o PDF lista).
        texto = texto + "\n\n" + "\n".join(texto_das_respostas(dados.detalhes))
        pdf = gerar_pdf(montar_html_resumo(dados, ROTULO_OPCAO, nome_vendedor))
        resultado = self.correio.enviar(
            email,
            f"Resumo do dia {dia.strftime('%d/%m/%Y')} no TáEmDia",
            texto + "\n\nO resumo completo vai no PDF em anexo.\n",
            anexos=[Anexo(nome=f"resumo-{dia.isoformat()}.pdf", conteudo=pdf)],
        )
        return self.log_repo.registrar(
            CobrancaLog(
                vendedor_id=vendedor_id,
                cliente_id=None,
                parcela_id=None,
                tipo="resumo_email",
                conteudo=texto,
                status="enviado" if resultado.sucesso else "pendente",
                detalhe=resultado.detalhe or None,
                enviado_em=agora_utc() if resultado.sucesso else None,
            )
        )
