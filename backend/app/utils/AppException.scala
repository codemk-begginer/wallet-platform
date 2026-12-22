package utils

import play.api.http.Status

case class AppException(status: Int, code: String, message: String) extends RuntimeException(message)

object AppException {
  def badRequest(code: String, message: String): AppException   = AppException(Status.BAD_REQUEST, code, message)
  def notFound(code: String, message: String): AppException     = AppException(Status.NOT_FOUND, code, message)
  def forbidden(code: String, message: String): AppException    = AppException(Status.FORBIDDEN, code, message)
  def conflict(code: String, message: String): AppException     = AppException(Status.CONFLICT, code, message)
  def unauthorized(code: String, message: String): AppException = AppException(Status.UNAUTHORIZED, code, message)
  def unprocessable(code: String, message: String): AppException =
    AppException(Status.UNPROCESSABLE_ENTITY, code, message)
}
