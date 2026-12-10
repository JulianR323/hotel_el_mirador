from pydantic import BaseModel, Field, ConfigDict, HttpUrl, field_validator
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
            json_schema=core_schema.no_info_after_validator_function(
                validate, core_schema.str_schema(pattern=r"^[0-9a-fA-F]{24}$")
            ),
            python_schema=core_schema.no_info_plain_validator_function(validate),
            serialization=core_schema.to_string_ser_schema(),
        )


PyObjectId = Annotated[str, _ObjectIdPydanticAnnotation]


class HabitacionBase(BaseModel):
    huesped: str = Field(
        ..., min_length=2, max_length=150, description="Nombre completo del huésped"
    )
    numero_habitacion: str = Field(
        ..., min_length=2, max_length=20, description="Número o código de la habitación"
    )
    noches: int = Field(..., ge=1, description="Cantidad de noches de estadía")
    precio_noche: Optional[float] = Field(default=None, gt=0)
    valor_total: Optional[float] = Field(default=None, gt=0)
    imagen_url: Optional[HttpUrl] = Field(
        default=None, description="URL HTTPS pública de la imagen de la reserva"
    )
    check_in_listo: bool = Field(
        default=False, description="Indica si el huésped ya realizó el check-in"
    )

    @field_validator("imagen_url")
    @classmethod
    def validar_url_imagen_https(cls, value: Optional[HttpUrl]) -> Optional[HttpUrl]:
        if value is not None and value.scheme != "https":
            raise ValueError("La URL de la imagen debe usar HTTPS")
        return value


class HabitacionCreate(HabitacionBase):
    imagen_url: Optional[HttpUrl] = Field(
        ..., description="URL HTTPS pública de la imagen de la reserva"
    )

    @field_validator("imagen_url")
    @classmethod
    def requerir_url_imagen(cls, value: Optional[HttpUrl]) -> HttpUrl:
        if value is None:
            raise ValueError("La URL de la imagen es obligatoria")
        return value


class HabitacionUpdate(BaseModel):
    huesped: Optional[str] = Field(None, min_length=2, max_length=150)
    numero_habitacion: Optional[str] = Field(None, min_length=2, max_length=20)
    noches: Optional[int] = Field(None, ge=1)
    imagen_url: Optional[HttpUrl] = None
    check_in_listo: Optional[bool] = None

    @field_validator("imagen_url")
    @classmethod
    def validar_url_imagen_https(cls, value: Optional[HttpUrl]) -> Optional[HttpUrl]:
        if value is None:
            raise ValueError("La URL de la imagen no puede estar vacía")
        if value.scheme != "https":
            raise ValueError("La URL de la imagen debe usar HTTPS")
        return value


class ConsumoHabitacionCreate(BaseModel):
    reserva_id: PyObjectId = Field(
        ..., description="ObjectId de la reserva a la que pertenece el consumo"
    )
    servicio: str = Field(..., min_length=2, max_length=100)
    valor: float = Field(..., gt=0, description="Valor positivo del consumo")


class ConsumoHabitacion(ConsumoHabitacionCreate):
    id: PyObjectId = Field(alias="_id")
    numero_habitacion: Optional[str] = Field(default=None, min_length=2, max_length=20)
    fecha_creacion: datetime = Field(default_factory=datetime.now)

    model_config = ConfigDict(populate_by_name=True, arbitrary_types_allowed=True)


class Habitacion(HabitacionBase):
    id: PyObjectId = Field(
        alias="_id", description="Identificador único ObjectId de MongoDB"
    )
    fecha_creacion: datetime = Field(
        default_factory=datetime.now, description="Fecha de registro"
    )

    model_config = ConfigDict(populate_by_name=True, arbitrary_types_allowed=True)


class HabitacionCatalogoBase(BaseModel):
    numero_habitacion: str = Field(..., min_length=2, max_length=20)
    tipo: str = Field(..., min_length=2, max_length=80)
    descripcion: str = Field(..., min_length=2, max_length=300)
    precio_noche: Optional[float] = Field(default=None, gt=0)
    imagen_url: HttpUrl = Field(..., description="URL HTTPS pública de la habitación")

    @field_validator("imagen_url")
    @classmethod
    def validar_url_https(cls, value: HttpUrl) -> HttpUrl:
        if value.scheme != "https":
            raise ValueError("La URL de la imagen debe usar HTTPS")
        return value


class HabitacionCatalogoCreate(HabitacionCatalogoBase):
    precio_noche: Optional[float] = Field(..., gt=0)

    @field_validator("precio_noche")
    @classmethod
    def requerir_precio_positivo(cls, value: Optional[float]) -> float:
        if value is None:
            raise ValueError("El precio por noche es obligatorio")
        return value


class HabitacionCatalogoUpdate(BaseModel):
    numero_habitacion: Optional[str] = Field(None, min_length=2, max_length=20)
    tipo: Optional[str] = Field(None, min_length=2, max_length=80)
    descripcion: Optional[str] = Field(None, min_length=2, max_length=300)
    precio_noche: Optional[float] = Field(None, gt=0)
    imagen_url: Optional[HttpUrl] = None

    @field_validator("precio_noche")
    @classmethod
    def validar_precio_positivo(cls, value: Optional[float]) -> float:
        if value is None:
            raise ValueError("El precio por noche debe ser mayor que cero")
        return value

    @field_validator("imagen_url")
    @classmethod
    def validar_url_https(cls, value: Optional[HttpUrl]) -> Optional[HttpUrl]:
        if value is None:
            raise ValueError("La URL de la imagen no puede estar vacía")
        if value.scheme != "https":
            raise ValueError("La URL de la imagen debe usar HTTPS")
        return value


class HabitacionCatalogo(HabitacionCatalogoBase):
    id: PyObjectId = Field(alias="_id")
    disponible: bool = True

    model_config = ConfigDict(populate_by_name=True, arbitrary_types_allowed=True)
