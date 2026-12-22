package controllers

import models.JsonFormats._
import models._
import play.api.libs.json._
import play.api.mvc._
import services.WalletService
import utils.AuthAction

import javax.inject.{Inject, Singleton}
import scala.concurrent.ExecutionContext

@Singleton
class WalletController @Inject() (cc: ControllerComponents, auth: AuthAction, walletService: WalletService)(implicit
    ec: ExecutionContext
) extends ApiController(cc, auth) {

  def list(): Action[AnyContent] = authenticated.async { request =>
    recoverApp(walletService.list(request.userId).map(ws => Ok(Json.toJson(ws))))
  }

  def get(id: Long): Action[AnyContent] = authenticated.async { request =>
    recoverApp(walletService.get(request.userId, id).map(w => Ok(Json.toJson(w))))
  }

  def create(): Action[JsValue] = authenticated.async(parse.json) { request =>
    withJson[CreateWalletRequest](request) { body =>
      recoverApp(walletService.create(request.userId, body, request.clientIp).map(w => Created(Json.toJson(w))))
    }
  }

  def updateLimits(id: Long): Action[JsValue] = authenticated.async(parse.json) { request =>
    withJson[UpdateLimitsRequest](request) { body =>
      recoverApp(walletService.updateLimits(request.userId, id, body, request.clientIp).map(w => Ok(Json.toJson(w))))
    }
  }

  def updateStatus(id: Long): Action[JsValue] = authenticated.async(parse.json) { request =>
    withJson[String](request.map(body => (body \ "status").getOrElse(JsNull))) { status =>
      recoverApp(walletService.updateStatus(request.userId, id, status.toUpperCase, request.clientIp).map(w => Ok(Json.toJson(w))))
    }
  }
}
