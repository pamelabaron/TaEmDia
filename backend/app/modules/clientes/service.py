"""Service: regras de negócio dos clientes. Não conhece HTTP nem SQL diretamente."""
import uuid

from app.modules.clientes.models import Cliente
from app.modules.clientes.repository import ClienteRepository
from app.modules.clientes.schemas import ClienteCreate, ClienteUpdate


CAMPOS_QUE_PODEM_FICAR_VAZIOS = ("cpf", "endereco")


class WhatsappDuplicadoError(Exception):
    """Já existe um cliente com esse número nesta conta (RF05/RN04/RN05)."""


class ClienteNaoEncontradoError(Exception):
    """Cliente inexistente ou de outro vendedor."""


class ClienteService:
    def __init__(self, repo: ClienteRepository):
        self.repo = repo

    def listar(self, vendedor_id: uuid.UUID) -> list[Cliente]:
        return self.repo.listar(vendedor_id)

    def cadastrar(self, vendedor_id: uuid.UUID, dados: ClienteCreate) -> Cliente:
        existente = self.repo.buscar_por_whatsapp(vendedor_id, dados.whatsapp_numero)
        if existente is not None and existente.ativo:
            raise WhatsappDuplicadoError()
        if existente is not None:
            # Cliente removido antes (remover só desativa, para o histórico
            # ficar). Cadastrar de novo traz o mesmo cliente de volta, com os
            # dados de agora, em vez de recusar por um número "já usado" que a
            # vendedora não enxerga em lugar nenhum.
            existente.ativo = True
            existente.nome = dados.nome
            existente.cpf = dados.cpf
            existente.endereco = dados.endereco
            return self.repo.salvar(existente)
        cliente = Cliente(
            vendedor_id=vendedor_id,
            nome=dados.nome,
            whatsapp_numero=dados.whatsapp_numero,
            cpf=dados.cpf,
            endereco=dados.endereco,
        )
        return self.repo.criar(cliente)

    def editar(self, vendedor_id: uuid.UUID, cliente_id: uuid.UUID, dados: ClienteUpdate) -> Cliente:
        cliente = self.repo.buscar_por_id(vendedor_id, cliente_id)
        if not cliente or not cliente.ativo:
            raise ClienteNaoEncontradoError()
        for campo, valor in dados.model_dump(exclude_unset=True).items():
            # Só CPF e endereço podem ser apagados. Nome e as duas chaves não
            # aceitam vazio no banco: um "null" neles derrubava a API.
            if valor is None and campo not in CAMPOS_QUE_PODEM_FICAR_VAZIOS:
                continue
            setattr(cliente, campo, valor)
        return self.repo.salvar(cliente)

    def desativar(self, vendedor_id: uuid.UUID, cliente_id: uuid.UUID) -> None:
        """Soft delete: preserva o histórico (ver política de retenção do RFC)."""
        cliente = self.repo.buscar_por_id(vendedor_id, cliente_id)
        if not cliente:
            raise ClienteNaoEncontradoError()
        cliente.ativo = False
        self.repo.salvar(cliente)
