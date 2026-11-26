from typing import Any


class DomainError(Exception):
    status_code = 400
    code = "domain_error"

    def __init__(self, message: str, **extra: Any):
        super().__init__(message)
        self.message = message
        self.extra = extra


class NotFound(DomainError):
    status_code = 404
    code = "not_found"


class Conflict(DomainError):
    status_code = 409
    code = "conflict"


class ValidationFailed(DomainError):
    status_code = 422
    code = "validation_failed"


class InsufficientStock(Conflict):
    code = "insufficient_stock"


class ExpiredBatch(Conflict):
    code = "expired_batch"


class ComplianceBlock(ValidationFailed):
    code = "compliance"
