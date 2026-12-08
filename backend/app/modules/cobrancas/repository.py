"""Acesso ao banco do log de cobranças e das respostas dos devedores."""
import uuid
from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.clientes.models import Cliente
from app.modules.cobrancas.models import TIPOS_DE_RESUMO, CobrancaLog, RespostaDevedor
from app.modules.cobrancas.regras import janela_utc_do_dia
from app.modules.vendas.models import Parcela, Venda


class CobrancaLogRepository:
    def __init__(self, db: Session):
        self.db = db

    def registrar(self, log: CobrancaLog) -> CobrancaLog:
        self.db.add(log)
        self.db.commit()
        self.db.refresh(log)
        return log

    def salvar(self) -> None:
        self.db.commit()

    def contar_do_dia(self, vendedor_id: uuid.UUID, cliente_id: uuid.UUID, dia: date) -> int:
        """Quantas mensagens automáticas já foram enviadas hoje para este cliente (RN10)."""
        # Dia de Brasília convertido para UTC: criado_em é gravado em UTC.
        inicio, fim = janela_utc_do_dia(dia)
        stmt = (
            select(func.count(CobrancaLog.id))
            .where(
                CobrancaLog.vendedor_id == vendedor_id,
                CobrancaLog.cliente_id == cliente_id,
                CobrancaLog.status == "enviado",
                CobrancaLog.tipo.notin_(TIPOS_DE_RESUMO),
                CobrancaLog.criado_em >= inicio,
                CobrancaLog.criado_em < fim,
            )
        )
        return self.db.scalar(stmt) or 0

    def listar(
        self, vendedor_id: uuid.UUID, desde: date | None = None, limite: int = 200
    ) -> list[tuple[CobrancaLog, str]]:
        """Log com o nome do cliente, mais recentes primeiro."""
        stmt = (
            select(CobrancaLog, Cliente.nome)
            .outerjoin(Cliente, CobrancaLog.cliente_id == Cliente.id)
            .where(CobrancaLog.vendedor_id == vendedor_id)
            .order_by(CobrancaLog.criado_em.desc())
            .limit(limite)
        )
        if desde is not None:
            # Meia-noite de Brasília, em UTC (criado_em é gravado em UTC).
            stmt = stmt.where(CobrancaLog.criado_em >= janela_utc_do_dia(desde)[0])
        return [(linha[0], linha[1] or "Você") for linha in self.db.execute(stmt)]

    def cobrancas_do_dia(self, vendedor_id: uuid.UUID, dia: date) -> list[CobrancaLog]:
        """As cobranças registradas no dia de Brasília, sem os resumos (UC10).

        Consulta própria, e não a lista da tela: aquela traz no máximo 200
        registros, e um dia movimentado teria o resumo contado pela metade.
        """
        inicio, fim = janela_utc_do_dia(dia)
        stmt = select(CobrancaLog).where(
            CobrancaLog.vendedor_id == vendedor_id,
            CobrancaLog.tipo.notin_(TIPOS_DE_RESUMO),
            CobrancaLog.criado_em >= inicio,
            CobrancaLog.criado_em < fim,
        )
        return list(self.db.scalars(stmt))

    def resumo_enviado_no_dia(self, vendedor_id: uuid.UUID, dia: date, tipo: str = "resumo") -> bool:
        """Já saiu um resumo para este vendedor neste dia de Brasília?

        É o registro do envio que garante "um resumo por dia", e não o relógio:
        uma rodada atrasada do agendador e a rodada seguinte podem cair as duas
        na janela do horário configurado (apontamento da revisão da N1).
        Conta só o enviado: o que falhou pode sair na rodada seguinte.

        `tipo` separa os canais ("resumo" no WhatsApp, "resumo_email" no
        e-mail): no canal "ambos", um envio não pode calar o outro.
        """
        inicio, fim = janela_utc_do_dia(dia)
        stmt = select(func.count(CobrancaLog.id)).where(
            CobrancaLog.vendedor_id == vendedor_id,
            CobrancaLog.tipo == tipo,
            CobrancaLog.status == "enviado",
            CobrancaLog.criado_em >= inicio,
            CobrancaLog.criado_em < fim,
        )
        return (self.db.scalar(stmt) or 0) > 0

    def parcelas_cobradas_no_dia(self, vendedor_id: uuid.UUID, dia: date) -> set[uuid.UUID]:
        """Parcelas que já têm cobrança registrada no dia, enviada ou na fila.

        A varredura roda de hora em hora. Sem esta consulta, a mesma parcela
        era cobrada de novo a cada rodada, e o único freio era o limite de 3
        mensagens por dia (RN10), que é teto e não meta.

        Conta também a que está na fila ("pendente"): ela já é a cobrança do
        dia, e quem a entrega é o reenvio (FE01). Se a varredura criasse outra
        a cada hora com o WhatsApp fora do ar, a fila se encheria de cópias.
        """
        inicio, fim = janela_utc_do_dia(dia)
        stmt = select(CobrancaLog.parcela_id).where(
            CobrancaLog.vendedor_id == vendedor_id,
            CobrancaLog.parcela_id.is_not(None),
            CobrancaLog.status.in_(("enviado", "pendente")),
            CobrancaLog.criado_em >= inicio,
            CobrancaLog.criado_em < fim,
        )
        return set(self.db.scalars(stmt))

    def pendentes_de_reenvio(
        self, vendedor_id: uuid.UUID, limite: int = 50
    ) -> list[tuple[CobrancaLog, Cliente | None, Parcela | None, Venda | None]]:
        """Mensagens de cobrança que ficaram na fila por falha de conexão (FE01).

        Vem com o cliente, a parcela e a venda, porque o reenvio precisa saber
        se a cobrança ainda faz sentido: a parcela pode ter sido paga, e o
        cliente pode ter trocado de número, enquanto a mensagem esperava.

        O resumo diário fica de fora: ele não tem cliente nem parcela, e tem
        horário próprio.
        """
        stmt = (
            select(CobrancaLog, Cliente, Parcela, Venda)
            .outerjoin(Cliente, CobrancaLog.cliente_id == Cliente.id)
            .outerjoin(Parcela, CobrancaLog.parcela_id == Parcela.id)
            .outerjoin(Venda, Parcela.venda_id == Venda.id)
            .where(
                CobrancaLog.vendedor_id == vendedor_id,
                CobrancaLog.status == "pendente",
                CobrancaLog.tipo.notin_(TIPOS_DE_RESUMO),
            )
            .order_by(CobrancaLog.criado_em)
            .limit(limite)
        )
        return [(l[0], l[1], l[2], l[3]) for l in self.db.execute(stmt)]


class RespostaRepository:
    def __init__(self, db: Session):
        self.db = db

    def registrar(self, resposta: RespostaDevedor) -> RespostaDevedor:
        self.db.add(resposta)
        self.db.commit()
        self.db.refresh(resposta)
        return resposta

    def ja_registrada(self, parcela_id: uuid.UUID, opcao: str) -> bool:
        """Evita processar a mesma opção duas vezes para a mesma parcela (RN12/FE04)."""
        stmt = select(func.count(RespostaDevedor.id)).where(
            RespostaDevedor.parcela_id == parcela_id,
            RespostaDevedor.opcao == opcao,
        )
        return (self.db.scalar(stmt) or 0) > 0

    def do_dia(self, vendedor_id: uuid.UUID, dia: date) -> list[RespostaDevedor]:
        # Dia de Brasília convertido para UTC: recebido_em é gravado em UTC.
        # Pelo dia em UTC, a resposta das 21h à meia-noite caía no dia seguinte.
        inicio, fim = janela_utc_do_dia(dia)
        stmt = select(RespostaDevedor).where(
            RespostaDevedor.vendedor_id == vendedor_id,
            RespostaDevedor.recebido_em >= inicio,
            RespostaDevedor.recebido_em < fim,
        )
        return list(self.db.scalars(stmt))

    def do_dia_com_cliente(self, vendedor_id: uuid.UUID, dia: date) -> list[tuple]:
        """(nome, whatsapp, recebido_em, opção) de cada resposta do dia, para o
        PDF do resumo. Mesma janela de Brasília de `do_dia`."""
        inicio, fim = janela_utc_do_dia(dia)
        stmt = (
            select(Cliente.nome, Cliente.whatsapp_numero,
                   RespostaDevedor.recebido_em, RespostaDevedor.opcao)
            .join(Cliente, RespostaDevedor.cliente_id == Cliente.id)
            .where(
                RespostaDevedor.vendedor_id == vendedor_id,
                Cliente.vendedor_id == vendedor_id,
                RespostaDevedor.recebido_em >= inicio,
                RespostaDevedor.recebido_em < fim,
            )
        )
        return [tuple(l) for l in self.db.execute(stmt)]


class CobrancaParcelaRepository:
    """Consultas de parcelas usadas pelo motor de cobrança."""

    def __init__(self, db: Session):
        self.db = db

    def elegiveis(
        self, vendedor_id: uuid.UUID, hoje: date, ate: date
    ) -> list[tuple[Parcela, Venda, Cliente]]:
        """Parcelas em aberto de vendas ativas que vencem até 'ate' (inclui atrasadas),
        de clientes ativos e com envio automático habilitado.

        Fica de fora a parcela "aguardando confirmação": o cliente respondeu
        que já pagou (RN12), e o próximo passo é a vendedora conferir, não uma
        nova cobrança. Cobrar quem disse que pagou é o constrangimento que os
        Termos de Uso pedem para evitar.

        O filtro por vendedora fica na consulta (RNF07), e não num "if" depois
        de trazer as parcelas de todas as contas.
        """
        stmt = (
            select(Parcela, Venda, Cliente)
            .join(Venda, Parcela.venda_id == Venda.id)
            .join(Cliente, Venda.cliente_id == Cliente.id)
            .where(
                Venda.vendedor_id == vendedor_id,
                Venda.status == "ativa",
                Cliente.ativo.is_(True),
                Cliente.envio_auto_ativo.is_(True),
                Parcela.data_pagamento.is_(None),
                Parcela.aguardando_confirmacao.is_(False),
                Parcela.data_vencimento <= ate,
            )
            .order_by(Parcela.data_vencimento)
        )
        return [(l[0], l[1], l[2]) for l in self.db.execute(stmt)]

    def por_id(self, vendedor_id: uuid.UUID, parcela_id: uuid.UUID) -> tuple[Parcela, Venda, Cliente] | None:
        stmt = (
            select(Parcela, Venda, Cliente)
            .join(Venda, Parcela.venda_id == Venda.id)
            .join(Cliente, Venda.cliente_id == Cliente.id)
            .where(Parcela.id == parcela_id, Venda.vendedor_id == vendedor_id)
        )
        linha = self.db.execute(stmt).first()
        return (linha[0], linha[1], linha[2]) if linha else None

    def aberta_mais_antiga_por_numero(
        self, vendedor_id: uuid.UUID, numeros: list[str]
    ) -> tuple[Parcela, Venda, Cliente] | None:
        """Localiza o devedor pelo número e devolve a parcela em aberto mais antiga (RN14).

        Só na carteira do vendedor dono do WhatsApp que recebeu a resposta
        (RNF07). Sem esse filtro, quem compra de duas vendedoras e responde "1"
        marcaria a parcela da outra. `numeros` traz as formas do mesmo celular
        (com e sem o nono dígito).
        """
        stmt = (
            select(Parcela, Venda, Cliente)
            .join(Venda, Parcela.venda_id == Venda.id)
            .join(Cliente, Venda.cliente_id == Cliente.id)
            .where(
                Venda.vendedor_id == vendedor_id,
                Cliente.whatsapp_numero.in_(numeros),
                Cliente.ativo.is_(True),
                Venda.status == "ativa",
                Parcela.data_pagamento.is_(None),
            )
            .order_by(Parcela.data_vencimento)
            .limit(1)
        )
        linha = self.db.execute(stmt).first()
        return (linha[0], linha[1], linha[2]) if linha else None

    def pagas_no_dia(self, vendedor_id: uuid.UUID, dia: date) -> list[Parcela]:
        """Parcelas cujo pagamento foi confirmado no dia (para o resumo diário)."""
        stmt = (
            select(Parcela)
            .join(Venda, Parcela.venda_id == Venda.id)
            .where(Venda.vendedor_id == vendedor_id, Parcela.data_pagamento == dia)
        )
        return list(self.db.scalars(stmt))

    def salvar(self) -> None:
        self.db.commit()
