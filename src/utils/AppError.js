// Operational error with an HTTP status. Thrown anywhere, formatted in errorHandler.
class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
    this.expose = true;
  }
}
module.exports = AppError;
