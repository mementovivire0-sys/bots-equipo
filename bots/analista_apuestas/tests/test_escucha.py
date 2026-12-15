import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def test_reescaneo_conserva_grupos_hq_y_respeta_bajas():
    from escucha import EscuchaGrupos

    async def comprobar():
        fuentes = {}
        locales = {1: "local"}

        async def escanear(ids_hq):
            return {**locales, **{i: str(i) for i in ids_hq}}

        escucha = EscuchaGrupos(fuentes, escanear)
        await escucha.actualizar({8, 9})
        locales[2] = "nuevo local"
        await escucha.actualizar()  # reescaneo de los 20 minutos
        assert fuentes == {1: "local", 2: "nuevo local", 8: "8", 9: "9"}
        await escucha.actualizar(set())
        await escucha.actualizar()
        assert fuentes == locales

    asyncio.run(comprobar())


def test_error_de_lectura_no_equivale_a_seleccion_vacia(monkeypatch):
    from puente_hq import PuenteHQ

    puente = PuenteHQ({})
    monkeypatch.setattr(puente, "activo", True)
    monkeypatch.setattr(puente, "_pedir", lambda *args: None)
    assert puente.leer_grupos_activos() is None
    monkeypatch.setattr(puente, "_pedir", lambda *args: [])
    assert puente.leer_grupos_activos() == []
