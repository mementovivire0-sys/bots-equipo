"""Sincroniza las fuentes de Telegram con la última selección leída de HQ."""
import asyncio


class EscuchaGrupos:
    def __init__(self, fuentes, escanear):
        self.fuentes = fuentes
        self.escanear = escanear
        self.ids_hq = None
        self.turno = asyncio.Lock()

    async def actualizar(self, seleccion=None):
        """Sin selección nueva, vuelve a buscar chats con los últimos IDs aplicados."""
        async with self.turno:
            ids = self.ids_hq
            if seleccion is not None:
                ids = frozenset(seleccion)
                if ids == self.ids_hq:
                    return [], 0
            nuevas = await self.escanear(ids or frozenset())
            agregadas = [nombre for i, nombre in nuevas.items() if i not in self.fuentes]
            quitadas = len(self.fuentes.keys() - nuevas.keys())
            self.fuentes.clear()
            self.fuentes.update(nuevas)
            self.ids_hq = ids
            return agregadas, quitadas
