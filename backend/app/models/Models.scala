package models

import play.api.libs.json._

import java.nio.file.Path
import java.time.{Instant, LocalDate}

object KycStatus {
  val Pending  = "PENDING"
  val Verified = "VERIFIED"
  val Rejected = "REJECTED"
  val all      = Set(Pending, Verified, Rejected)
}

object IdDocType {
  val Cni           = "CNI"
  val Passport      = "PASSPORT"
  val ResidenceCard = "RESIDENCE_CARD"
  val DriverLicense = "DRIVER_LICENSE"
  val all           = Set(Cni, Passport, ResidenceCard, DriverLicense)
}

case class User(
    id: Long,
    email: String,
    fullName: String,
    passwordHash: String,
    createdAt: Instant,
    phone: Option[String] = None,
    birthDate: Option[LocalDate] = None,
    birthPlace: Option[String] = None,
    nationality: Option[String] = None,
    country: Option[String] = None,
    city: Option[String] = None,
    address: Option[String] = None,
    profession: Option[String] = None,
    fundsSource: Option[String] = None,
    idType: Option[String] = None,
    idNumberHash: Option[String] = None,
    idNumberMasked: Option[String] = None,
    idIssueDate: Option[LocalDate] = None,
    idExpiryDate: Option[LocalDate] = None,
    idFrontPath: Option[String] = None,
    idBackPath: Option[String] = None,
    selfiePath: Option[String] = None,
    pinHash: Option[String] = None,
    kycStatus: String = KycStatus.Pending,
    termsAcceptedAt: Option[Instant] = None,
    role: String = Role.User,
    kycReviewedAt: Option[Instant] = None,
    kycRejectionReason: Option[String] = None
)

object Role {
  val User  = "USER"
  val Admin = "ADMIN"
}

case class Wallet(
    id: Long,
    userId: Long,
    name: String,
    currency: String,
    balance: BigDecimal,
    perTransactionLimit: BigDecimal,
    dailyLimit: BigDecimal,
    status: String,
    createdAt: Instant,
    blockedByAdmin: Boolean = false
)

case class WalletTransaction(
    id: Long,
    reference: String,
    txType: String,
    sourceWalletId: Option[Long],
    targetWalletId: Option[Long],
    amount: BigDecimal,
    currency: String,
    status: String,
    failureReason: Option[String],
    description: Option[String],
    initiatedBy: Long,
    createdAt: Instant
)

case class AuditLog(
    id: Long,
    userId: Option[Long],
    action: String,
    entityType: Option[String],
    entityId: Option[String],
    details: Option[String],
    ipAddress: Option[String],
    createdAt: Instant
)

object TxType {
  val Deposit    = "DEPOSIT"
  val Withdrawal = "WITHDRAWAL"
  val Transfer   = "TRANSFER"
  val all        = Set(Deposit, Withdrawal, Transfer)
}

object TxStatus {
  val Success = "SUCCESS"
  val Failed  = "FAILED"
  val all     = Set(Success, Failed)
}

case class RegisterRequest(email: String, fullName: String, password: String)

case class RegisterKycRequest(
    firstName: String,
    lastName: String,
    email: String,
    phone: String,
    password: String,
    pin: String,
    birthDate: String,
    birthPlace: String,
    nationality: String,
    country: String,
    city: String,
    address: String,
    profession: Option[String],
    fundsSource: Option[String],
    idType: String,
    idNumber: String,
    idIssueDate: String,
    idExpiryDate: String,
    consentAccepted: Boolean,
    idFront: Option[Path],
    idBack: Option[Path],
    selfie: Option[Path]
)

case class LoginRequest(email: String, password: String)
case class CreateWalletRequest(name: String, currency: Option[String])
case class UpdateLimitsRequest(perTransactionLimit: BigDecimal, dailyLimit: BigDecimal)
case class AmountRequest(amount: BigDecimal, description: Option[String])
case class TransferRequest(
    sourceWalletId: Long,
    targetWalletId: Option[Long],
    recipientEmail: Option[String],
    amount: BigDecimal,
    description: Option[String]
)

case class UserView(
    id: Long,
    email: String,
    fullName: String,
    createdAt: Instant,
    phone: Option[String],
    birthDate: Option[String],
    birthPlace: Option[String],
    nationality: Option[String],
    country: Option[String],
    city: Option[String],
    address: Option[String],
    profession: Option[String],
    fundsSource: Option[String],
    idType: Option[String],
    idNumberMasked: Option[String],
    idIssueDate: Option[String],
    idExpiryDate: Option[String],
    kycStatus: String,
    role: String,
    kycReviewedAt: Option[Instant],
    kycRejectionReason: Option[String],
    hasPin: Boolean,
    hasIdFront: Boolean,
    hasIdBack: Boolean,
    hasSelfie: Boolean
)

object UserView {
  def from(u: User): UserView = UserView(
    id = u.id,
    email = u.email,
    fullName = u.fullName,
    createdAt = u.createdAt,
    phone = u.phone,
    birthDate = u.birthDate.map(_.toString),
    birthPlace = u.birthPlace,
    nationality = u.nationality,
    country = u.country,
    city = u.city,
    address = u.address,
    profession = u.profession,
    fundsSource = u.fundsSource,
    idType = u.idType,
    idNumberMasked = u.idNumberMasked,
    idIssueDate = u.idIssueDate.map(_.toString),
    idExpiryDate = u.idExpiryDate.map(_.toString),
    kycStatus = u.kycStatus,
    role = u.role,
    kycReviewedAt = u.kycReviewedAt,
    kycRejectionReason = u.kycRejectionReason,
    hasPin = u.pinHash.isDefined,
    hasIdFront = u.idFrontPath.isDefined,
    hasIdBack = u.idBackPath.isDefined,
    hasSelfie = u.selfiePath.isDefined
  )
}

case class Page[A](items: Seq[A], page: Int, size: Int, total: Long)

case class TxParty(walletId: Long, walletName: String, ownerId: Long, ownerName: String, ownerEmail: String)
case class TxInitiator(id: Long, fullName: String, email: String)
case class AdminTransactionView(transaction: WalletTransaction, source: Option[TxParty], target: Option[TxParty], initiator: TxInitiator)

case class AdminUserRow(
    id: Long,
    email: String,
    fullName: String,
    role: String,
    kycStatus: String,
    phone: Option[String],
    country: Option[String],
    city: Option[String],
    createdAt: Instant,
    walletCount: Long,
    blockedWalletCount: Long,
    transactionCount: Long,
    lastActivityAt: Option[Instant]
)

case class AdminAuditRow(log: AuditLog, userEmail: Option[String], userName: Option[String])

case class AdminUserDetail(user: UserView, wallets: Seq[Wallet], recentTransactions: Seq[AdminTransactionView])

case class KycReviewRequest(status: String, reason: Option[String])
case class StatusRequest(status: String)

object JsonFormats {
  implicit val userViewWrites: OWrites[UserView] = OWrites { u =>
    Json.obj(
      "id"                 -> u.id,
      "email"              -> u.email,
      "fullName"           -> u.fullName,
      "createdAt"          -> u.createdAt,
      "phone"              -> u.phone,
      "birthDate"          -> u.birthDate,
      "birthPlace"         -> u.birthPlace,
      "nationality"        -> u.nationality,
      "country"            -> u.country,
      "city"               -> u.city,
      "address"            -> u.address,
      "profession"         -> u.profession,
      "fundsSource"        -> u.fundsSource,
      "idType"             -> u.idType,
      "idNumberMasked"     -> u.idNumberMasked,
      "idIssueDate"        -> u.idIssueDate,
      "idExpiryDate"       -> u.idExpiryDate,
      "kycStatus"          -> u.kycStatus,
      "role"               -> u.role,
      "kycReviewedAt"      -> u.kycReviewedAt,
      "kycRejectionReason" -> u.kycRejectionReason,
      "hasPin"             -> u.hasPin,
      "hasIdFront"         -> u.hasIdFront,
      "hasIdBack"          -> u.hasIdBack,
      "hasSelfie"          -> u.hasSelfie
    ).fields.filterNot(_._2 == JsNull).foldLeft(Json.obj())(_ + _)
  }
  implicit val walletWrites: OWrites[Wallet]                 = Json.writes[Wallet]
  implicit val txWrites: OWrites[WalletTransaction]          = Json.writes[WalletTransaction]
  implicit val auditWrites: OWrites[AuditLog]                = Json.writes[AuditLog]
  implicit val registerReads: Reads[RegisterRequest]         = Json.reads[RegisterRequest]
  implicit val loginReads: Reads[LoginRequest]               = Json.reads[LoginRequest]
  implicit val createWalletReads: Reads[CreateWalletRequest] = Json.reads[CreateWalletRequest]
  implicit val limitsReads: Reads[UpdateLimitsRequest]       = Json.reads[UpdateLimitsRequest]
  implicit val amountReads: Reads[AmountRequest]             = Json.reads[AmountRequest]
  implicit val transferReads: Reads[TransferRequest]         = Json.reads[TransferRequest]
  implicit val kycReviewReads: Reads[KycReviewRequest]       = Json.reads[KycReviewRequest]
  implicit val statusReads: Reads[StatusRequest]             = Json.reads[StatusRequest]

  implicit val txPartyWrites: OWrites[TxParty]               = Json.writes[TxParty]
  implicit val txInitiatorWrites: OWrites[TxInitiator]       = Json.writes[TxInitiator]
  implicit val adminTxWrites: OWrites[AdminTransactionView]  = Json.writes[AdminTransactionView]
  implicit val adminUserRowWrites: OWrites[AdminUserRow]     = Json.writes[AdminUserRow]
  implicit val adminAuditWrites: OWrites[AdminAuditRow]      = Json.writes[AdminAuditRow]
  implicit val adminUserDetailWrites: OWrites[AdminUserDetail] = Json.writes[AdminUserDetail]

  implicit def pageWrites[A: Writes]: OWrites[Page[A]] = OWrites { p =>
    Json.obj("items" -> p.items, "page" -> p.page, "size" -> p.size, "total" -> p.total)
  }
}
