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
from app.modules.auth.schemas import VendedorOut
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
    # Angular lê e guarda localmente.
    resposta = RedirectResponse(f"{settings.endereco_do_site}/auth/callback#token={token}")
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
