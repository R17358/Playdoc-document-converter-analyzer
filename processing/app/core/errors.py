class ToolError(Exception):
    """A user-facing, expected failure (bad input, unsupported file, limits)."""

    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.message = message
        self.status = status
