package services

import models._
import play.api.Configuration
import play.api.db.Database
import repositories.WalletRepository
import utils.{AppException, DatabaseExecutionContext}

import java.sql.Connection
import javax.inject.{Inject, Singleton}
import scala.concurrent.Future

@Singleton
class WalletService @Inject() (
    db: Database,
    wallets: WalletRepository,
    audit: AuditService,
    config: Configuration
)(implicit ec: DatabaseExecutionContext) {

  val SupportedCurrencies: Set[String] = Set("XAF", "EUR", "USD")
  val MaxLimit: BigDecimal             = BigDecimal(1000000)

  private val maxWallets        = config.get[Int]("wallet.maxWalletsPerUser")
  private val defaultPerTxLimit = BigDecimal(config.get[String]("wallet.defaultPerTransactionLimit"))
  private val defaultDailyLimit = BigDecimal(config.get[String]("wallet.defaultDailyLimit"))

  def list(userId: Long): Future[List[Wallet]] = Future {
    db.withConnection(implicit c => wallets.listByUser(userId))
  }

  def get(userId: Long, walletId: Long): Future[Wallet] = Future {
    db.withConnection(implicit c => ownedWallet(userId, walletId))
  }

  def create(userId: Long, req: CreateWalletRequest, ip: String): Future[Wallet] = Future {
    val name     = req.name.trim
    val currency = req.currency.map(_.trim.toUpperCase).getOrElse("XAF")
    if (name.isEmpty || name.length > 100)
      throw AppException.badRequest("INVALID_NAME", "Le nom du portefeuille doit contenir entre 1 et 100 caractères")
    if (!SupportedCurrencies.contains(currency))
      throw AppException.badRequest("INVALID_CURRENCY", s"Devise non supportée (${SupportedCurrencies.mkString(", ")})")

    db.withTransaction { implicit c =>
      if (wallets.countByUser(userId) >= maxWallets)
        throw AppException.unprocessable("WALLET_QUOTA", s"Nombre maximum de portefeuilles atteint ($maxWallets)")
      val wallet = wallets.insert(userId, name, currency, defaultPerTxLimit, defaultDailyLimit)
      audit.log(Some(userId), "WALLET_CREATED", Some("WALLET"), Some(wallet.id.toString), Some(s"$name ($currency)"), Some(ip))
      wallet
    }
  }

  def updateLimits(userId: Long, walletId: Long, req: UpdateLimitsRequest, ip: String): Future[Wallet] = Future {
    if (req.perTransactionLimit <= 0 || req.dailyLimit <= 0)
      throw AppException.badRequest("INVALID_LIMIT", "Les plafonds doivent être strictement positifs")
    if (req.perTransactionLimit > req.dailyLimit)
      throw AppException.badRequest("INVALID_LIMIT", "Le plafond par opération ne peut pas dépasser le plafond journalier")
    if (req.dailyLimit > MaxLimit)
      throw AppException.badRequest("INVALID_LIMIT", s"Le plafond journalier ne peut pas dépasser $MaxLimit")

    db.withTransaction { implicit c =>
      val before = ownedWallet(userId, walletId, forUpdate = true)
      wallets.updateLimits(walletId, req.perTransactionLimit, req.dailyLimit)
      audit.log(
        Some(userId),
        "LIMITS_UPDATED",
        Some("WALLET"),
        Some(walletId.toString),
        Some(
          s"par opération ${before.perTransactionLimit} -> ${req.perTransactionLimit}, " +
            s"journalier ${before.dailyLimit} -> ${req.dailyLimit}"
        ),
        Some(ip)
      )
      wallets.findById(walletId).get
    }
  }

  def updateStatus(userId: Long, walletId: Long, status: String, ip: String): Future[Wallet] = Future {
    if (!Set("ACTIVE", "BLOCKED").contains(status))
      throw AppException.badRequest("INVALID_STATUS", "Statut attendu : ACTIVE ou BLOCKED")
    db.withTransaction { implicit c =>
      val before = ownedWallet(userId, walletId, forUpdate = true)
      if (before.blockedByAdmin && status == "ACTIVE")
        throw AppException.forbidden("BLOCKED_BY_ADMIN", "Ce portefeuille a été bloqué par un administrateur : seul un administrateur peut le débloquer")
      wallets.updateStatus(walletId, status)
      audit.log(Some(userId), "WALLET_STATUS_CHANGED", Some("WALLET"), Some(walletId.toString), Some(s"${before.status} -> $status"), Some(ip))
      wallets.findById(walletId).get
    }
  }

  private[services] def ownedWallet(userId: Long, walletId: Long, forUpdate: Boolean = false)(implicit
      c: Connection
  ): Wallet = {
    val found = if (forUpdate) wallets.findByIdForUpdate(walletId) else wallets.findById(walletId)
    found.filter(_.userId == userId).getOrElse(throw AppException.notFound("WALLET_NOT_FOUND", "Portefeuille introuvable"))
  }
}
