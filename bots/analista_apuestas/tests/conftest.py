import os
import sys

# Para que los tests importen los módulos del bot (cuotas, formato, ...) directamente.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
