export class ApiError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true; // expected error: safe to show message to the client
  }
  static badRequest(msg = 'Bad request', details) { return new ApiError(400, 'BAD_REQUEST', msg, details); }
  static notFound(msg = 'Not found') { return new ApiError(404, 'NOT_FOUND', msg); }
  static conflict(msg = 'Conflict') { return new ApiError(409, 'CONFLICT', msg); }
  static tooLarge(msg = 'File too large') { return new ApiError(413, 'FILE_TOO_LARGE', msg); }
  static unsupported(msg = 'Unsupported file type') { return new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', msg); }
  static invalid(msg = 'Invalid input', details) { return new ApiError(422, 'VALIDATION_ERROR', msg, details); }
  static tooMany(msg = 'Too many requests') { return new ApiError(429, 'RATE_LIMITED', msg); }
  static notImplemented(msg = 'Coming soon') { return new ApiError(501, 'COMING_SOON', msg); }
  static upstream(msg = 'Processing service unavailable') { return new ApiError(502, 'UPSTREAM_ERROR', msg); }
}
