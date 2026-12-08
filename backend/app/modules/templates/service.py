"""Regras de negócio dos templates de mensagem.

Variáveis dinâmicas suportadas nos templates:
  {nome_cliente}  {valor_parcela}  {data_vencimento}  {dias_atraso}
"""
import re
import uuid

from app.modules.templates.models import TemplateMensagem
from app.modules.templates.repository import TemplateRepository
from app.modules.templates.schemas import TemplateCreate, TemplateUpdate

VARIAVEIS = ["nome_cliente", "valor_parcela", "data_vencimento", "dias_atraso"]

# Templates padrão pré-configurados, criados na primeira vez que o vendedor acessa.
TEMPLATES_PADRAO = {
    "lembrete": {
        "titulo": "Lembrete de vencimento",
        "corpo": (
            "Oi, {nome_cliente}! Tudo bem? 😊 Só para lembrar que a sua parcela de "
            "{valor_parcela} vence dia {data_vencimento}."
        ),
    },
    "vencimento": {
        "titulo": "Vence hoje",
        "corpo": (
            "Oi, {nome_cliente}! A sua parcela de {valor_parcela} vence hoje. "
            "Agradeço a preferência!"
        ),
    },
    "atraso": {
        "titulo": "Parcela em atraso",
        "corpo": (
            "Oi, {nome_cliente}! A parcela de {valor_parcela}, que venceu dia "
            "{data_vencimento}, ficou em aberto. Conseguimos acertar?"
        ),
    },
}

# Dados de exemplo para a pré-visualização.
EXEMPLO = {
    "nome_cliente": "Maria Silva",
    "valor_parcela": "R$ 100,00",
    "data_vencimento": "10/08/2026",
    "dias_atraso": "3",
}


_VARIAVEL = re.compile(r"\{(\w+)\}")


def renderizar(corpo: str, contexto: dict) -> str:
    """Substitui as variáveis {chave} pelos valores do contexto. Variáveis
    desconhecidas são mantidas como estão (não quebra).

    Uma passada só pelo texto: o que entra no lugar de uma variável não é lido
    de novo. Trocando uma por vez, um cliente cadastrado como "{valor_parcela}"
    teria o próprio nome substituído pelo valor.
    """
    def trocar(achado: re.Match) -> str:
        chave = achado.group(1)
        if chave in VARIAVEIS and chave in contexto:
            return str(contexto[chave])
        return achado.group(0)

    return _VARIAVEL.sub(trocar, corpo)


#: Textos próprios por tipo. Mais que isso vira lista que ninguém percorre.
MODELOS_POR_TIPO = 9


class LimiteDeModelosError(Exception):
    pass


class TemplateProtegidoError(Exception):
    """Padrão ou em uso: não pode ser excluído."""


class TemplateNaoEncontradoError(Exception):
    pass


class TemplateService:
    def __init__(self, repo: TemplateRepository):
        self.repo = repo

    def listar(self, vendedor_id: uuid.UUID) -> list[TemplateMensagem]:
        templates = self.repo.listar(vendedor_id)
        if not templates:
            templates = self._criar_padroes(vendedor_id)
        return templates

    def _criar_padroes(self, vendedor_id: uuid.UUID) -> list[TemplateMensagem]:
        novos = [
            TemplateMensagem(
                vendedor_id=vendedor_id, tipo=tipo,
                titulo=dados["titulo"], corpo=dados["corpo"], is_padrao=True,
            )
            for tipo, dados in TEMPLATES_PADRAO.items()
        ]
        self.repo.criar_varios(novos)
        return self.repo.listar(vendedor_id)

    def editar(self, vendedor_id: uuid.UUID, template_id: uuid.UUID, dados: TemplateUpdate) -> TemplateMensagem:
        template = self._meu(vendedor_id, template_id)
        for campo, valor in dados.model_dump(exclude_unset=True).items():
            # Nenhum campo da mensagem aceita vazio no banco: um "null"
            # derrubava a API.
            if valor is None:
                continue
            if campo == "ativo":
                # A chave é do tipo, não do texto: desligar o lembrete
                # desliga o lembrete, qualquer que seja o texto em uso.
                for t in self.repo.do_tipo(vendedor_id, template.tipo):
                    t.ativo = valor
                continue
            setattr(template, campo, valor)
        self.repo.salvar()
        return template

    # --- modelos da vendedora (RF21) -----------------------------------------

    def criar(self, vendedor_id: uuid.UUID, dados: TemplateCreate) -> TemplateMensagem:
        """Texto novo para um tipo. Com `usar`, passa a ser o que a cobrança manda."""
        self.listar(vendedor_id)  # garante os padrão: o tipo sempre tem um em uso
        if self.repo.contar_proprios(vendedor_id, dados.tipo) >= MODELOS_POR_TIPO:
            raise LimiteDeModelosError()
        atual = self.repo.buscar_por_tipo(vendedor_id, dados.tipo)
        novo = TemplateMensagem(
            vendedor_id=vendedor_id, tipo=dados.tipo, titulo=dados.titulo,
            corpo=dados.corpo, is_padrao=False, em_uso=False,
            ativo=atual.ativo if atual else True,
        )
        self.repo.adicionar(novo)
        if dados.usar:
            self._colocar_em_uso(vendedor_id, novo)
        self.repo.salvar()
        return novo

    def usar(self, vendedor_id: uuid.UUID, template_id: uuid.UUID) -> TemplateMensagem:
        template = self._meu(vendedor_id, template_id)
        self._colocar_em_uso(vendedor_id, template)
        self.repo.salvar()
        return template

    def excluir(self, vendedor_id: uuid.UUID, template_id: uuid.UUID) -> None:
        """Só textos da vendedora e fora de uso: o tipo nunca fica sem texto, e
        os padrão ficam sempre à mão para voltar a eles."""
        template = self._meu(vendedor_id, template_id)
        if template.is_padrao or template.em_uso:
            raise TemplateProtegidoError()
        self.repo.excluir(template)

    def _colocar_em_uso(self, vendedor_id: uuid.UUID, template: TemplateMensagem) -> None:
        # Primeiro tira o antigo de uso e grava: o banco só aceita um em uso
        # por tipo, e trocar os dois de uma vez esbarraria nessa regra.
        for t in self.repo.do_tipo(vendedor_id, template.tipo):
            if t.id != template.id and t.em_uso:
                t.em_uso = False
        self.repo.db.flush()
        template.em_uso = True

    def _meu(self, vendedor_id: uuid.UUID, template_id: uuid.UUID) -> TemplateMensagem:
        template = self.repo.buscar_por_id(vendedor_id, template_id)
        if not template:
            raise TemplateNaoEncontradoError()
        return template

    def preview(self, corpo: str) -> str:
        return renderizar(corpo, EXEMPLO)
