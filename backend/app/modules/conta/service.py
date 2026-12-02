"""Exclusão da própria conta, reativação e limpeza (RN-E01 a RN-E04).

Ver docs/especificacoes/exclusao-de-conta.md.
"""
import logging
import uuid
from datetime import date, datetime, timezone
from pathlib import Path

from app.core.config import settings
from app.core.relogio import agora_utc
from app.modules.cobrancas.regras import hoje_brasilia
from app.modules.conta import regras
from app.modules.conta.repository import ContaRepository
from app.modules.monitoramento.porteiro import bloqueios
from app.modules.vendedores.models import Vendedor

logger = logging.getLogger(__name__)


def _dia_de_brasilia(instante_utc: datetime) -> date:
    """O dia (de Brasília) de um instante gravado em UTC sem fuso."""
    return hoje_brasilia(instante_utc.replace(tzinfo=timezone.utc))


class ContaService:
    def __init__(self, repo: ContaRepository) -> None:
        self.repo = repo

    def guardada_ate(self, vendedor: Vendedor) -> date:
        """Último dia para voltar atrás. Derivado, nunca gravado (RN-E01)."""
        return regras.guardar_ate(
            _dia_de_brasilia(vendedor.excluida_em),
            self.repo.assinatura_valida_ate(vendedor.id),
        )

    def excluir(self, vendedor_id: uuid.UUID, confirmacao: str, eh_admin) -> date:
        """Marca a conta como excluída e devolve até quando ela fica guardada.

        `confirmacao` é o e-mail digitado pela pessoa: excluir é sério demais
        para um clique só. `eh_admin(vendedor_id)` protege a administração,
        sem a qual ninguém confere os comprovantes.
        """
        vendedor = self.repo.vendedor(vendedor_id)
        if vendedor is None:
            raise ContaNaoEncontrada()
        if eh_admin(vendedor_id):
            raise ContaDaAdministracao()
        if confirmacao.strip().lower() != (vendedor.google_email or "").lower():
            raise ConfirmacaoNaoConfere()
        agora = agora_utc()
        self.repo.marcar_excluida(vendedor, agora)
        # A sessão aberta cai já neste processo; o outro descobre em até 1 min.
        bloqueios.excluidas[vendedor_id] = agora
        return self.guardada_ate(vendedor)

    def ao_entrar(self, vendedor: Vendedor, hoje: date | None = None) -> str | None:
        """Chamado no login de uma conta que existe. Devolve:

        - ``"reativada"``: estava excluída e ainda no prazo, volta como estava;
        - ``"apagada"``: estava excluída e o prazo passou, foi apagada agora
          (a limpeza da madrugada ainda não tinha passado);
        - ``None``: conta em uso, nada a fazer.
        """
        if vendedor.excluida_em is None:
            return None
        hoje = hoje or hoje_brasilia()
        if regras.pode_reativar(self.guardada_ate(vendedor), hoje):
            self.repo.marcar_excluida(vendedor, None)
            bloqueios.excluidas.pop(vendedor.id, None)
            return "reativada"
        self._apagar(vendedor.id)
        return "apagada"

    def apagar_vencidas(self, hoje: date | None = None) -> int:
        """Apaga de vez as contas cujo prazo passou (RN-E02). Roda de madrugada."""
        hoje = hoje or hoje_brasilia()
        apagadas = 0
        for vendedor in self.repo.excluidas():
            if not regras.pode_reativar(self.guardada_ate(vendedor), hoje):
                self._apagar(vendedor.id)
                apagadas += 1
        return apagadas

    def _apagar(self, vendedor_id: uuid.UUID) -> None:
        caminhos = self.repo.apagar_tudo(vendedor_id)
        bloqueios.excluidas.pop(vendedor_id, None)
        _apagar_arquivos(caminhos)
        _desligar_whatsapp(vendedor_id)

    # --- dias de teste (RN-E03) ---------------------------------------------

    def reservar_teste(self, email: str) -> bool:
        """O e-mail ainda tem direito aos dias de teste? Se tiver, marca como
        usado na mesma hora e devolve True. Vale uma vez por e-mail, para sempre."""
        impressao = regras.impressao_do_email(email)
        if self.repo.teste_ja_usado(impressao):
            return False
        self.repo.registrar_teste(impressao)
        return True


def _apagar_arquivos(caminhos: list[str]) -> None:
    """Tira os comprovantes do disco. Só apaga dentro da pasta de uploads:
    caminho gravado no banco nunca vira licença para apagar outro arquivo."""
    pasta = Path(settings.UPLOADS_DIR).resolve()
    for caminho in caminhos:
        arquivo = Path(caminho).resolve()
        if arquivo.is_relative_to(pasta):
            arquivo.unlink(missing_ok=True)


def _desligar_whatsapp(vendedor_id: uuid.UUID) -> None:
    """Desconecta o número da conta apagada. Falha aqui não impede a limpeza."""
    from app.modules.whatsapp.client import get_whatsapp_client

    try:
        get_whatsapp_client(vendedor_id).desconectar()
    except Exception:
        logger.exception("Não deu para desconectar o WhatsApp da conta apagada %s", vendedor_id)


class ContaNaoEncontrada(Exception):
    pass


class ContaDaAdministracao(Exception):
    """A administração não exclui a própria conta pela tela."""


class ConfirmacaoNaoConfere(Exception):
    """O e-mail digitado não é o da conta."""
