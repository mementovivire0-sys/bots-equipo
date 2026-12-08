import os
import sys

# Raíz del repo en el path para poder importar compartido/ (igual que compartido/tests/conftest.py).
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
