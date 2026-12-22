package controllers

import models.JsonFormats._
import models._
import play.api.libs.Files.TemporaryFile
import play.api.libs.json._
import play.api.mvc._
import services.AuthService
import utils.AuthAction

import javax.inject.{Inject, Singleton}
import scala.concurrent.ExecutionContext

@Singleton
class AuthController @Inject() (cc: ControllerComponents, auth: AuthAction, authService: AuthService)(implicit
    ec: ExecutionContext
) extends ApiController(cc, auth) {

  private def tokenResponse(result: (String, UserView)) =
    Json.obj("token" -> result._1, "user" -> result._2)

  def register(): Action[JsValue] = Action.async(parse.json) { request =>
    withJson[RegisterRequest](request) { body =>
      recoverApp(authService.register(body, request.remoteAddress).map(r => Created(tokenResponse(r))))
    }
  }

  def registerKyc(): Action[MultipartFormData[TemporaryFile]] = Action.async(parse.multipartFormData) { request =>
    def field(name: String): String =
      request.body.dataParts.get(name).flatMap(_.headOption).map(_.trim).getOrElse("")
    def optField(name: String): Option[String] =
      Option(field(name)).filter(_.nonEmpty)

    val req = RegisterKycRequest(
      firstName = field("firstName"),
      lastName = field("lastName"),
      email = field("email"),
      phone = field("phone"),
      password = request.body.dataParts.get("password").flatMap(_.headOption).getOrElse(""),
      pin = field("pin"),
      birthDate = field("birthDate"),
      birthPlace = field("birthPlace"),
      nationality = field("nationality"),
      country = field("country"),
      city = field("city"),
      address = field("address"),
      profession = optField("profession"),
      fundsSource = optField("fundsSource"),
      idType = field("idType"),
      idNumber = field("idNumber"),
      idIssueDate = field("idIssueDate"),
      idExpiryDate = field("idExpiryDate"),
      consentAccepted = field("consentAccepted").equalsIgnoreCase("true"),
      idFront = request.body.file("idFront").map(_.ref.path),
      idBack = request.body.file("idBack").map(_.ref.path),
      selfie = request.body.file("selfie").map(_.ref.path)
    )
    recoverApp(authService.registerKyc(req, request.remoteAddress).map(r => Created(tokenResponse(r))))
  }

  def login(): Action[JsValue] = Action.async(parse.json) { request =>
    withJson[LoginRequest](request) { body =>
      recoverApp(authService.login(body, request.remoteAddress).map(r => Ok(tokenResponse(r))))
    }
  }

  def me(): Action[AnyContent] = authenticated.async { request =>
    recoverApp(authService.me(request.userId).map(u => Ok(Json.toJson(u))))
  }

  def kycDocument(kind: String): Action[AnyContent] = authenticated.async { request =>
    recoverApp(
      authService.kycDocument(request.userId, kind).map { case (path, mime) =>
        Ok.sendPath(path, inline = true).as(mime).withHeaders("Cache-Control" -> "no-store, private")
      }
    )
  }
}
