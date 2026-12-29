package controllers

import models.JsonFormats._
import models._
import play.api.libs.json._
import play.api.mvc._
import repositories.{PlatformBalance, PlatformCounters, PlatformCurrencyStats, PlatformDayPoint}
import services.{AdminOverview, AdminService}
import utils.{AdminAction, AuthAction}

import javax.inject.{Inject, Singleton}
import scala.concurrent.ExecutionContext

@Singleton
class AdminController @Inject() (cc: ControllerComponents, auth: AuthAction, adminAction: AdminAction, adminService: AdminService)(
    implicit ec: ExecutionContext
) extends ApiController(cc, auth) {

  private implicit val countersWrites: OWrites[PlatformCounters]   = Json.writes[PlatformCounters]
  private implicit val balanceWrites: OWrites[PlatformBalance]     = Json.writes[PlatformBalance]
  private implicit val statsWrites: OWrites[PlatformCurrencyStats] = Json.writes[PlatformCurrencyStats]
  private implicit val dayWrites: OWrites[PlatformDayPoint]        = Json.writes[PlatformDayPoint]
  private implicit val overviewWrites: OWrites[AdminOverview]      = Json.writes[AdminOverview]

  private def clientIp(request: RequestHeader): String = request.headers.get("X-Forwarded-For").getOrElse(request.remoteAddress)

  def overview(): Action[AnyContent] = adminAction.async {
    recoverApp(adminService.overview().map(o => Ok(Json.toJson(o))))
  }

  def transactions(
      q: Option[String],
      txType: Option[String],
      status: Option[String],
      currency: Option[String],
      userId: Option[Long],
      from: Option[String],
      to: Option[String],
      page: Int,
      size: Int
  ): Action[AnyContent] = adminAction.async {
    recoverApp(adminService.transactions(q, txType, status, currency, userId, from, to, page, size).map { r =>
      val volumes = r.volumes.map { case (cur, vol, n) => Json.obj("currency" -> cur, "volume" -> vol, "count" -> n) }
      Ok(Json.toJsObject(r.page) + ("volumes" -> JsArray(volumes)))
    })
  }

  def users(q: Option[String], kyc: Option[String], role: Option[String], page: Int, size: Int): Action[AnyContent] =
    adminAction.async {
      recoverApp(adminService.users(q, kyc, role, page, size).map(p => Ok(Json.toJson(p))))
    }

  def user(id: Long): Action[AnyContent] = adminAction.async {
    recoverApp(adminService.userDetail(id).map(d => Ok(Json.toJson(d))))
  }

  def reviewKyc(id: Long): Action[JsValue] = adminAction.async(parse.json) { request =>
    withJson[KycReviewRequest](request) { body =>
      recoverApp(adminService.reviewKyc(request.userId, id, body, clientIp(request)).map(u => Ok(Json.toJson(u))))
    }
  }

  def kycDocument(id: Long, kind: String): Action[AnyContent] = adminAction.async {
    recoverApp(adminService.kycDocument(id, kind).map { case (path, mime) =>
      Ok.sendPath(path, inline = true).as(mime).withHeaders("Cache-Control" -> "no-store, private")
    })
  }

  def updateWalletStatus(id: Long): Action[JsValue] = adminAction.async(parse.json) { request =>
    withJson[StatusRequest](request) { body =>
      recoverApp(adminService.updateWalletStatus(request.userId, id, body.status, clientIp(request)).map(w => Ok(Json.toJson(w))))
    }
  }

  def audit(q: Option[String], action: Option[String], page: Int, size: Int): Action[AnyContent] = adminAction.async {
    recoverApp(adminService.audit(q, action, page, size).map { case (p, actions) =>
      Ok(Json.toJsObject(p) + ("actions" -> Json.toJson(actions)))
    })
  }
}
