"""Contract for saving immutable dynamic investigations."""
from pydantic import BaseModel, ConfigDict, Field, model_validator
from app.schemas.case_management import ActorName
from app.models.domain import Money
from app.api.v2.dynamic_schemas import DynamicInvestigationRequest


class SaveInvestigationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    investigation: DynamicInvestigationRequest
    expected_digest: str = Field(pattern=r"^[a-f0-9]{24}$")
    reported_amount: Money = Field(gt=0, le=1_000_000_000)
    description: str = Field(min_length=1, max_length=5000)
    created_by: ActorName = Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9_. -]+$")

    @model_validator(mode="after")
    def require_reported_transfer(self):
        if not self.investigation.reported_transaction_id:
            raise ValueError("Select an outgoing reported transaction before saving a case.")
        return self


class SaveInvestigationResponse(BaseModel):
    case_id: str
    investigation_digest: str
    created: bool


