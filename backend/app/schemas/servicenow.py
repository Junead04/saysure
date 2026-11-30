from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, model_validator


class ServiceNowConnectRequest(BaseModel):
    name: str = "Default"
    instance_url: str
    api_key: str | None = None
    username: str | None = None
    password: str | None = None

    @model_validator(mode='after')
    def check_auth_method(self):
        has_api_key = self.api_key is not None
        has_basic_auth = self.username is not None and self.password is not None

        if not has_api_key and not has_basic_auth:
            raise ValueError("Either api_key or both username and password must be provided")

        if has_api_key and has_basic_auth:
            raise ValueError("Provide either api_key or username/password, not both")

        return self


class ServiceNowResponse(BaseModel):
    id: UUID
    name: str
    instance_url: str
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)


class ServiceNowTestResponse(BaseModel):
    success: bool
    message: str
