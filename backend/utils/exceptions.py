class APIError(Exception):
    def __init__(self, message, status=400, code='validation_error'):
        super().__init__(message)
        self.message, self.status, self.code = message, status, code


class NotFound(APIError):
    def __init__(self, message='Record not found'):
        super().__init__(message, 404, 'not_found')


class Conflict(APIError):
    def __init__(self, message):
        super().__init__(message, 409, 'integrity_conflict')
