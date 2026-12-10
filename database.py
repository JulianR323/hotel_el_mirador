from typing import cast

from motor.motor_asyncio import AsyncIOMotorClient
from decouple import config

MONGODB_URL = cast(
    str,
    config(
        "MONGODB_URL",
        default="mongodb://localhost:27017",
        cast=str,
    ),
)
DATABASE_NAME = cast(
    str,
    config(
        "DATABASE_NAME",
        default="hotel_el_mirador",
        cast=str,
    ),
)

client = AsyncIOMotorClient(MONGODB_URL)
database = client[DATABASE_NAME]

coleccion_reservas = database["reservas"]
coleccion_consumos_habitacion = database["consumos_habitacion"]
coleccion_habitaciones = database["habitaciones"]


async def verificar_conexion() -> None:
    await client.admin.command("ping")
    print(f"Conexión exitosa a MONGODB - Base de datos: '{DATABASE_NAME}'")
