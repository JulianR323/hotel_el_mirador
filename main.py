from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from typing import List
from bson import ObjectId
from datetime import datetime
from models import (
    ConsumoHabitacion,
    ConsumoHabitacionCreate,
    Habitacion,
    HabitacionCreate,
    HabitacionUpdate,
)
from database import (
    coleccion_consumos_habitacion,
    coleccion_reservas,
    verificar_conexion,
)

app = FastAPI(
    title='API Hotel Boutique "El Mirador" - SENA ADSO',
    description="API RESTful asíncrona con FastAPI y MongoDB (FARM Stack).",
    version="1.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup_db_client():
    await verificar_conexion()


@app.get("/", tags=["Raíz"])
async def root():
    return {
        "mensaje": 'Bienvenido a la API del Hotel Boutique "El Mirador" (SENA ADSO)',
        "documentacion": "/docs",
    }


@app.post(
    "/reservas",
    response_model=Habitacion,
    status_code=status.HTTP_201_CREATED,
    tags=["Reservas"],
    summary="Crear una nueva reserva en MongoDB",
)
async def create_reserva(reserva_in: HabitacionCreate):
    """
    Guarda una reserva de forma asíncrona en la colección 'reservas' de MongoDB:
    - Asigna la fecha de creación actual.
    - Evita duplicar reservas en una misma habitación (lanza HTTP 400 Bad Request).
    """
    reserva_existente = await coleccion_reservas.find_one(
        {"numero_habitacion": reserva_in.numero_habitacion}
    )
    if reserva_existente:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Ya existe una reserva registrada para la habitación '{reserva_in.numero_habitacion}'.",
        )

    nueva_reserva = reserva_in.model_dump(mode="json")
    nueva_reserva["fecha_creacion"] = datetime.now()

    resultado = await coleccion_reservas.insert_one(nueva_reserva)
    reserva_creada = await coleccion_reservas.find_one({"_id": resultado.inserted_id})
    return reserva_creada


@app.get(
    "/reservas",
    response_model=List[Habitacion],
    status_code=status.HTTP_200_OK,
    tags=["Reservas"],
    summary="Listar todas las reservas",
)
async def get_reservas():
    """Recupera asíncronamente todos los documentos de la colección 'reservas'."""
    reservas = []
    cursor = coleccion_reservas.find()
    async for documento in cursor:
        reservas.append(documento)
    return reservas


@app.get(
    "/reservas/{id}",
    response_model=Habitacion,
    status_code=status.HTTP_200_OK,
    tags=["Reservas"],
    summary="Buscar reserva por ObjectId",
)
async def get_reserva_por_id(id: str):
    """Busca una reserva específica por su ObjectId de MongoDB."""
    if not ObjectId.is_valid(id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"El formato del ID '{id}' no es un ObjectId válido de MongoDB.",
        )

    reserva = await coleccion_reservas.find_one({"_id": ObjectId(id)})
    if reserva:
        return reserva

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"La reserva con ID '{id}' no fue encontrada en la base de datos.",
    )


@app.put(
    "/reservas/{id}",
    response_model=Habitacion,
    status_code=status.HTTP_200_OK,
    tags=["Reservas"],
    summary="Actualizar estado de check-in o campos de una reserva",
)
async def update_reserva(id: str, reserva_update: HabitacionUpdate):
    """Actualiza los campos de una reserva en MongoDB por su _id."""
    if not ObjectId.is_valid(id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"El formato del ID '{id}' no es un ObjectId válido.",
        )

    datos_a_actualizar = reserva_update.model_dump(exclude_unset=True)

    if len(datos_a_actualizar) >= 1:
        resultado_actualizacion = await coleccion_reservas.update_one(
            {"_id": ObjectId(id)}, {"$set": datos_a_actualizar}
        )

        if (
            resultado_actualizacion.modified_count == 1
            or resultado_actualizacion.matched_count == 1
        ):
            reserva_modificada = await coleccion_reservas.find_one(
                {"_id": ObjectId(id)}
            )
            return reserva_modificada

    reserva_existente = await coleccion_reservas.find_one({"_id": ObjectId(id)})
    if reserva_existente:
        return reserva_existente

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"No es posible actualizar, la reserva con ID '{id}' no existe.",
    )


@app.delete(
    "/reservas/{id}",
    status_code=status.HTTP_200_OK,
    tags=["Reservas"],
    summary="Eliminar reserva de MongoDB",
)
async def delete_reserva(id: str):
    """Elimina permanentemente una reserva de MongoDB por su ObjectId."""
    if not ObjectId.is_valid(id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"El formato del ID '{id}' no es un ObjectId válido.",
        )

    resultado_eliminacion = await coleccion_reservas.delete_one({"_id": ObjectId(id)})

    if resultado_eliminacion.deleted_count == 1:
        return {"mensaje": f"Reserva con ID '{id}' eliminada exitosamente de MongoDB."}

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=f"No es posible eliminar. La reserva con ID '{id}' no existe en la base de datos.",
    )


@app.post(
    "/consumos-habitacion",
    response_model=ConsumoHabitacion,
    status_code=status.HTTP_201_CREATED,
    tags=["Consumos de habitación"],
    summary="Registrar un consumo asociado a una reserva",
)
async def create_consumo(consumo_in: ConsumoHabitacionCreate):
    """Valida la reserva relacionada antes de guardar el consumo."""
    reserva_id = ObjectId(consumo_in.reserva_id)
    reserva = await coleccion_reservas.find_one({"_id": reserva_id})
    if reserva is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"La reserva con ID '{consumo_in.reserva_id}' no existe.",
        )

    nuevo_consumo = consumo_in.model_dump(mode="json")
    nuevo_consumo["reserva_id"] = reserva_id
    nuevo_consumo["fecha_creacion"] = datetime.now()
    resultado = await coleccion_consumos_habitacion.insert_one(nuevo_consumo)
    consumo_creado = await coleccion_consumos_habitacion.find_one(
        {"_id": resultado.inserted_id}
    )
    return consumo_creado


@app.get(
    "/reservas/{id}/consumos",
    response_model=List[ConsumoHabitacion],
    status_code=status.HTTP_200_OK,
    tags=["Consumos de habitación"],
    summary="Listar consumos de una reserva",
)
async def get_consumos_reserva(id: str):
    """Lista los consumos vinculados a una reserva existente."""
    if not ObjectId.is_valid(id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"El formato del ID '{id}' no es un ObjectId válido de MongoDB.",
        )

    reserva_id = ObjectId(id)
    reserva = await coleccion_reservas.find_one({"_id": reserva_id})
    if reserva is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"La reserva con ID '{id}' no fue encontrada en la base de datos.",
        )

    consumos = []
    cursor = coleccion_consumos_habitacion.find({"reserva_id": reserva_id})
    async for documento in cursor:
        consumos.append(documento)
    return consumos
