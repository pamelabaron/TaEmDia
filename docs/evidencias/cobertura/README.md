# Cobertura de testes

Meta da linha Web Apps: 75% no backend e 25% no frontend. Prints de 03/12/2026.

## Backend: 817 testes, 95% de cobertura

`docker compose exec backend pytest`

![Testes do backend passando, com a cobertura total](01-backend-pytest.png)

O relatório `backend/htmlcov/index.html`, arquivo por arquivo:

![Relatório de cobertura do backend](02-backend-relatorio.png)

## Frontend: 305 testes, 78,6% de cobertura

`docker compose --profile testes run --rm frontend-testes`

![Testes do frontend passando, com o resumo da cobertura](03-frontend-karma.png)

## SonarQube Cloud

Portão de qualidade aprovado, com a cobertura do backend e do frontend juntas:

![Painel do SonarQube Cloud](04-sonarcloud.png)
