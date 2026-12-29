package repositories

import anorm.SqlParser._
import anorm._
import models.{KycStatus, Role, User}

import java.sql.{Connection, Date => SqlDate, Timestamp}
import java.time.{Instant, LocalDate}
import javax.inject.Singleton

case class NewKycUserData(
    email: String,
    fullName: String,
    passwordHash: String,
    phone: String,
    birthDate: LocalDate,
    birthPlace: String,
    nationality: String,
    country: String,
    city: String,
    address: String,
    profession: Option[String],
    fundsSource: Option[String],
    idType: String,
    idNumberHash: String,
    idNumberMasked: String,
    idIssueDate: LocalDate,
    idExpiryDate: LocalDate,
    pinHash: String,
    termsAcceptedAt: Instant
)

@Singleton
class UserRepository {

  private val parser: RowParser[User] = for {
    id              <- long("id")
    email           <- str("email")
    fullName        <- str("full_name")
    passwordHash    <- str("password_hash")
    createdAt       <- get[Instant]("created_at")
    phone           <- str("phone").?
    birthDate       <- date("birth_date").?
    birthPlace      <- str("birth_place").?
    nationality     <- str("nationality").?
    country         <- str("country").?
    city            <- str("city").?
    address         <- str("address").?
    profession      <- str("profession").?
    fundsSource     <- str("funds_source").?
    idType          <- str("id_type").?
    idNumberHash    <- str("id_number_hash").?
    idNumberMasked  <- str("id_number_masked").?
    idIssueDate     <- date("id_issue_date").?
    idExpiryDate    <- date("id_expiry_date").?
    idFrontPath     <- str("id_front_path").?
    idBackPath      <- str("id_back_path").?
    selfiePath      <- str("selfie_path").?
    pinHash         <- str("pin_hash").?
    kycStatus       <- str("kyc_status").?
    termsAcceptedAt <- get[Option[Instant]]("terms_accepted_at")
    role            <- str("role").?
    kycReviewedAt   <- get[Option[Instant]]("kyc_reviewed_at")
    kycRejection    <- str("kyc_rejection_reason").?
  } yield User(
    id = id,
    email = email,
    fullName = fullName,
    passwordHash = passwordHash,
    createdAt = createdAt,
    phone = phone,
    birthDate = birthDate.map(d => new SqlDate(d.getTime).toLocalDate),
    birthPlace = birthPlace,
    nationality = nationality,
    country = country,
    city = city,
    address = address,
    profession = profession,
    fundsSource = fundsSource,
    idType = idType,
    idNumberHash = idNumberHash,
    idNumberMasked = idNumberMasked,
    idIssueDate = idIssueDate.map(d => new SqlDate(d.getTime).toLocalDate),
    idExpiryDate = idExpiryDate.map(d => new SqlDate(d.getTime).toLocalDate),
    idFrontPath = idFrontPath,
    idBackPath = idBackPath,
    selfiePath = selfiePath,
    pinHash = pinHash,
    kycStatus = kycStatus.getOrElse(KycStatus.Pending),
    termsAcceptedAt = termsAcceptedAt,
    role = role.getOrElse(Role.User),
    kycReviewedAt = kycReviewedAt,
    kycRejectionReason = kycRejection
  )

  def nextId()(implicit c: Connection): Long =
    SQL"SELECT app_users_seq.NEXTVAL FROM DUAL".as(scalar[Long].single)

  def insert(email: String, fullName: String, passwordHash: String)(implicit c: Connection): User = {
    val id = nextId()
    SQL"""INSERT INTO app_users (id, email, full_name, password_hash, kyc_status)
          VALUES ($id, $email, $fullName, $passwordHash, ${KycStatus.Pending})""".executeUpdate()
    findById(id).get
  }

  def insertKyc(id: Long, d: NewKycUserData, frontPath: String, backPath: Option[String], selfiePath: Option[String])(
      implicit c: Connection
  ): User = {
    SQL"""INSERT INTO app_users (
            id, email, full_name, password_hash,
            phone, birth_date, birth_place, nationality, country, city, address,
            profession, funds_source, id_type, id_number_hash, id_number_masked,
            id_issue_date, id_expiry_date, id_front_path, id_back_path, selfie_path,
            pin_hash, kyc_status, terms_accepted_at
          ) VALUES (
            $id, ${d.email}, ${d.fullName}, ${d.passwordHash},
            ${d.phone}, ${d.birthDate}, ${d.birthPlace}, ${d.nationality}, ${d.country}, ${d.city}, ${d.address},
            ${d.profession}, ${d.fundsSource}, ${d.idType}, ${d.idNumberHash}, ${d.idNumberMasked},
            ${d.idIssueDate}, ${d.idExpiryDate}, $frontPath, $backPath, $selfiePath,
            ${d.pinHash}, ${KycStatus.Pending}, ${Timestamp.from(d.termsAcceptedAt)}
          )""".executeUpdate()
    findById(id).get
  }

  def findById(id: Long)(implicit c: Connection): Option[User] =
    SQL"SELECT * FROM app_users WHERE id = $id".as(parser.singleOpt)

  def findByEmail(email: String)(implicit c: Connection): Option[User] =
    SQL"SELECT * FROM app_users WHERE email = $email".as(parser.singleOpt)

  def findByIdNumberHash(hash: String)(implicit c: Connection): Option[User] =
    SQL"SELECT * FROM app_users WHERE id_number_hash = $hash".as(parser.singleOpt)

  /** Les comptes administrateurs ne passent pas par le KYC : ils sont considérés comme vérifiés. */
  def insertAdmin(email: String, fullName: String, passwordHash: String)(implicit c: Connection): User = {
    val id = nextId()
    SQL"""INSERT INTO app_users (id, email, full_name, password_hash, kyc_status, role)
          VALUES ($id, $email, $fullName, $passwordHash, ${KycStatus.Verified}, ${Role.Admin})""".executeUpdate()
    findById(id).get
  }

  def promoteToAdmin(id: Long)(implicit c: Connection): Unit =
    SQL"UPDATE app_users SET role = ${Role.Admin} WHERE id = $id".executeUpdate(): Unit

  def updateKycReview(id: Long, status: String, reason: Option[String], reviewerId: Long)(implicit c: Connection): Unit =
    SQL"""UPDATE app_users
          SET kyc_status = $status, kyc_rejection_reason = $reason,
              kyc_reviewed_by = $reviewerId, kyc_reviewed_at = SYSTIMESTAMP
          WHERE id = $id""".executeUpdate(): Unit
}
