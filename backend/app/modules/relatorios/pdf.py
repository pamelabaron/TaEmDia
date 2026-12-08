"""Geração do relatório financeiro em PDF (WeasyPrint, a partir de HTML/CSS)."""
from datetime import date
from html import escape

from app.modules.cobrancas.regras import formatar_dinheiro, hoje_brasilia

#: Cores do papel, tiradas da paleta ameixa do sistema (styles.scss). Em fundo
#: branco valem os tons escuros: o 700 no título, o 600 nos subtítulos.
ROXO = "#5d4080"        # --ameixa-700
ROXO_MEDIO = "#74529f"  # --ameixa-600
TINTA = "#271a38"       # --ameixa-900
SUAVE = "#6e6280"
LINHA = "#e0d4ef"       # --ameixa-100
FUNDO_TITULO = "#f3eefa"  # --ameixa-50

ESTILO = f"""
  @page {{ size: A4; margin: 1.6cm; }}
  body {{ font-family: Helvetica, Arial, sans-serif; color: {TINTA}; font-size: 11px; }}
  h1 {{ color: {ROXO}; font-size: 20px; margin: 0 0 2px; }}
  .periodo {{ color: {SUAVE}; margin-bottom: 4px; }}
  .vendedor {{ color: {SUAVE}; margin-bottom: 16px; }}
  .kpis {{ width: 100%; border-collapse: collapse; margin-bottom: 20px; }}
  .kpis td {{ border: 1px solid {LINHA}; padding: 10px; width: 25%; text-align: center; }}
  .kpis .rotulo {{ display: block; color: {SUAVE}; font-size: 9px; text-transform: uppercase; }}
  .kpis .valor {{ display: block; font-size: 15px; font-weight: bold; margin-top: 4px; color: {ROXO}; }}
  h2 {{ font-size: 13px; margin: 18px 0 6px; color: {ROXO_MEDIO}; }}
  table.dados {{ width: 100%; border-collapse: collapse; }}
  table.dados th {{ background: {FUNDO_TITULO}; text-align: left; padding: 6px; font-size: 10px;
                   border-bottom: 2px solid {LINHA}; }}
  table.dados th.num {{ text-align: right; }}
  table.dados td {{ padding: 6px; border-bottom: 1px solid {LINHA}; }}
  table.dados tr:nth-child(even) td {{ background: #fbf9fd; }}
  .num {{ text-align: right; }}
  .paga {{ color: #2e7d32; }} .atrasada {{ color: #c62828; }} .pendente {{ color: {SUAVE}; }}
  .vazio {{ color: {SUAVE}; font-style: italic; padding: 10px 0; }}
  .rodape {{ position: fixed; bottom: -0.9cm; width: 100%; text-align: center;
            color: {SUAVE}; font-size: 9px; }}
"""


#: Uma função só para o sistema inteiro (mensagem, tela e PDF).
_dinheiro = formatar_dinheiro


def _data(d: date | None) -> str:
    return d.strftime("%d/%m/%Y") if d else "-"


def _status(vencimento: date, pagamento: date | None, hoje: date) -> str:
    if pagamento is not None:
        return "paga"
    return "atrasada" if vencimento < hoje else "pendente"


def montar_html(
    vendedor_nome: str,
    desde: date,
    ate: date,
    kpis: dict,
    parcelas: list[tuple],
    hoje: date | None = None,
) -> str:
    """Monta o HTML do relatório. Separado da geração do PDF para facilitar os testes."""
    hoje = hoje or hoje_brasilia()
    rotulos = {"paga": "Paga", "atrasada": "Atrasada", "pendente": "Pendente"}

    linhas = []
    total_periodo = 0.0
    total_recebido = 0.0
    for nome, numero, valor, vencimento, pagamento in parcelas:
        st = _status(vencimento, pagamento, hoje)
        total_periodo += float(valor)
        if st == "paga":
            total_recebido += float(valor)
        linhas.append(
            f"<tr><td>{escape(str(nome))}</td>"
            f"<td class='num'>{numero}</td>"
            f"<td class='num'>{_dinheiro(valor)}</td>"
            f"<td>{_data(vencimento)}</td>"
            f"<td class='{st}'>{rotulos[st]}</td>"
            f"<td>{_data(pagamento)}</td></tr>"
        )

    if linhas:
        corpo = (
            "<table class='dados'>"
            "<tr><th>Cliente</th><th class='num'>Parcela</th><th class='num'>Valor</th>"
            "<th>Vencimento</th><th>Situação</th><th>Pagamento</th></tr>"
            + "".join(linhas)
            + f"<tr><td colspan='2'><strong>Total do período</strong></td>"
              f"<td class='num'><strong>{_dinheiro(total_periodo)}</strong></td>"
              f"<td colspan='2'>Recebido</td>"
              f"<td class='num'><strong>{_dinheiro(total_recebido)}</strong></td></tr>"
            + "</table>"
        )
    else:
        corpo = "<p class='vazio'>Nenhuma parcela com vencimento neste período.</p>"

    inadimplentes = kpis.get("clientes_em_atraso") or []
    if inadimplentes:
        itens = "".join(
            f"<tr><td>{escape(str(c['nome']))}</td>"
            f"<td class='num atrasada'>{_dinheiro(c['valor_atrasado'])}</td></tr>"
            for c in inadimplentes
        )
        bloco_atraso = (
            "<h2>Clientes em atraso</h2>"
            "<table class='dados'><tr><th>Cliente</th><th class='num'>Valor em aberto</th></tr>"
            + itens + "</table>"
        )
    else:
        bloco_atraso = "<h2>Clientes em atraso</h2><p class='vazio'>Nenhum cliente em atraso.</p>"

    return f"""<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><style>{ESTILO}</style></head>
<body>
  <h1>TáEmDia. Relatório Financeiro</h1>
  <div class="periodo">Período: {_data(desde)} a {_data(ate)}</div>
  <div class="vendedor">{escape(str(vendedor_nome))} · emitido em {_data(hoje)}</div>

  <table class="kpis"><tr>
    <td><span class="rotulo">Total a receber</span>
        <span class="valor">{_dinheiro(kpis.get('total_a_receber', 0))}</span></td>
    <td><span class="rotulo">Recebido no mês</span>
        <span class="valor">{_dinheiro(kpis.get('recebido_no_mes', 0))}</span></td>
    <td><span class="rotulo">Em atraso</span>
        <span class="valor">{_dinheiro(kpis.get('em_atraso', 0))}</span></td>
    <td><span class="rotulo">Inadimplentes</span>
        <span class="valor">{kpis.get('clientes_inadimplentes', 0)}</span></td>
  </tr></table>

  <h2>Parcelas do período</h2>
  {corpo}
  {bloco_atraso}
  <div class="rodape">TáEmDia · relatório gerado automaticamente</div>
</body></html>"""


def gerar_pdf(html: str) -> bytes:
    """Converte o HTML do relatório em PDF."""
    from weasyprint import HTML  # importado aqui para não pesar o start da aplicação

    return HTML(string=html).write_pdf()


def montar_html_resumo(resumo, rotulos: dict[str, str], nome_vendedor: str) -> str:
    """HTML do resumo de um dia. Função pura: recebe números, devolve texto.

    Separada de `montar_html` porque o relatório da carteira e o resumo do dia
    respondem perguntas diferentes, e misturar os dois deixaria os dois piores.
    """
    dia = resumo.dia.strftime("%d/%m/%Y")
    linhas_respostas = "".join(
        f"<tr><td>{rotulo}</td><td class='n'>{resumo.respostas.get(chave, 0)}</td></tr>"
        for chave, rotulo in rotulos.items()
    )
    lista_respostas = _tabela_respostas(resumo.detalhes)
    return f"""<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<style>
  @page {{ size: A4; margin: 18mm; }}
  body {{ font-family: Helvetica, Arial, sans-serif; color: {TINTA}; }}
  h1 {{ font-size: 20pt; margin: 0 0 2mm; color: {ROXO}; }}
  .sub {{ color: {SUAVE}; font-size: 10pt; margin: 0 0 8mm; }}
  table {{ width: 100%; border-collapse: collapse; margin-bottom: 6mm; }}
  td, th {{ text-align: left; padding: 2.5mm 2mm; border-bottom: 1px solid {LINHA};
           font-size: 11pt; }}
  .n {{ text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }}
  h2 {{ font-size: 12pt; margin: 6mm 0 2mm; color: {ROXO_MEDIO}; }}
  .vazio {{ color: {SUAVE}; font-style: italic; }}
  th {{ font-size: 9pt; color: {SUAVE}; text-transform: uppercase; }}
</style></head><body>
  <h1>Resumo do dia {dia}</h1>
  <p class="sub">{escape(nome_vendedor)} · TáEmDia</p>

  {"<p class='vazio'>Nenhuma atividade registrada neste dia.</p>" if not resumo.houve_atividade else f'''
  <table>
    <tr><td>Cobranças enviadas</td><td class="n">{resumo.cobrancas_enviadas}</td></tr>
    <tr><td>Mensagens não entregues</td><td class="n">{resumo.cobrancas_falharam}</td></tr>
    <tr><td>Pagamentos confirmados</td><td class="n">{resumo.pagamentos}</td></tr>
    <tr><td>Valor recebido</td><td class="n">{_dinheiro(resumo.valor_recebido)}</td></tr>
    <tr><td>Clientes sem resposta</td><td class="n">{resumo.sem_resposta}</td></tr>
  </table>

  <h2>Respostas recebidas</h2>
  <table>{linhas_respostas}</table>
  {lista_respostas}
  '''}
</body></html>"""


def _tabela_respostas(detalhes) -> str:
    """Uma linha por resposta: cliente, WhatsApp, horário e resposta (RF: resumo diário)."""
    if not detalhes:
        return "<h2>Respostas do dia</h2><p class='vazio'>Nenhuma resposta neste dia.</p>"
    linhas = "".join(
        f"<tr><td>{escape(d.cliente)}</td><td>{escape(d.whatsapp)}</td>"
        f"<td>{escape(d.horario)}</td><td>{escape(d.resposta)}</td></tr>"
        for d in detalhes
    )
    return (
        "<h2>Respostas do dia</h2><table>"
        "<tr><th>Cliente</th><th>WhatsApp</th><th>Horário</th><th>Resposta</th></tr>"
        + linhas + "</table>"
    )
