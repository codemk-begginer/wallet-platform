package controllers

import play.api.libs.json._
import play.api.mvc._
import utils.{AppException, AuthAction}

import scala.concurrent.{ExecutionContext, Future}

abstract class ApiController(cc: ControllerComponents, authAction: AuthAction)(implicit ec: ExecutionContext)
    extends AbstractController(cc) {

  protected val authenticated: AuthAction = authAction

  protected def withJson[T: Reads](request: Request[JsValue])(f: T => Future[Result]): Future[Result] =
    request.body.validate[T] match {
      case JsSuccess(value, _) => f(value)
      case JsError(errors) =>
        val fields = errors.map(_._1.toString().stripPrefix("/")).mkString(", ")
        Future.successful(BadRequest(Json.obj("code" -> "INVALID_BODY", "message" -> s"Champs invalides ou manquants : $fields")))
    }

  protected def recoverApp(f: Future[Result]): Future[Result] =
    f.recover { case e: AppException => Status(e.status)(Json.obj("code" -> e.code, "message" -> e.message)) }
}
