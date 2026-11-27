from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, Annotated
from datetime import datetime
from bson import ObjectId
from pydantic_core import core_schema


class _ObjectIdPydanticAnnotation:
    @classmethod
    def __get_pydantic_core_schema__(cls, source_type, handler):
        def validate(v):
            if isinstance(v, ObjectId):
                return str(v)
            if isinstance(v, str) and ObjectId.is_valid(v):
                return v
            raise ValueError("ID Inválido de MongoDB (ObjectId)")

        return core_schema.json_or_python_schema(
            json_schema=core_schema.str_schema(),
            python_schema=core_schema.no_info_plain_validator_function(validate),
            serialization=core_schema.to_string_ser_schema()
        )


PyObjectId = Annotated[str, _ObjectIdPydanticAnnotation]


class HabitacionBase(BaseModel):
    huesped: str = Field(
        ...,
        min_length=3,
        max_length=150,
        description="Nombre completo del huésped"
    )
    numero_habitacion: str = Field(
        ...,
        min_length=1,
        max_length=20,
        description="Número o código de la habitación"
    )
    noches: int = Field(
        ...,
        ge=1,
        description="Cantidad de noches de estadía"
    )
    imagen_url: str = Field(
        default="",
        description="URL de la imagen de la habitación"
    )
    check_in_listo: bool = Field(
        default=False,
        description="Indica si el huésped ya realizó el check-in"
    )


class HabitacionCreate(HabitacionBase):
    imagen_url: str = Field(
        ...,
        min_length=5,
        description="URL obligatoria de la imagen de la habitación"
    )


class HabitacionUpdate(BaseModel):
    huesped: Optional[str] = Field(None, min_length=3, max_length=150)
    numero_habitacion: Optional[str] = Field(None, min_length=1, max_length=20)
    noches: Optional[int] = Field(None, ge=1)
    imagen_url: Optional[str] = None
    check_in_listo: Optional[bool] = None


class Habitacion(HabitacionBase):
    id: PyObjectId = Field(alias="_id", description="Identificador único ObjectId de MongoDB")
    fecha_creacion: datetime = Field(default_factory=datetime.now, description="Fecha de registro")

    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True
    )