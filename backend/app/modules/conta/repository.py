"""Acesso ao banco para a exclusão de conta. Única camada que toca o banco."""
import uuid
from datetime import date, datetime

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.modules.assinatura.models import Assinatura, PagamentoAssinatura
from app.modules.clientes.models import Cliente
from app.modules.cobrancas.models import CobrancaLog, RespostaDevedor
from app.modules.conta.models import EmailComTeste
from app.modules.templates.models import TemplateMensagem
from app.modules.vendas.models import Parcela, Venda
from app.modules.vendedores.models import Configuracao, Vendedor


class ContaRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def vendedor(self, vendedor_id: uuid.UUID) -> Vendedor | None:
        return self.db.get(Vendedor, vendedor_id)

    def assinatura_valida_ate(self, vendedor_id: uuid.UUID) -> date | None:
        return self.db.scalar(
            select(Assinatura.valido_ate).where(Assinatura.vendedor_id == vendedor_id)
        )

    def marcar_excluida(self, vendedor: Vendedor, quando: datetime | None) -> None:
        vendedor.excluida_em = quando
        self.db.commit()

    def excluidas(self) -> list[Vendedor]:
        return list(self.db.scalars(select(Vendedor).where(Vendedor.excluida_em.is_not(None))))

    def apagar_tudo(self, vendedor_id: uuid.UUID) -> list[str]:
        """Apaga a conta e tudo que é dela (RN-E02). Devolve os caminhos dos
        comprovantes, para o serviço tirar os arquivos do disco.

        A ordem segue as chaves estrangeiras: primeiro quem aponta, depois
        quem é apontado.
        """
        caminhos = list(self.db.scalars(
            select(PagamentoAssinatura.arquivo_caminho)
            .where(PagamentoAssinatura.vendedor_id == vendedor_id)
        ))
        vendas = select(Venda.id).where(Venda.vendedor_id == vendedor_id)
        for comando in (
            delete(RespostaDevedor).where(RespostaDevedor.vendedor_id == vendedor_id),
            delete(CobrancaLog).where(CobrancaLog.vendedor_id == vendedor_id),
            delete(Parcela).where(Parcela.venda_id.in_(vendas)),
            delete(Venda).where(Venda.vendedor_id == vendedor_id),
            delete(Cliente).where(Cliente.vendedor_id == vendedor_id),
            delete(TemplateMensagem).where(TemplateMensagem.vendedor_id == vendedor_id),
            delete(Configuracao).where(Configuracao.vendedor_id == vendedor_id),
            delete(PagamentoAssinatura).where(PagamentoAssinatura.vendedor_id == vendedor_id),
            delete(Assinatura).where(Assinatura.vendedor_id == vendedor_id),
            delete(Vendedor).where(Vendedor.id == vendedor_id),
        ):
            self.db.execute(comando, execution_options={"synchronize_session": False})
        self.db.commit()
        self.db.expire_all()
        return caminhos

    # --- dias de teste (RN-E03) ---------------------------------------------

    def teste_ja_usado(self, impressao: str) -> bool:
        return self.db.get(EmailComTeste, impressao) is not None

    def registrar_teste(self, impressao: str) -> None:
        self.db.add(EmailComTeste(impressao=impressao))
        self.db.commit()
