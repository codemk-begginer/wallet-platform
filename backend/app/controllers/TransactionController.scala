package controllers

import models.JsonFormats._
import models._
import play.api.libs.json._
import play.api.mvc._
import services.TransactionService
import utils.AuthAction

import javax.inject.{Inject, Singleton}
import scala.concurrent.ExecutionContext

@Singleton
class TransactionController @Inject() (cc: ControllerComponents, auth: AuthAction, txService: TransactionService)(
    implicit ec: ExecutionContext
) extends ApiController(cc, auth) {

  def deposit(walletId: Long): Action[JsValue] = authenticated.async(parse.json) { request =>
    withJson[AmountRequest](request) { body =>
      recoverApp(txService.deposit(request.userId, walletId, body, request.clientIp).map(tx => Created(Json.toJson(tx))))
    }
  }

  def withdraw(walletId: Long): Action[JsValue] = authenticated.async(parse.json) { request =>
    withJson[AmountRequest](request) { body =>
      recoverApp(txService.withdraw(request.userId, walletId, body, request.clientIp).map(tx => Created(Json.toJson(tx))))
    }
  }

  def transfer(): Action[JsValue] = authenticated.async(parse.json) { request =>
    withJson[TransferRequest](request) { body =>
      recoverApp(txService.transfer(request.userId, body, request.clientIp).map(tx => Created(Json.toJson(tx))))
    }
  }

  def history(
      walletId: Option[Long],
      txType: Option[String],
      status: Option[String],
      page: Int,
      size: Int
  ): Action[AnyContent] = authenticated.async { request =>
    recoverApp(txService.history(request.userId, walletId, txType, status, page, size).map(p => Ok(Json.toJson(p))))
  }

  def byReference(reference: String): Action[AnyContent] = authenticated.async { request =>
    recoverApp(txService.byReference(request.userId, reference).map(tx => Ok(Json.toJson(tx))))
  }
}
