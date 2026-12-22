package utils

import play.api.Logging
import play.api.http.HttpErrorHandler
import play.api.libs.json.Json
import play.api.mvc.Results._
import play.api.mvc.{RequestHeader, Result}

import java.util.concurrent.CompletionException
import javax.inject.Singleton
import scala.concurrent.Future

@Singleton
class JsonErrorHandler extends HttpErrorHandler with Logging {

  override def onClientError(request: RequestHeader, statusCode: Int, message: String): Future[Result] =
    Future.successful(Status(statusCode)(Json.obj("code" -> "CLIENT_ERROR", "message" -> message)))

  override def onServerError(request: RequestHeader, exception: Throwable): Future[Result] =
    Future.successful(unwrap(exception) match {
      case e: AppException => Status(e.status)(Json.obj("code" -> e.code, "message" -> e.message))
      case e =>
        logger.error(s"Erreur serveur sur ${request.method} ${request.uri}", e)
        InternalServerError(Json.obj("code" -> "INTERNAL_ERROR", "message" -> "Une erreur interne est survenue"))
    })

  private def unwrap(t: Throwable): Throwable = t match {
    case e: CompletionException if e.getCause != null => unwrap(e.getCause)
    case e if e.getCause.isInstanceOf[AppException]   => e.getCause
    case e                                            => e
  }
}
