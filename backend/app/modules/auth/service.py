"""Regras de autenticação: cria ou recupera o vendedor e emite o JWT (RF01/RF02)."""
from app.core.security import criar_access_token
from app.modules.assinatura.repository import AssinaturaRepository
from app.modules.assinatura.service import AssinaturaService
from app.modules.auth.repository import VendedorRepository
from app.modules.conta.repository import ContaRepository
from app.modules.conta.service import ContaService
from app.modules.vendedores.models import Vendedor


class AuthService:
    def __init__(self, repo: VendedorRepository):
        self.repo = repo
        #: O último login desfez uma exclusão? A tela avisa a pessoa.
        self.reativou = False

    def login_ou_cadastro(
        self, email: str, nome: str, foto_url: str | None = None
    ) -> tuple[Vendedor, str]:
        """Na primeira autenticação cria o vendedor; nas seguintes recupera. Retorna
        o vendedor e um JWT recém-emitido.

        A foto acompanha o Google a cada login: trocou lá, troca aqui; tirou lá,
        some aqui. A tela mostra a conta como ela é hoje, e guardar a foto antiga
        faria o sistema exibir algo que não existe mais.
        """
        conta = ContaService(ContaRepository(self.repo.db))
        self.reativou = False
        vendedor = self.repo.buscar_por_email(email)
        if vendedor is not None:
            # Conta excluída: no prazo volta como estava; fora dele é apagada
            # agora e a pessoa recomeça do zero (RN-E01, RN-E02).
            resultado = conta.ao_entrar(vendedor)
            self.reativou = resultado == "reativada"
            if resultado == "apagada":
                vendedor = None
        if vendedor is None:
            vendedor = self.repo.criar(email=email, nome=nome, foto_url=foto_url)
            # Conta nova começa com os dias de teste (RN-A01), mas só uma vez
            # por e-mail: apagar a conta não devolve o teste (RN-E03). Sem
            # teste, a conta nasce vencida e precisa pagar para gravar.
            if conta.reservar_teste(email):
                AssinaturaService(AssinaturaRepository(self.repo.db)).iniciar_teste(vendedor.id)
        elif vendedor.foto_url != foto_url:
            vendedor.foto_url = foto_url
            self.repo.salvar()
        token = criar_access_token(vendedor.id)
        return vendedor, token
