"""Endpoints de autenticação via Google OAuth 2.0 (UC01)."""
import hmac
import secrets
import uuid

import httpx
from fastapi import APIRouter, Cookie, Depends, HTTPException, status
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.modules.auth.deps import get_current_vendedor_id
from app.modules.auth.google_client import montar_url_de_login, trocar_codigo_por_usuario
from app.modules.auth.repository import VendedorRepository
from app.modules.auth.schemas import ExcluirContaIn, ExcluirContaOut, VendedorOut
from app.modules.assinatura.deps import eh_administrador
from app.modules.conta.repository import ContaRepository
from app.modules.conta.service import (
    ConfirmacaoNaoConfere,
    ContaDaAdministracao,
    ContaNaoEncontrada,
    ContaService,
)
from app.modules.auth.service import AuthService
from app.modules.vendedores.models import Vendedor

router = APIRouter(prefix="/auth", tags=["auth"])


#: Cookie que guarda o `state` enquanto a pessoa está na tela do Google.
COOKIE_STATE = "taemdia_login_state"
#: Tempo para concluir o login no Google, em segundos.
VALIDADE_STATE = 600


@router.get("/google/login")
def login_google():
    """Redireciona o vendedor para a tela de autorização do Google.

    Gera um `state` aleatório, manda no endereço e guarda num cookie. No
    retorno os dois precisam bater: é a prova de que o retorno pertence ao
    login que este navegador começou (proteção contra "login CSRF").
    """
    state = secrets.token_urlsafe(32)
    resposta = RedirectResponse(montar_url_de_login(state))
    resposta.set_cookie(
        COOKIE_STATE, state, max_age=VALIDADE_STATE, path="/auth/google",
        httponly=True, samesite="lax", secure=settings.em_producao,
    )
    return resposta


@router.get("/google/callback")
async def callback_google(
    code: str,
    state: str | None = None,
    state_do_cookie: str | None = Cookie(default=None, alias=COOKIE_STATE),
    db: Session = Depends(get_db),
):
    """Recebe o retorno do Google, cria/recupera o vendedor, emite o JWT e
    redireciona de volta ao frontend com o token."""
    # Confere antes de falar com o Google: retorno sem o state deste navegador
    # é link montado por outra pessoa, ou login que demorou demais.
    if not state or not state_do_cookie or not hmac.compare_digest(state, state_do_cookie):
        recusa = JSONResponse(
            status_code=status.HTTP_400_BAD_REQUEST,
            content={"detail": "Não deu para confirmar o login. Comece de novo pela página de entrada."},
        )
        recusa.delete_cookie(COOKIE_STATE, path="/auth/google")
        return recusa

    try:
        userinfo = await trocar_codigo_por_usuario(code)
    except httpx.HTTPError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Falha ao autenticar com o Google. Tente novamente.",
        )

    email = userinfo.get("email")
    nome = userinfo.get("name") or email
    foto_url = userinfo.get("picture")
    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Conta Google sem e-mail disponível.",
        )

    service = AuthService(VendedorRepository(db))
    _, token = service.login_ou_cadastro(email=email, nome=nome, foto_url=foto_url)
    # O token vai no "fragmento" da URL (#), que não é enviado a servidores. O
    # Angular lê e guarda localmente. Quem desfez uma exclusão ganha um aviso.
    extra = "&reativada=1" if service.reativou else ""
    resposta = RedirectResponse(f"{settings.endereco_do_site}/auth/callback#token={token}{extra}")
    # O state vale uma vez só.
    resposta.delete_cookie(COOKIE_STATE, path="/auth/google")
    return resposta


@router.get("/me", response_model=VendedorOut)
def dados_do_vendedor_logado(
    vendedor_id: uuid.UUID = Depends(get_current_vendedor_id),
    db: Session = Depends(get_db),
):
    """Retorna os dados do vendedor autenticado (útil para o frontend)."""
    vendedor = db.get(Vendedor, vendedor_id)
    if vendedor is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vendedor não encontrado.")
    saida = VendedorOut.model_validate(vendedor)
    saida.administrador = (vendedor.google_email or "").lower() in settings.administradores
    return saida


@router.delete("/me", response_model=ExcluirContaOut)
def excluir_minha_conta(
    dados: ExcluirContaIn,
    vendedor_id: uuid.UUID = Depends(get_current_vendedor_id),
    db: Session = Depends(get_db),
):
    """A própria pessoa exclui a conta (RN-E01).

    Não passa pela trava da assinatura: quem deixou vencer também tem o direito
    de ir embora. A conta fica guardada até `guardada_ate`; entrar de novo
    nesse prazo desfaz tudo.
    """
    service = ContaService(ContaRepository(db))
    try:
        guardada_ate = service.excluir(
            vendedor_id, dados.confirmacao, eh_admin=lambda vid: eh_administrador(db, vid)
        )
    except ContaNaoEncontrada:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conta não encontrada.")
    except ContaDaAdministracao:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Conta da administração não pode ser excluída por aqui.",
        )
    except ConfirmacaoNaoConfere:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "O e-mail digitado não é o desta conta. Confira e tente de novo.",
        )
    return ExcluirContaOut(guardada_ate=guardada_ate)
