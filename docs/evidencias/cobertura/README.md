# Cobertura de testes

Meta da linha Web Apps: 75% no backend e 25% no frontend.

| Arquivo | O que mostra |
|---|---|
| `01-backend-pytest.png` | `docker compose exec backend pytest`: todos os testes passando e a linha `TOTAL` com a cobertura |
| `02-backend-relatorio.png` | O relatório `backend/htmlcov/index.html`, arquivo por arquivo |
| `03-frontend-karma.png` | `docker compose --profile testes run --rm frontend-testes`: `Executed ... SUCCESS` e a cobertura |
| `04-sonarcloud.png` | O painel do SonarQube Cloud com o portão de qualidade aprovado e a cobertura |
