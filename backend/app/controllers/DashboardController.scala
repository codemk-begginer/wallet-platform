package controllers

import models.JsonFormats._
import play.api.libs.json._
import play.api.mvc._
import repositories.{CurrencyStats, DailyPoint}
import services.{BalanceByCurrency, DashboardService, DashboardSummary}
import utils.AuthAction

import javax.inject.{Inject, Singleton}
import scala.concurrent.ExecutionContext

@Singleton
class DashboardController @Inject() (cc: ControllerComponents, auth: AuthAction, dashboard: DashboardService)(implicit
    ec: ExecutionContext
) extends ApiController(cc, auth) {

  private implicit val balanceWrites: OWrites[BalanceByCurrency] = Json.writes[BalanceByCurrency]
  private implicit val statsWrites: OWrites[CurrencyStats]       = Json.writes[CurrencyStats]
  private implicit val dailyWrites: OWrites[DailyPoint]          = Json.writes[DailyPoint]
  private implicit val summaryWrites: OWrites[DashboardSummary]  = Json.writes[DashboardSummary]

  def summary(): Action[AnyContent] = authenticated.async { request =>
    recoverApp(dashboard.summary(request.userId).map(s => Ok(Json.toJson(s))))
  }

  def audit(page: Int, size: Int): Action[AnyContent] = authenticated.async { request =>
    recoverApp(dashboard.audit(request.userId, page, size).map(p => Ok(Json.toJson(p))))
  }
}
