"""O login com Google confere o parâmetro `state` (UC01, RN01).

Sem ele, alguém podia montar um link de retorno do Google com o código da
própria conta e fazer a vítima abrir: ela entrava, sem perceber, na conta do
atacante, e cadastrava ali os clientes dela (o ataque se chama "login CSRF").

Com o `state`, o retorno só vale no navegador que começou o login: o valor vai
no endereço e num cookie, e os dois precisam bater.
"""
from urllib.parse import parse_qs, urlparse

import pytest


@pytest.fixture()
def google_falso(monkeypatch):
    """Troca a conversa com o Google por uma resposta pronta e conta as chamadas."""
    from app.modules.auth import router as auth_router

    chamadas = []

    async def usuario(code):
        chamadas.append(code)
        return {"email": "state@teste.local", "name": "Teste State"}

    monkeypatch.setattr(auth_router, "trocar_codigo_por_usuario", usuario)
    return chamadas


def _comecar_login(http) -> str:
    resp = http.get("/auth/google/login", follow_redirects=False)
    assert resp.status_code in (302, 307)
    return parse_qs(urlparse(resp.headers["location"]).query)["state"][0]


def test_o_login_manda_um_state_e_guarda_o_mesmo_no_cookie(cliente_http):
    resp = cliente_http.get("/auth/google/login", follow_redirects=False)
    state = parse_qs(urlparse(resp.headers["location"]).query)["state"][0]

    assert len(state) >= 32
    cookie = resp.headers["set-cookie"]
    assert state in cookie
    assert "HttpOnly" in cookie
    assert "samesite=lax" in cookie.lower()


def test_cada_login_tem_um_state_diferente(cliente_http):
    # Dois logins seguidos, cada um guardado à parte: comparar as duas chamadas
    # na mesma linha parece, para quem lê (e para o Sonar), comparar uma coisa
    # com ela mesma.
    primeiro = _comecar_login(cliente_http)
    segundo = _comecar_login(cliente_http)
    assert primeiro != segundo


def test_retorno_do_mesmo_navegador_entra(cliente_http, google_falso):
    state = _comecar_login(cliente_http)
    resp = cliente_http.get(f"/auth/google/callback?code=abc&state={state}", follow_redirects=False)
    assert resp.status_code in (302, 307)
    assert "/auth/callback#token=" in resp.headers["location"]
    assert google_falso == ["abc"]


def test_retorno_sem_state_e_recusado_antes_de_falar_com_o_google(cliente_http, google_falso):
    _comecar_login(cliente_http)
    resp = cliente_http.get("/auth/google/callback?code=abc", follow_redirects=False)
    assert resp.status_code == 400
    assert google_falso == []


def test_retorno_com_state_de_outro_navegador_e_recusado(cliente_http, google_falso):
    """O link montado pelo atacante traz um state que não é o deste navegador."""
    _comecar_login(cliente_http)
    resp = cliente_http.get("/auth/google/callback?code=abc&state=valor-do-atacante", follow_redirects=False)
    assert resp.status_code == 400
    assert google_falso == []


def test_retorno_sem_ter_comecado_o_login_e_recusado(cliente_http, google_falso):
    resp = cliente_http.get("/auth/google/callback?code=abc&state=qualquer", follow_redirects=False)
    assert resp.status_code == 400
    assert google_falso == []


def test_o_state_vale_uma_vez_so(cliente_http, google_falso):
    state = _comecar_login(cliente_http)
    cliente_http.get(f"/auth/google/callback?code=abc&state={state}", follow_redirects=False)
    de_novo = cliente_http.get(f"/auth/google/callback?code=abc&state={state}", follow_redirects=False)
    assert de_novo.status_code == 400
