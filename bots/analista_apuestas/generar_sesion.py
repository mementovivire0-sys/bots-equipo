# -*- coding: utf-8 -*-
"""
Genera una cadena TELEGRAM_SESSION_STRING (Telethon StringSession) una sola vez
en tu PC para pegarla como variable de entorno en Railway / Render / VPS.

NUNCA subas esa cadena a GitHub ni la pegues en chats públicos: da acceso a tu Telegram.
"""
import asyncio
from telethon import TelegramClient
from telethon.sessions import StringSession


async def main():
    print("\n=== Generador de TELEGRAM_SESSION_STRING para la nube ===\n")
    api_id = int(input("TELEGRAM_API_ID (número): ").strip())
    api_hash = input("TELEGRAM_API_HASH: ").strip()
    async with TelegramClient(StringSession(), api_id, api_hash) as cliente:
        cadena = cliente.session.save()
        yo = await cliente.get_me()
        print("\n✅ Sesión creada para:", yo.first_name, f"({yo.id})")
        print("\nCopia esta cadena y pégala en Railway/Render como TELEGRAM_SESSION_STRING:\n")
        print(cadena)
        print("\n⚠️  No la guardes en GitHub ni la compartas.\n")


if __name__ == "__main__":
    asyncio.run(main())
