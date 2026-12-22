package services

import models._
import play.api.db.Database
import repositories.{AuditRepository, CurrencyStats, DailyPoint, TransactionRepository, WalletRepository}
import utils.DatabaseExecutionContext

import javax.inject.{Inject, Singleton}
import scala.concurrent.Future

case class BalanceByCurrency(currency: String, total: BigDecimal, walletCount: Int)

case class DashboardSummary(
    balances: Seq[BalanceByCurrency],
    walletCount: Int,
    blockedWalletCount: Int,
    last30Days: Seq[CurrencyStats],
    daily: Seq[DailyPoint],
    recent: Seq[WalletTransaction]
)

@Singleton
class DashboardService @Inject() (
    db: Database,
    wallets: WalletRepository,
    txs: TransactionRepository,
    auditRepo: AuditRepository
)(implicit ec: DatabaseExecutionContext) {

  def summary(userId: Long): Future[DashboardSummary] = Future {
    db.withConnection { implicit c =>
      val ws = wallets.listByUser(userId)
      val balances = ws
        .groupBy(_.currency)
        .map { case (cur, list) => BalanceByCurrency(cur, list.map(_.balance).sum, list.size) }
        .toSeq
        .sortBy(_.currency)
      DashboardSummary(
        balances = balances,
        walletCount = ws.size,
        blockedWalletCount = ws.count(_.status == "BLOCKED"),
        last30Days = txs.statsByCurrency(userId, 30),
        daily = txs.dailySeries(userId, 7),
        recent = txs.recent(userId, 5)
      )
    }
  }

  def audit(userId: Long, page: Int, size: Int): Future[Page[AuditLog]] = Future {
    val safePage = math.max(page, 0)
    val safeSize = math.min(math.max(size, 1), 200)
    db.withConnection { implicit c =>
      val (items, total) = auditRepo.listByUser(userId, safePage, safeSize)
      Page(items, safePage, safeSize, total)
    }
  }
}
