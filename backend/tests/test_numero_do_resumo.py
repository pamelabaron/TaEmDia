"""O número que recebe o resumo diário vai para o WhatsApp de verdade (UC10).

A tela agora formata o que a pessoa digita: "(47) 99999-0000". Guardar só esses
dígitos deixava o número sem o código do país, e o WhatsApp não entrega para
"47999990000". O número passa pela mesma regra do cadastro de cliente (RN-C01).
"""
import pytest
from pydantic import ValidationError

from app.modules.configuracoes.schemas import ConfiguracaoUpdate


def test_numero_digitado_com_mascara_e_guardado_com_o_55():
    c = ConfiguracaoUpdate(whatsapp_resumo="(47) 99999-0000")
    assert c.whatsapp_resumo == "5547999990000"


def test_numero_ja_com_o_55_nao_ganha_outro():
    assert ConfiguracaoUpdate(whatsapp_resumo="5547999990000").whatsapp_resumo == "5547999990000"


def test_ddd_que_nao_existe_e_recusado():
    with pytest.raises(ValidationError, match="DDD 20"):
        ConfiguracaoUpdate(whatsapp_resumo="(20) 99999-0000")


def test_campo_apagado_volta_a_usar_o_numero_do_vendedor():
    assert ConfiguracaoUpdate(whatsapp_resumo="").whatsapp_resumo is None
