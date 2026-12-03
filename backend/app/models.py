from datetime import date, datetime

from sqlalchemy import CheckConstraint, DateTime, Double, ForeignKey, LargeBinary, String, Text, UniqueConstraint, func
from sqlalchemy.orm import DeclarativeBase, Mapped, column_property, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Record:
    id: Mapped[int] = mapped_column(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class User(Record, Base):
    __tablename__ = "users"
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(128))
    token_version: Mapped[int] = mapped_column(default=0, server_default="0")
    profile: Mapped["FarmerProfile"] = relationship(cascade="all, delete-orphan")
    farms: Mapped[list["Farm"]] = relationship(passive_deletes=True)


class FarmerProfile(Record, Base):
    __tablename__ = "farmer_profiles"
    __table_args__ = (
        CheckConstraint("phone_number ~ '^[+][1-9][0-9]{7,14}$'", name="ck_profile_phone"),
        CheckConstraint("preferred_language ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$'", name="ck_profile_language"),
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    display_name: Mapped[str] = mapped_column(String(100))
    region: Mapped[str | None] = mapped_column(String(120))
    phone_number: Mapped[str | None] = mapped_column(String(16))
    preferred_language: Mapped[str | None] = mapped_column(String(35))


class Farm(Record, Base):
    __tablename__ = "farms"
    __table_args__ = (
        CheckConstraint("latitude BETWEEN -90 AND 90"),
        CheckConstraint("longitude BETWEEN -180 AND 180"),
        CheckConstraint(
            "(total_land_area IS NULL AND land_area_unit IS NULL) OR "
            "(total_land_area > 0 AND total_land_area < 'Infinity'::double precision "
            "AND total_land_area IS NOT NULL AND land_area_unit IN ('hectare', 'acre', 'square_meter') "
            "AND land_area_unit IS NOT NULL)", name="ck_farm_land_area",
        ),
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    latitude: Mapped[float]
    longitude: Mapped[float]
    location: Mapped[str | None] = mapped_column(String(200))
    total_land_area: Mapped[float | None]
    land_area_unit: Mapped[str | None] = mapped_column(String(20))
    soil_type: Mapped[str | None] = mapped_column(String(100))
    description: Mapped[str | None] = mapped_column(Text)
    crops: Mapped[list["Crop"]] = relationship(passive_deletes=True)
    zones: Mapped[list["FarmZone"]] = relationship(passive_deletes=True)


class Crop(Record, Base):
    __tablename__ = "crops"
    __table_args__ = (
        CheckConstraint("expected_harvest_date >= planting_date", name="ck_crop_dates"),
        CheckConstraint("cultivated_area > 0 AND cultivated_area < 'Infinity'::double precision",
                        name="ck_crop_area"),
        CheckConstraint("status IN ('planned', 'planted', 'growing', 'harvested', 'failed')",
                        name="ck_crop_status"),
    )
    farm_id: Mapped[int] = mapped_column(ForeignKey("farms.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    variety: Mapped[str | None] = mapped_column(String(100))
    planting_date: Mapped[date | None]
    expected_harvest_date: Mapped[date | None]
    cultivated_area: Mapped[float | None]
    status: Mapped[str | None] = mapped_column(String(20))


class Disease(Record, Base):
    __tablename__ = "diseases"
    code: Mapped[str] = mapped_column(String(100), unique=True)
    name: Mapped[str] = mapped_column(String(150))
    description: Mapped[str] = mapped_column(Text)
    treatments: Mapped[list["Treatment"]] = relationship(passive_deletes=True)


class Treatment(Record, Base):
    __tablename__ = "treatments"
    disease_id: Mapped[int] = mapped_column(ForeignKey("diseases.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(150))
    instructions: Mapped[str] = mapped_column(Text)


class Scan(Record, Base):
    __tablename__ = "scans"
    __table_args__ = (
        CheckConstraint("confidence BETWEEN 0 AND 1"),
        CheckConstraint("image_payload IS NULL OR octet_length(image_payload) BETWEEN 1 AND 5242880",
                        name="ck_scans_image_size"),
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    crop_id: Mapped[int | None] = mapped_column(ForeignKey("crops.id", ondelete="SET NULL"), index=True)
    disease_id: Mapped[int | None] = mapped_column(ForeignKey("diseases.id", ondelete="SET NULL"), index=True)
    label: Mapped[str] = mapped_column(String(100))
    confidence: Mapped[float]
    farm_id: Mapped[int | None] = mapped_column(ForeignKey("farms.id", name="fk_scans_farm", ondelete="SET NULL"),
                                               index=True)
    crop_name: Mapped[str | None] = mapped_column(String(100))
    predicted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    image_payload: Mapped[bytes | None] = mapped_column(LargeBinary, deferred=True, deferred_raiseload=True)
    has_image: Mapped[bool] = column_property(image_payload.column.is_not(None))


class WeatherRecord(Record, Base):
    __tablename__ = "weather_records"
    __table_args__ = (UniqueConstraint("farm_id", "observed_at"),)
    farm_id: Mapped[int] = mapped_column(ForeignKey("farms.id", ondelete="CASCADE"), index=True)
    observed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    temperature: Mapped[float] = mapped_column(Double)
    humidity: Mapped[float] = mapped_column(Double)
    rainfall: Mapped[float] = mapped_column(Double)
    wind_speed: Mapped[float] = mapped_column(Double)


class FarmZone(Record, Base):
    __tablename__ = "farm_zones"
    __table_args__ = (UniqueConstraint("farm_id", "name"), CheckConstraint("area_hectares > 0"))
    farm_id: Mapped[int] = mapped_column(ForeignKey("farms.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    area_hectares: Mapped[float] = mapped_column(Double)


class RiskAlert(Record, Base):
    __tablename__ = "risk_alerts"
    __table_args__ = (CheckConstraint("severity IN ('low', 'medium', 'high')"),)
    zone_id: Mapped[int] = mapped_column(ForeignKey("farm_zones.id", ondelete="CASCADE"), index=True)
    severity: Mapped[str] = mapped_column(String(10))
    message: Mapped[str] = mapped_column(Text)
    acknowledged: Mapped[bool] = mapped_column(default=False, server_default="false")


class ChatHistory(Record, Base):
    __tablename__ = "chat_history"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    question: Mapped[str] = mapped_column(Text)
    answer: Mapped[str | None] = mapped_column(Text)
