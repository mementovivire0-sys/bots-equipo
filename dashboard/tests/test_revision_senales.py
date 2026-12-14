"""Ejecuta las pruebas del panel cuando Node está disponible."""
import shutil
import subprocess
from pathlib import Path

import pytest


@pytest.mark.skipif(not shutil.which("node"), reason="Se requiere Node")
def test_revision_de_senales():
    subprocess.run(["node", "--test", str(Path(__file__).with_name("revisarSenal.test.mjs"))], check=True)
