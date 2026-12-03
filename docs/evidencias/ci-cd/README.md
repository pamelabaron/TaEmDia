# CI/CD

A cada envio para a `main`, o GitHub Actions roda os testes do backend e do
frontend, depois a análise no SonarQube Cloud, e só então o deploy. O deploy
compila as imagens no GitHub e manda o servidor trocar pelo Systems Manager da
AWS, sem SSH.

| Arquivo | O que mostra |
|---|---|
| `01-actions.png` | A aba Actions com a sequência de execuções |
| `02-ci-jobs.png` | Uma execução do CI com os três jobs: backend, frontend e análise |
| `03-deploy.png` | Uma execução do deploy, passo a passo |
| `04-pr-checks.png` | Os checks do pull request, todos aprovados |
