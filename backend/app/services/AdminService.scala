package services

import models._
import play.api.db.Database
import repositories._
import utils.{AppException, DatabaseExecutionContext, KycStorageService}

import java.nio.file.Path
import java.time.LocalDate
import javax.inject.{Inject, Singleton}
import scala.concurrent.Future
import scala.util.Try

case class AdminOverview(
    counters: PlatformCounters,
    balances: Seq[PlatformBalance],
    last30Days: Seq[PlatformCurrencyStats],
    daily: Seq[PlatformDayPoint],
    recent: Seq[AdminTransactionView]
)

case class AdminTransactionPage(page: Page[AdminTransactionView], volumes: Seq[(String, BigDecimal, Long)])

@Singleton
class AdminService @Inject() (
    db: Database,
    admin: AdminRepository,
    users: UserRepository,
    wallets: WalletRepository,
    audit: AuditService,
    kycStorage: KycStorageService
)(implicit ec: DatabaseExecutionContext) {

  def overview(): Future[AdminOverview] = Future {
    db.withConnection { implicit c =>
      AdminOverview(
        counters = admin.counters(),
        balances = admin.balances(),
        last30Days = admin.currencyStats(30),
        daily = admin.dailySeries(7),
        recent = admin.transactions(AdminTxFilters(None, None, None, None, None, None, None), 0, 8)._1
      )
    }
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
  ): Future[AdminTransactionPage] = Future {
    val t = clean(txType).map(_.toUpperCase)
    val s = clean(status).map(_.toUpperCase)
    if (t.exists(v => !TxType.all.contains(v))) throw AppException.badRequest("INVALID_FILTER", "Type d'opération inconnu")
    if (s.exists(v => !TxStatus.all.contains(v))) throw AppException.badRequest("INVALID_FILTER", "Statut inconnu")
    val fromDate = clean(from).map(validDate)
    val toDate   = clean(to).map(validDate)
    val filters  = AdminTxFilters(clean(q), t, s, clean(currency).map(_.toUpperCase), userId, fromDate, toDate)
    val (p, sz)  = paging(page, size, 100)
    db.withConnection { implicit c =>
      val (items, total) = admin.transactions(filters, p, sz)
      AdminTransactionPage(Page(items, p, sz, total), admin.transactionVolumes(filters))
    }
  }

  def users(q: Option[String], kyc: Option[String], role: Option[String], page: Int, size: Int): Future[Page[AdminUserRow]] =
    Future {
      val k = clean(kyc).map(_.toUpperCase)
      val r = clean(role).map(_.toUpperCase)
      if (k.exists(v => !KycStatus.all.contains(v))) throw AppException.badRequest("INVALID_FILTER", "Statut KYC inconnu")
      if (r.exists(v => v != Role.User && v != Role.Admin)) throw AppException.badRequest("INVALID_FILTER", "Rôle inconnu")
      val (p, sz) = paging(page, size, 100)
      db.withConnection { implicit c =>
        val (items, total) = admin.users(clean(q), k, r, p, sz)
        Page(items, p, sz, total)
      }
    }

  def userDetail(userId: Long): Future[AdminUserDetail] = Future {
    db.withConnection { implicit c =>
      val user = users.findById(userId).getOrElse(throw AppException.notFound("USER_NOT_FOUND", "Utilisateur introuvable"))
      val recent = admin.transactions(AdminTxFilters(None, None, None, None, Some(userId), None, None), 0, 20)._1
      AdminUserDetail(UserView.from(user), wallets.listByUser(userId), recent)
    }
  }

  def reviewKyc(adminId: Long, userId: Long, req: KycReviewRequest, ip: String): Future[UserView] = Future {
    val status = req.status.trim.toUpperCase
    val reason = req.reason.map(_.trim).filter(_.nonEmpty)
    if (status != KycStatus.Verified && status != KycStatus.Rejected)
      throw AppException.badRequest("INVALID_STATUS", "Décision attendue : VERIFIED ou REJECTED")
    if (status == KycStatus.Rejected && reason.forall(_.length < 5))
      throw AppException.badRequest("REASON_REQUIRED", "Indiquez le motif du refus (5 caractères minimum)")

    db.withTransaction { implicit c =>
      val user = users.findById(userId).getOrElse(throw AppException.notFound("USER_NOT_FOUND", "Utilisateur introuvable"))
      if (user.role == Role.Admin)
        throw AppException.unprocessable("ADMIN_ACCOUNT", "Le KYC d'un compte administrateur ne se révise pas")
      users.updateKycReview(userId, status, if (status == KycStatus.Rejected) reason.map(_.take(255)) else None, adminId)
      val verdict = if (status == KycStatus.Verified) "validé" else s"refusé : ${reason.getOrElse("")}"
      audit.log(Some(adminId), s"ADMIN_KYC_$status", Some("USER"), Some(userId.toString), Some(s"${user.email} — KYC $verdict"), Some(ip))
      audit.log(Some(userId), s"KYC_$status", Some("USER"), Some(userId.toString), Some(s"Dossier KYC $verdict"), None)
      UserView.from(users.findById(userId).get)
    }
  }

  def kycDocument(userId: Long, kind: String): Future[(Path, String)] = Future {
    val relPath = db.withConnection { implicit c =>
      val user = users.findById(userId).getOrElse(throw AppException.notFound("USER_NOT_FOUND", "Utilisateur introuvable"))
      kind match {
        case "front"  => user.idFrontPath
        case "back"   => user.idBackPath
        case "selfie" => user.selfiePath
        case _        => throw AppException.badRequest("INVALID_DOCUMENT_KIND", "Type de document invalide.")
      }
    }
    kycStorage
      .resolveDocument(relPath.getOrElse(throw AppException.notFound("DOCUMENT_NOT_FOUND", "Document introuvable.")))
      .getOrElse(throw AppException.notFound("DOCUMENT_NOT_FOUND", "Fichier introuvable."))
  }

  def updateWalletStatus(adminId: Long, walletId: Long, status: String, ip: String): Future[Wallet] = Future {
    val next = status.trim.toUpperCase
    if (next != "ACTIVE" && next != "BLOCKED") throw AppException.badRequest("INVALID_STATUS", "Statut attendu : ACTIVE ou BLOCKED")
    db.withTransaction { implicit c =>
      val w = wallets.findByIdForUpdate(walletId).getOrElse(throw AppException.notFound("WALLET_NOT_FOUND", "Portefeuille introuvable"))
      if (w.status != next || w.blockedByAdmin != (next == "BLOCKED")) {
        wallets.updateStatusByAdmin(walletId, next)
        val verb = if (next == "BLOCKED") "bloqué" else "débloqué"
        audit.log(Some(adminId), s"ADMIN_WALLET_$next", Some("WALLET"), Some(walletId.toString), Some(s"« ${w.name} » (utilisateur ${w.userId}) $verb"), Some(ip))
        audit.log(Some(w.userId), s"WALLET_${next}_BY_ADMIN", Some("WALLET"), Some(walletId.toString), Some(s"Portefeuille « ${w.name} » $verb par un administrateur"), None)
      }
      wallets.findById(walletId).get
    }
  }

  def audit(q: Option[String], action: Option[String], page: Int, size: Int): Future[(Page[AdminAuditRow], Seq[String])] =
    Future {
      val (p, sz) = paging(page, size, 200)
      db.withConnection { implicit c =>
        val (items, total) = admin.audit(clean(q), clean(action).map(_.toUpperCase), p, sz)
        (Page(items, p, sz, total), admin.auditActions())
      }
    }

  private def clean(v: Option[String]): Option[String] = v.map(_.trim).filter(_.nonEmpty)

  private def paging(page: Int, size: Int, max: Int): (Int, Int) = (math.max(page, 0), math.min(math.max(size, 1), max))

  private def validDate(raw: String): String =
    Try(LocalDate.parse(raw)).map(_.toString).getOrElse(throw AppException.badRequest("INVALID_DATE", s"Date invalide : $raw (format AAAA-MM-JJ)"))
}
