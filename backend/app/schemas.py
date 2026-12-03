import re
from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import (
    AfterValidator, AliasChoices, BaseModel, ConfigDict, EmailStr, Field,
    StringConstraints, computed_field, model_validator,
)

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Region = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Message = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
Latitude = Annotated[float, Field(ge=-90, le=90)]
Longitude = Annotated[float, Field(ge=-180, le=180)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\+[1-9][0-9]{7,14}$")]
Area = Annotated[float, Field(gt=0, allow_inf_nan=False)]
AreaUnit = Literal["hectare", "acre", "square_meter"]
CropStatus = Literal["planned", "planted", "growing", "harvested", "failed"]


def validate_language(value: str) -> str:
    if not re.fullmatch(r"[a-z]{2,3}(?:-[a-z0-9]{2,8})*", value):
        raise ValueError("Enter a language tag such as en, hi, or en-IN")
    return value


Language = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=35),
                     AfterValidator(validate_language)]


def password_bytes(value: str) -> str:
    try:
        length = len(value.encode())
    except UnicodeEncodeError:
        raise ValueError("Password must be valid UTF-8") from None
    if length > 72:
        raise ValueError("Password must fit within 72 UTF-8 bytes")
    return value


Password = Annotated[str, Field(min_length=1, max_length=72), AfterValidator(password_bytes)]
NewPassword = Annotated[str, Field(min_length=12, max_length=72), AfterValidator(password_bytes)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Login(Input):
    email: Annotated[EmailStr, Field(max_length=254)]
    password: Password


class ProfileInput(Input):
    display_name: Annotated[Name, Field(validation_alias=AliasChoices("display_name", "full_name"))]
    region: Region | None = None


class Register(Login, ProfileInput):
    """Original registration payload for existing clients."""

    password: NewPassword
    display_name: Name


class FarmerRegistration(Login):
    full_name: Name
    region: Region | None = None
    phone_number: Phone
    preferred_language: Language
    password: NewPassword
    confirm_password: Password

    @model_validator(mode="after")
    def passwords_match(self):
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match")
        return self


class PhoneInput(Input):
    phone_number: Phone


class LanguageInput(Input):
    preferred_language: Language


class PasswordChange(Input):
    current_password: Password
    new_password: NewPassword
    confirm_password: Password

    @model_validator(mode="after")
    def check_passwords(self):
        if self.new_password != self.confirm_password:
            raise ValueError("Passwords do not match")
        if self.new_password == self.current_password:
            raise ValueError("Enter a different new password")
        return self


class Token(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"


class RecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime


class ProfileOut(RecordOut):
    display_name: str
    region: str | None
    phone_number: str | None
    preferred_language: str | None

    @computed_field
    @property
    def full_name(self) -> str:
        return self.display_name


class AccountOut(RecordOut):
    email: str
    profile: ProfileOut


class FarmInput(Input):
    name: Name
    latitude: Latitude
    longitude: Longitude
    location: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)] | None = None
    total_land_area: Area | None = None
    land_area_unit: AreaUnit | None = None
    soil_type: Name | None = None
    description: Message | None = None

    @model_validator(mode="after")
    def check_area_pair(self):
        area_fields = {"total_land_area", "land_area_unit"}
        if self.model_fields_set & area_fields and (
            not area_fields <= self.model_fields_set
            or (self.total_land_area is None) != (self.land_area_unit is None)
        ):
            raise ValueError("Supply total_land_area and land_area_unit together")
        return self


class FarmOut(RecordOut, FarmInput):
    pass


class CropInput(Input):
    farm_id: Annotated[int, Field(gt=0)]
    name: Name
    variety: Name | None = None
    planting_date: date | None = None
    expected_harvest_date: date | None = None
    cultivated_area: Area | None = None
    status: CropStatus | None = None

    @model_validator(mode="after")
    def check_dates(self):
        if self.planting_date and self.expected_harvest_date and self.expected_harvest_date < self.planting_date:
            raise ValueError("Expected harvest date must be on or after planting date")
        return self


class CropOut(RecordOut, CropInput):
    pass


class ZoneInput(Input):
    farm_id: Annotated[int, Field(gt=0)]
    name: Name
    area_hectares: Annotated[float, Field(gt=0, allow_inf_nan=False)]


class ZoneOut(RecordOut, ZoneInput):
    pass


class AlertOut(RecordOut):
    zone_id: int
    severity: str
    message: str
    acknowledged: bool


class DiseaseOut(RecordOut):
    code: str
    name: str
    description: str


class TreatmentOut(RecordOut):
    disease_id: int
    title: str
    instructions: str


class ScanOut(RecordOut):
    crop_id: int | None
    disease_id: int | None
    label: str
    confidence: Annotated[float, Field(ge=0, le=1)]


class ChatInput(Input):
    question: Message


class ChatOut(RecordOut):
    question: str
    answer: str | None


class VoiceTurn(Input):
    role: Literal["user", "assistant"]
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1800)]


class VoiceChatInput(Input):
    question: Message
    language_hint: Language | None = None
    farm_id: Annotated[int, Field(gt=0, le=2147483647)] | None = None
    crop_id: Annotated[int, Field(gt=0, le=2147483647)] | None = None
    scan_id: Annotated[int, Field(gt=0, le=2147483647)] | None = None
    conversation: list[VoiceTurn] = Field(default_factory=list, max_length=12)


class VoiceChatOut(BaseModel):
    id: int | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    question: str
    answer: str | None
    language: str | None = None


class VoiceTranscriptOut(BaseModel):
    text: str
    language: str | None = None


class VoiceOutputInput(Input):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4096)]
    language: Language | None = None
