package utils

import models.Role
import play.api.db.Database
import play.api.libs.json.Json
import play.api.mvc.Results.{Forbidden, Unauthorized}
import play.api.mvc._
import repositories.UserRepository

import javax.inject.Inject
import scala.concurrent.{ExecutionContext, Future}

/** Le rôle est relu en base à chaque requête : un jeton émis avant une rétrogradation ne donne plus accès. */
class AdminAction @Inject() (
    val parser: BodyParsers.Default,
    jwt: JwtService,
    db: Database,
    users: UserRepository,
    dbEc: DatabaseExecutionContext
)(implicit val executionContext: ExecutionContext)
    extends ActionBuilder[UserRequest, AnyContent] {

  override def invokeBlock[A](request: Request[A], block: UserRequest[A] => Future[Result]): Future[Result] =
    request.headers
      .get("Authorization")
      .collect { case h if h.startsWith("Bearer ") => h.substring(7).trim }
      .flatMap(jwt.verify) match {
      case None =>
        Future.successful(Unauthorized(Json.obj("code" -> "UNAUTHORIZED", "message" -> "Jeton absent ou invalide")))
      case Some(userId) =>
        Future(db.withConnection(implicit c => users.findById(userId)))(dbEc).flatMap {
          case Some(user) if user.role == Role.Admin => block(new UserRequest(userId, request))
          case _ =>
            Future.successful(Forbidden(Json.obj("code" -> "FORBIDDEN", "message" -> "Accès réservé aux administrateurs")))
        }
    }
}
