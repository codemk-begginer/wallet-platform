package services

import models._
import play.api.db.Database
import play.api.{Configuration, Logging}
import repositories.{TransactionRepository, WalletRepository}
import utils.{AppException, DatabaseExecutionContext, ReferenceGenerator}

import java.sql.Connection
import javax.inject.{Inject, Singleton}
import scala.concurrent.Future

@Singleton
class TransactionService @Inject() (
    db: Database,
    wallets: WalletRepository,
    txs: TransactionRepository,
    walletService: WalletService,
    audit: AuditService,
    config: Configuration
)(implicit ec: DatabaseExecutionContext)
    extends Logging {

  private val maxDeposit = BigDecimal(config.get[String]("wallet.maxDepositAmount"))

  /** Échec métier : l'opération est refusée mais tracée avec le statut FAILED. */
  private case class Rejection(
      error: AppException,
      txType: String,
      source: Option[Wallet],
      target: Option[Wallet],
      currency: String
  )

  def deposit(userId: Long, walletId: Long, req: AmountRequest, ip: String): Future[WalletTransaction] = Future {
    val amount = validateAmount(req.amount)
    val outcome = db.withTransaction { implicit c =>
      val wallet = walletService.ownedWallet(userId, walletId, forUpdate = true)
      val reject = (e: AppException) => Left(Rejection(e, TxType.Deposit, None, Some(wallet), wallet.currency))

      if (wallet.status != "ACTIVE") reject(blocked(wallet))
      else if (amount > maxDeposit)
        reject(AppException.unprocessable("DEPOSIT_LIMIT", s"Dépôt maximum autorisé : $maxDeposit ${wallet.currency}"))
      else {
        wallets.updateBalance(wallet.id, wallet.balance + amount)
        val tx = record(TxType.Deposit, None, Some(wallet), amount, wallet.currency, None, req.description, userId)
        audit.log(Some(userId), "DEPOSIT", Some("TRANSACTION"), Some(tx.reference), Some(s"+$amount ${wallet.currency} sur portefeuille ${wallet.id}"), Some(ip))
        Right(tx)
      }
    }
    finish(outcome, amount, req.description, userId, ip)
  }

  def withdraw(userId: Long, walletId: Long, req: AmountRequest, ip: String): Future[WalletTransaction] = Future {
    val amount = validateAmount(req.amount)
    val outcome = db.withTransaction { implicit c =>
      val wallet = walletService.ownedWallet(userId, walletId, forUpdate = true)
      checkDebit(wallet, amount) match {
        case Some(e) => Left(Rejection(e, TxType.Withdrawal, Some(wallet), None, wallet.currency))
        case None =>
          wallets.updateBalance(wallet.id, wallet.balance - amount)
          val tx = record(TxType.Withdrawal, Some(wallet), None, amount, wallet.currency, None, req.description, userId)
          audit.log(Some(userId), "WITHDRAWAL", Some("TRANSACTION"), Some(tx.reference), Some(s"-$amount ${wallet.currency} du portefeuille ${wallet.id}"), Some(ip))
          Right(tx)
      }
    }
    finish(outcome, amount, req.description, userId, ip)
  }

  def transfer(userId: Long, req: TransferRequest, ip: String): Future[WalletTransaction] = Future {
    val amount = validateAmount(req.amount)
    val outcome = db.withTransaction { implicit c =>
      val source   = walletService.ownedWallet(userId, req.sourceWalletId)
      val targetId = resolveTargetId(req, source)
      if (targetId == source.id)
        throw AppException.badRequest("SAME_WALLET", "Le portefeuille source et le destinataire doivent être différents")

      // Verrouillage dans l'ordre croissant des identifiants pour éviter les interblocages.
      val locked = Seq(source.id, targetId).sorted.map(id => id -> wallets.findByIdForUpdate(id)).toMap
      val src    = locked(source.id).get
      val tgt    = locked(targetId).getOrElse(throw AppException.notFound("TARGET_NOT_FOUND", "Portefeuille destinataire introuvable"))
      val reject = (e: AppException) => Left(Rejection(e, TxType.Transfer, Some(src), Some(tgt), src.currency))

      if (tgt.status != "ACTIVE") reject(AppException.unprocessable("TARGET_BLOCKED", "Le portefeuille destinataire est bloqué"))
      else if (tgt.currency != src.currency)
        reject(AppException.unprocessable("CURRENCY_MISMATCH", s"Devises différentes (${src.currency} / ${tgt.currency})"))
      else checkDebit(src, amount) match {
        case Some(e) => reject(e)
        case None =>
          wallets.updateBalance(src.id, src.balance - amount)
          wallets.updateBalance(tgt.id, tgt.balance + amount)
          val tx = record(TxType.Transfer, Some(src), Some(tgt), amount, src.currency, None, req.description, userId)
          audit.log(Some(userId), "TRANSFER", Some("TRANSACTION"), Some(tx.reference), Some(s"$amount ${src.currency} : portefeuille ${src.id} -> ${tgt.id}"), Some(ip))
          if (tgt.userId != userId)
            audit.log(Some(tgt.userId), "TRANSFER_RECEIVED", Some("TRANSACTION"), Some(tx.reference), Some(s"+$amount ${src.currency} sur portefeuille ${tgt.id}"), None)
          Right(tx)
      }
    }
    finish(outcome, amount, req.description, userId, ip)
  }

  def history(
      userId: Long,
      walletId: Option[Long],
      txType: Option[String],
      status: Option[String],
      page: Int,
      size: Int
  ): Future[Page[WalletTransaction]] = Future {
    val t = txType.map(_.toUpperCase).filter(_.nonEmpty)
    val s = status.map(_.toUpperCase).filter(_.nonEmpty)
    if (t.exists(v => !TxType.all.contains(v))) throw AppException.badRequest("INVALID_FILTER", "Type d'opération inconnu")
    if (s.exists(v => !TxStatus.all.contains(v))) throw AppException.badRequest("INVALID_FILTER", "Statut inconnu")
    val safePage = math.max(page, 0)
    val safeSize = math.min(math.max(size, 1), 100)
    db.withConnection { implicit c =>
      val (items, total) = txs.search(userId, walletId, t, s, safePage, safeSize)
      Page(items, safePage, safeSize, total)
    }
  }

  def byReference(userId: Long, reference: String): Future[WalletTransaction] = Future {
    db.withConnection { implicit c =>
      txs.findVisibleByReference(userId, reference.trim.toUpperCase)
        .getOrElse(throw AppException.notFound("TX_NOT_FOUND", "Aucune opération avec cette référence"))
    }
  }

  private def validateAmount(amount: BigDecimal): BigDecimal = {
    if (amount <= 0) throw AppException.badRequest("INVALID_AMOUNT", "Le montant doit être strictement positif")
    if (amount.scale > 2) throw AppException.badRequest("INVALID_AMOUNT", "Le montant ne peut avoir plus de 2 décimales")
    amount
  }

  private def blocked(w: Wallet) = AppException.unprocessable("WALLET_BLOCKED", s"Le portefeuille « ${w.name} » est bloqué")

  /** Contrôles avant tout débit : statut, plafond par opération, plafond journalier, solde. */
  private def checkDebit(w: Wallet, amount: BigDecimal)(implicit c: Connection): Option[AppException] =
    if (w.status != "ACTIVE") Some(blocked(w))
    else if (amount > w.perTransactionLimit)
      Some(AppException.unprocessable("PER_TX_LIMIT", s"Plafond par opération dépassé (${w.perTransactionLimit} ${w.currency})"))
    else {
      val usedToday = txs.dailyOutgoing(w.id)
      if (usedToday + amount > w.dailyLimit)
        Some(AppException.unprocessable("DAILY_LIMIT", s"Plafond journalier dépassé : ${(w.dailyLimit - usedToday).max(0)} ${w.currency} restants aujourd'hui"))
      else if (amount > w.balance)
        Some(AppException.unprocessable("INSUFFICIENT_FUNDS", s"Solde insuffisant (${w.balance} ${w.currency})"))
      else None
    }

  private def resolveTargetId(req: TransferRequest, source: Wallet)(implicit c: Connection): Long =
    (req.targetWalletId, req.recipientEmail.map(_.trim.toLowerCase).filter(_.nonEmpty)) match {
      case (Some(id), _) => id
      case (None, Some(email)) =>
        wallets
          .findDefaultWalletOfUser(email, source.currency)
          .map(_.id)
          .getOrElse(throw AppException.notFound("TARGET_NOT_FOUND", s"Aucun portefeuille actif en ${source.currency} pour $email"))
      case _ => throw AppException.badRequest("TARGET_REQUIRED", "Indiquez un portefeuille destinataire ou l'email du bénéficiaire")
    }

  private def record(
      txType: String,
      source: Option[Wallet],
      target: Option[Wallet],
      amount: BigDecimal,
      currency: String,
      failure: Option[String],
      description: Option[String],
      userId: Long
  )(implicit c: Connection): WalletTransaction = {
    val tx = txs.insert(
      ReferenceGenerator.next(),
      txType,
      source.map(_.id),
      target.map(_.id),
      amount,
      currency,
      if (failure.isEmpty) TxStatus.Success else TxStatus.Failed,
      failure,
      description.map(_.trim.take(255)).filter(_.nonEmpty),
      userId
    )
    logger.info(s"[TX] ${tx.reference} ${tx.txType} ${tx.status} $amount $currency src=${tx.sourceWalletId} tgt=${tx.targetWalletId} by=$userId")
    tx
  }

  /** La transaction SQL principale a été annulée : on trace l'échec dans une nouvelle transaction, puis on lève l'erreur. */
  private def finish(
      outcome: Either[Rejection, WalletTransaction],
      amount: BigDecimal,
      description: Option[String],
      userId: Long,
      ip: String
  ): WalletTransaction = outcome match {
    case Right(tx) => tx
    case Left(r) =>
      val failed = db.withTransaction { implicit c =>
        val tx = record(r.txType, r.source, r.target, amount, r.currency, Some(r.error.message), description, userId)
        audit.log(Some(userId), "TX_FAILED", Some("TRANSACTION"), Some(tx.reference), Some(s"${r.txType} refusé : ${r.error.code}"), Some(ip))
        tx
      }
      throw r.error.copy(reference = Some(failed.reference))
    }
}
