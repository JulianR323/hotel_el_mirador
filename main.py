from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from typing import List
from bson import ObjectId
from datetime import datetime
from models import (
    ConsumoHabitacion,
    ConsumoHabitacionCreate,
    HabitacionCatalogo,
    HabitacionCatalogoCreate,
    HabitacionCatalogoUpdate,
    Habitacion,
    HabitacionCreate,
    HabitacionUpdate,
)
from database import (
    coleccion_consumos_habitacion,
    coleccion_habitaciones,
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
    habitacion = await coleccion_habitaciones.find_one(
        {"numero_habitacion": reserva_in.numero_habitacion}
    )
    if habitacion is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La habitación no existe en el catálogo.",
        )
    precio_noche = habitacion.get("precio_noche")
    if not isinstance(precio_noche, (int, float)) or precio_noche <= 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="La habitación todavía no tiene una tarifa válida.",
        )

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
    nueva_reserva["precio_noche"] = float(precio_noche)
    nueva_reserva["valor_total"] = round(
        float(precio_noche) * reserva_in.noches, 2
    )
    nueva_reserva["check_in_listo"] = False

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

    reserva_actual = await coleccion_reservas.find_one({"_id": ObjectId(id)})
    if reserva_actual is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No es posible actualizar, la reserva con ID '{id}' no existe.",
        )

    datos_a_actualizar = reserva_update.model_dump(mode="json", exclude_unset=True)

    if datos_a_actualizar:
        if "numero_habitacion" in datos_a_actualizar:
            habitacion = await coleccion_habitaciones.find_one(
                {"numero_habitacion": datos_a_actualizar["numero_habitacion"]}
            )
            if habitacion is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="La habitación no existe en el catálogo.",
                )

            reserva_en_uso = await coleccion_reservas.find_one(
                {
                    "numero_habitacion": datos_a_actualizar["numero_habitacion"],
                    "_id": {"$ne": ObjectId(id)},
                }
            )
            if reserva_en_uso:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="La habitación ya tiene otra reserva.",
                )

        if "numero_habitacion" in datos_a_actualizar or "noches" in datos_a_actualizar:
            numero_habitacion = datos_a_actualizar.get(
                "numero_habitacion", reserva_actual["numero_habitacion"]
            )
            habitacion = await coleccion_habitaciones.find_one(
                {"numero_habitacion": numero_habitacion}
            )
            if habitacion is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="La habitación no existe en el catálogo.",
                )

            precio_noche = habitacion.get("precio_noche")
            if not isinstance(precio_noche, (int, float)) or precio_noche <= 0:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="La habitación no tiene una tarifa válida.",
                )

            noches = datos_a_actualizar.get("noches", reserva_actual["noches"])
            datos_a_actualizar["precio_noche"] = float(precio_noche)
            datos_a_actualizar["valor_total"] = round(float(precio_noche) * noches, 2)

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


@app.get(
    "/habitaciones",
    response_model=List[HabitacionCatalogo],
    tags=["Habitaciones"],
    summary="Listar habitaciones y disponibilidad",
)
async def get_habitaciones():
    """Calcula disponibilidad a partir de las reservas pendientes y hospedadas."""
    habitaciones = []
    cursor = coleccion_habitaciones.find()
    async for documento in cursor:
        habitaciones.append(documento)

    habitaciones_reservadas = set(
        await coleccion_reservas.distinct("numero_habitacion")
    )
    return [
        {
            **habitacion,
            "disponible": habitacion["numero_habitacion"]
            not in habitaciones_reservadas,
        }
        for habitacion in habitaciones
    ]


@app.get(
    "/habitaciones/disponibles",
    response_model=List[HabitacionCatalogo],
    tags=["Habitaciones"],
    summary="Listar únicamente habitaciones disponibles para aliados",
)
async def get_habitaciones_disponibles():
    habitaciones = await get_habitaciones()
    return [habitacion for habitacion in habitaciones if habitacion["disponible"]]


@app.post(
    "/habitaciones",
    response_model=HabitacionCatalogo,
    status_code=status.HTTP_201_CREATED,
    tags=["Habitaciones"],
    summary="Agregar habitación al catálogo",
)
async def create_habitacion(habitacion_in: HabitacionCatalogoCreate):
    existente = await coleccion_habitaciones.find_one(
        {"numero_habitacion": habitacion_in.numero_habitacion}
    )
    if existente:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ya existe una habitación con ese número.",
        )

    nueva_habitacion = habitacion_in.model_dump(mode="json")
    resultado = await coleccion_habitaciones.insert_one(nueva_habitacion)
    habitacion_creada = await coleccion_habitaciones.find_one(
        {"_id": resultado.inserted_id}
    )
    if habitacion_creada is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="La habitación se guardó, pero no se pudo recuperar.",
        )
    return {**habitacion_creada, "disponible": True}


@app.put(
    "/habitaciones/{id}",
    response_model=HabitacionCatalogo,
    tags=["Habitaciones"],
    summary="Actualizar habitación del catálogo",
)
async def update_habitacion(id: str, habitacion_update: HabitacionCatalogoUpdate):
    if not ObjectId.is_valid(id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El ID no es un ObjectId válido.",
        )

    habitacion_existente = await coleccion_habitaciones.find_one(
        {"_id": ObjectId(id)}
    )
    if habitacion_existente is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La habitación no existe.",
        )

    datos = habitacion_update.model_dump(mode="json", exclude_unset=True)
    if "numero_habitacion" in datos:
        numero_existente = await coleccion_habitaciones.find_one(
            {
                "numero_habitacion": datos["numero_habitacion"],
                "_id": {"$ne": ObjectId(id)},
            }
        )
        if numero_existente:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Ya existe una habitación con ese número.",
            )

    if datos:
        await coleccion_habitaciones.update_one(
            {"_id": ObjectId(id)}, {"$set": datos}
        )

    habitacion_actualizada = await coleccion_habitaciones.find_one(
        {"_id": ObjectId(id)}
    )
    if habitacion_actualizada is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La habitación fue eliminada durante la actualización.",
        )
    habitaciones_reservadas = set(
        await coleccion_reservas.distinct("numero_habitacion")
    )
    return {
        **habitacion_actualizada,
        "disponible": habitacion_actualizada["numero_habitacion"]
        not in habitaciones_reservadas,
    }


@app.delete(
    "/habitaciones/{id}",
    status_code=status.HTTP_200_OK,
    tags=["Habitaciones"],
    summary="Eliminar habitación del catálogo",
)
async def delete_habitacion(id: str):
    if not ObjectId.is_valid(id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El ID no es un ObjectId válido.",
        )

    habitacion = await coleccion_habitaciones.find_one({"_id": ObjectId(id)})
    if habitacion is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La habitación no existe.",
        )

    reserva = await coleccion_reservas.find_one(
        {"numero_habitacion": habitacion["numero_habitacion"]}
    )
    if reserva:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No se puede eliminar una habitación con una reserva asociada.",
        )

    await coleccion_habitaciones.delete_one({"_id": ObjectId(id)})
    return {"mensaje": "Habitación eliminada exitosamente."}


@app.get(
    "/estadisticas",
    tags=["Estadísticas"],
    summary="Obtener indicadores del hotel",
)
async def get_estadisticas():
    habitaciones = await coleccion_habitaciones.find().to_list(length=None)
    habitaciones_reservadas = set(
        await coleccion_reservas.distinct("numero_habitacion")
    )
    habitaciones_ocupadas = sum(
        1
        for habitacion in habitaciones
        if habitacion["numero_habitacion"] in habitaciones_reservadas
    )
    consumos_total = await coleccion_consumos_habitacion.aggregate(
        [{"$group": {"_id": None, "valor_total": {"$sum": "$valor"}}}]
    ).to_list(length=1)

    return {
        "habitaciones_total": len(habitaciones),
        "habitaciones_disponibles": len(habitaciones) - habitaciones_ocupadas,
        "habitaciones_ocupadas": habitaciones_ocupadas,
        "reservas_total": await coleccion_reservas.count_documents({}),
        "reservas_pendientes": await coleccion_reservas.count_documents(
            {"check_in_listo": False}
        ),
        "huespedes_hospedados": await coleccion_reservas.count_documents(
            {"check_in_listo": True}
        ),
        "consumos_total": await coleccion_consumos_habitacion.count_documents({}),
        "valor_consumos": consumos_total[0]["valor_total"] if consumos_total else 0,
    }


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
    nuevo_consumo["numero_habitacion"] = reserva["numero_habitacion"]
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
