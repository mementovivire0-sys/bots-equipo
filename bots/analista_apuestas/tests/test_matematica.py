"""Tests de la matemática que decide si un pick es BUENA APUESTA (aviso A007)."""
import pytest

from cuotas import devig_power, norm, sim
from formato import _anclar, calcular_stake, clave_pick

CFG = {"stake_max_unidades": 3, "stake_max_cuota_alta": 1.5,
       "desvio_max_ninguno": 0.02, "desvio_max_menor": 0.035,
       "desvio_max_fuerte": 0.065, "desvio_max_sin_web": 0.015}


def test_devig_suma_uno_y_margen():
    probs, margen = devig_power({"local": 1.90, "visitante": 1.90})
    assert margen == pytest.approx(2 / 1.9 - 1)
    assert sum(probs.values()) == pytest.approx(1.0)
    assert probs["local"] == pytest.approx(0.5)


def test_devig_favorito_recibe_mas_probabilidad():
    probs, _ = devig_power({"fav": 1.30, "emp": 5.0, "dog": 9.0})
    assert sum(probs.values()) == pytest.approx(1.0, abs=1e-6)
    assert probs["fav"] > 1 / 1.30 * 0.95
    assert probs["fav"] > probs["emp"] > probs["dog"]


@pytest.mark.parametrize("mala", [{"a": 1.0, "b": 2.0}, {"a": "x", "b": 2.0}, {"a": 0, "b": 3}])
def test_devig_cuotas_invalidas(mala):
    assert devig_power(mala) == (None, 0.0)


def test_stake_sin_valor_es_cero():
    assert calcular_stake(0.40, 2.0, 8, CFG) == 0.0
    assert calcular_stake(0.5, 1.0, 8, CFG) == 0.0


def test_stake_con_valor_y_topes():
    s = calcular_stake(0.60, 2.0, 8, CFG)          # kelly 0.2 -> 1/4 = 5u -> tope 3u
    assert s == 3
    alta = calcular_stake(0.40, 5.0, 8, CFG)       # cuota > 4 -> tope 1.5u
    assert alta <= 1.5
    baja_conf = calcular_stake(0.60, 2.0, 5, CFG)  # confianza baja -> mitad
    assert baja_conf == 1.5


def test_stake_va_en_medias_unidades():
    s = calcular_stake(0.53, 2.0, 9, CFG)
    assert s * 2 == int(s * 2) and s >= 0.5


def test_anclar_limita_desvio_de_la_ia():
    p, anclado = _anclar(0.80, 0.50, "ninguno", True, CFG)
    assert p == pytest.approx(0.52) and anclado
    p, anclado = _anclar(0.51, 0.50, "fuerte", True, CFG)
    assert p == pytest.approx(0.51) and not anclado
    p, _ = _anclar(0.80, 0.50, "fuerte", False, CFG)   # sin web: el desvío más corto
    assert p == pytest.approx(0.515)
    assert _anclar(0.7, None, "fuerte", True, CFG) == (0.7, False)


def test_clave_pick_igual_en_cualquier_orden_y_acentos():
    a = {"selecciones": [{"local": "Atlético", "visitante": "Real Madrid", "mercado": "h2h", "lado": "local",
                          "equipo_elegido": "Atlético", "linea": None}]}
    b = {"selecciones": [{"local": "Real Madrid", "visitante": "Atletico", "mercado": "h2h", "lado": "local",
                          "equipo_elegido": "Atletico", "linea": None}]}
    assert clave_pick(a) == clave_pick(b)


def test_norm_y_sim():
    assert norm("Atlético  de Madrid!") == norm("atletico de madrid")
    assert sim("Manchester United", "Manchester Utd") > 0.7
    assert sim("", "x") == 0.0
