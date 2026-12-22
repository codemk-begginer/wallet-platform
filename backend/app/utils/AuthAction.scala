package utils

import play.api.libs.json.Json
import play.api.mvc.Results.Unauthorized
import play.api.mvc._

import javax.inject.Inject
import scala.concurrent.{ExecutionContext, Future}

class UserRequest[A](val userId: Long, request: Request[A]) extends WrappedRequest[A](request) {
  def clientIp: String = headers.get("X-Forwarded-For").getOrElse(remoteAddress)
}

class AuthAction @Inject() (val parser: BodyParsers.Default, jwt: JwtService)(implicit
    val executionContext: ExecutionContext
) extends ActionBuilder[UserRequest, AnyContent] {

  override def invokeBlock[A](request: Request[A], block: UserRequest[A] => Future[Result]): Future[Result] =
    request.headers
      .get("Authorization")
      .collect { case h if h.startsWith("Bearer ") => h.substring(7).trim }
      .flatMap(jwt.verify) match {
      case Some(userId) => block(new UserRequest(userId, request))
      case None =>
        Future.successful(Unauthorized(Json.obj("code" -> "UNAUTHORIZED", "message" -> "Jeton absent ou invalide")))
    }
}
