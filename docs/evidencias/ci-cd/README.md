# CI/CD

A cada envio para a `main`, o GitHub Actions roda os testes do backend e do
frontend, depois a análise no SonarQube Cloud, e só então o deploy. O deploy
compila as imagens no GitHub e manda o servidor trocar pelo Systems Manager da
AWS, sem SSH. Prints de 03/12/2026.

## As execuções

CI, Deploy e Wiki, um depois do outro, a cada envio:

![Aba Actions com as execuções](01-actions.png)

## O CI

Backend e frontend rodam em paralelo. A análise espera os dois, porque precisa
dos dois relatórios de cobertura:

![Os três jobs do CI](02-ci-jobs.png)

## O deploy

Só começa se o CI passou. Compila as imagens e troca a versão no servidor:

![Os dois jobs do deploy](03-deploy.png)

## Os checks do pull request

![Todos os checks aprovados](04-pr-checks.png)
