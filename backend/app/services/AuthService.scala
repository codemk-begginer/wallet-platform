package services

import models._
import org.mindrot.jbcrypt.BCrypt
import play.api.db.Database
import repositories.{NewKycUserData, UserRepository}
import utils.{AppException, DatabaseExecutionContext, JwtService, KycStorageService}

import java.nio.file.Path
import java.time.{Instant, LocalDate, Period}
import javax.inject.{Inject, Singleton}
import scala.collection.mutable.ListBuffer
import scala.concurrent.Future
import scala.util.Try

@Singleton
class AuthService @Inject() (
    db: Database,
    users: UserRepository,
    audit: AuditService,
    jwt: JwtService,
    kycStorage: KycStorageService
)(implicit ec: DatabaseExecutionContext) {

  private val EmailRegex = "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$".r
  private val PinRegex   = "^\\d{4,6}$".r
  private val PhoneRegex = "^\\+?[0-9\\s-]{8,18}$".r

  def register(req: RegisterRequest, ip: String): Future[(String, UserView)] = Future {
    val email    = req.email.trim.toLowerCase
    val fullName = req.fullName.trim
    if (EmailRegex.findFirstIn(email).isEmpty) throw AppException.badRequest("INVALID_EMAIL", "Adresse email invalide")
    if (fullName.length < 2) throw AppException.badRequest("INVALID_NAME", "Le nom complet est obligatoire")
    if (req.password.length < 8)
      throw AppException.badRequest("WEAK_PASSWORD", "Le mot de passe doit contenir au moins 8 caractères")

    db.withTransaction { implicit c =>
      if (users.findByEmail(email).isDefined)
        throw AppException.conflict("EMAIL_TAKEN", "Un compte existe déjà avec cette adresse email")
      val user = users.insert(email, fullName, BCrypt.hashpw(req.password, BCrypt.gensalt(10)))
      audit.log(Some(user.id), "USER_REGISTERED", Some("USER"), Some(user.id.toString), Some(email), Some(ip))
      (jwt.issue(user.id, user.email, user.role), UserView.from(user))
    }
  }

  def registerKyc(req: RegisterKycRequest, ip: String): Future[(String, UserView)] = Future {
    val firstName   = req.firstName.trim
    val lastName    = req.lastName.trim
    val fullName    = s"$firstName $lastName".trim
    val email       = req.email.trim.toLowerCase
    val phone       = normalizePhone(req.phone)
    val birthPlace  = req.birthPlace.trim
    val nationality = req.nationality.trim
    val country     = req.country.trim
    val city        = req.city.trim
    val address     = req.address.trim
    val idType      = req.idType.trim.toUpperCase
    val idNumber    = req.idNumber.trim.toUpperCase
    val profession  = req.profession.map(_.trim).filter(_.nonEmpty)
    val fundsSource = req.fundsSource.map(_.trim).filter(_.nonEmpty)

    if (firstName.length < 2 || lastName.length < 2)
      throw AppException.badRequest("INVALID_NAME", "Le prénom et le nom sont obligatoires.")
    if (EmailRegex.findFirstIn(email).isEmpty)
      throw AppException.badRequest("INVALID_EMAIL", "Adresse email invalide.")
    if (PhoneRegex.findFirstIn(phone).isEmpty)
      throw AppException.badRequest("INVALID_PHONE", "Numéro de téléphone invalide (incluez l'indicatif pays, ex. +237, +225, +33…).")
    if (req.password.length < 8 || !req.password.exists(_.isLetter) || !req.password.exists(_.isDigit))
      throw AppException.badRequest(
        "WEAK_PASSWORD",
        "Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre."
      )
    if (PinRegex.findFirstIn(req.pin.trim).isEmpty)
      throw AppException.badRequest("INVALID_PIN", "Le code PIN de transaction doit contenir entre 4 et 6 chiffres.")
    if (!req.consentAccepted)
      throw AppException.badRequest("CONSENT_REQUIRED", "Vous devez accepter les conditions d'utilisation et le traitement simulé.")

    val today     = LocalDate.now()
    val birthDate = parseDate(req.birthDate, "INVALID_BIRTH_DATE", "Date de naissance invalide.")
    if (Period.between(birthDate, today).getYears < 18)
      throw AppException.badRequest("UNDERAGE", "Vous devez avoir au moins 18 ans pour créer un compte.")

    if (birthPlace.length < 2) throw AppException.badRequest("INVALID_BIRTH_PLACE", "Le lieu de naissance est obligatoire.")
    if (nationality.length < 2) throw AppException.badRequest("INVALID_NATIONALITY", "La nationalité est obligatoire.")
    if (country.length < 2) throw AppException.badRequest("INVALID_COUNTRY", "Le pays de résidence est obligatoire.")
    if (city.length < 2) throw AppException.badRequest("INVALID_CITY", "La ville de résidence est obligatoire.")
    if (address.length < 3) throw AppException.badRequest("INVALID_ADDRESS", "L'adresse complète est obligatoire.")

    if (!IdDocType.all.contains(idType))
      throw AppException.badRequest("INVALID_ID_TYPE", "Type de pièce d'identité non reconnu.")
    if (idNumber.length < 5 || idNumber.length > 40)
      throw AppException.badRequest("INVALID_ID_NUMBER", "Numéro de pièce d'identité invalide (5 à 40 caractères).")

    val issueDate  = parseDate(req.idIssueDate, "INVALID_ISSUE_DATE", "Date de délivrance invalide.")
    val expiryDate = parseDate(req.idExpiryDate, "INVALID_EXPIRY_DATE", "Date d'expiration invalide.")
    if (issueDate.isAfter(today))
      throw AppException.badRequest("INVALID_ISSUE_DATE", "La date de délivrance ne peut pas être dans le futur.")
    if (!expiryDate.isAfter(today))
      throw AppException.badRequest("EXPIRED_DOCUMENT", "Votre pièce d'identité est expirée.")
    if (!expiryDate.isAfter(issueDate))
      throw AppException.badRequest("INVALID_EXPIRY_DATE", "La date d'expiration doit être postérieure à la délivrance.")

    val frontFile = req.idFront.getOrElse(
      throw AppException.badRequest("MISSING_ID_FRONT", "La photo recto de la pièce d'identité est obligatoire.")
    )
    val frontType = kycStorage.validateImage(frontFile, "recto")

    val needsBack = idType != IdDocType.Passport
    val backOpt   = req.idBack.map(p => (p, kycStorage.validateImage(p, "verso")))
    if (needsBack && backOpt.isEmpty)
      throw AppException.badRequest("MISSING_ID_BACK", "La photo verso de la pièce d'identité est obligatoire.")

    val selfieOpt = req.selfie.map(p => (p, kycStorage.validateImage(p, "selfie")))

    val idHash   = kycStorage.hashIdNumber(idNumber)
    val idMasked = kycStorage.maskIdNumber(idNumber)
    val written  = ListBuffer.empty[String]

    try {
      db.withTransaction { implicit c =>
        if (users.findByEmail(email).isDefined)
          throw AppException.conflict("EMAIL_TAKEN", "Un compte existe déjà avec cette adresse email.")
        if (users.findByIdNumberHash(idHash).isDefined)
          throw AppException.conflict("ID_NUMBER_TAKEN", "Ce numéro de pièce d'identité est déjà associé à un compte.")

        val userId = users.nextId()
        val storedFront = kycStorage.store(userId, "front", frontFile, frontType._1, frontType._2)
        written += storedFront.relativePath

        val storedBackPath = backOpt.map { case (p, (ext, mime)) =>
          val sf = kycStorage.store(userId, "back", p, ext, mime)
          written += sf.relativePath
          sf.relativePath
        }
        val storedSelfiePath = selfieOpt.map { case (p, (ext, mime)) =>
          val sf = kycStorage.store(userId, "selfie", p, ext, mime)
          written += sf.relativePath
          sf.relativePath
        }

        val data = NewKycUserData(
          email = email,
          fullName = fullName,
          passwordHash = BCrypt.hashpw(req.password, BCrypt.gensalt(10)),
          phone = phone,
          birthDate = birthDate,
          birthPlace = birthPlace,
          nationality = nationality,
          country = country,
          city = city,
          address = address,
          profession = profession,
          fundsSource = fundsSource,
          idType = idType,
          idNumberHash = idHash,
          idNumberMasked = idMasked,
          idIssueDate = issueDate,
          idExpiryDate = expiryDate,
          pinHash = BCrypt.hashpw(req.pin.trim, BCrypt.gensalt(10)),
          termsAcceptedAt = Instant.now()
        )
        val user = users.insertKyc(userId, data, storedFront.relativePath, storedBackPath, storedSelfiePath)
        audit.log(
          Some(user.id),
          "USER_REGISTERED_KYC",
          Some("USER"),
          Some(user.id.toString),
          Some(s"$email · $idType $idMasked · $city, $country"),
          Some(ip)
        )
        (jwt.issue(user.id, user.email, user.role), UserView.from(user))
      }
    } catch {
      case e: Throwable =>
        written.foreach(kycStorage.deleteQuietly)
        throw e
    }
  }

  def login(req: LoginRequest, ip: String): Future[(String, UserView)] = Future {
    val email = req.email.trim.toLowerCase
    db.withConnection { implicit c =>
      users.findByEmail(email) match {
        case Some(user) if BCrypt.checkpw(req.password, user.passwordHash) =>
          audit.log(Some(user.id), "LOGIN_SUCCESS", Some("USER"), Some(user.id.toString), None, Some(ip))
          (jwt.issue(user.id, user.email, user.role), UserView.from(user))
        case found =>
          audit.log(found.map(_.id), "LOGIN_FAILED", Some("USER"), None, Some(email), Some(ip))
          throw AppException.unauthorized("INVALID_CREDENTIALS", "Email ou mot de passe incorrect")
      }
    }
  }

  def me(userId: Long): Future[UserView] = Future {
    db.withConnection { implicit c =>
      users.findById(userId).map(UserView.from).getOrElse(throw AppException.notFound("USER_NOT_FOUND", "Utilisateur introuvable"))
    }
  }

  def kycDocument(userId: Long, kind: String): Future[(Path, String)] = Future {
    val relPathOpt = db.withConnection { implicit c =>
      val user = users.findById(userId).getOrElse(throw AppException.notFound("USER_NOT_FOUND", "Utilisateur introuvable"))
      kind match {
        case "front"  => user.idFrontPath
        case "back"   => user.idBackPath
        case "selfie" => user.selfiePath
        case _        => throw AppException.badRequest("INVALID_DOCUMENT_KIND", "Type de document invalide.")
      }
    }
    val relPath = relPathOpt.getOrElse(throw AppException.notFound("DOCUMENT_NOT_FOUND", "Document introuvable."))
    kycStorage.resolveDocument(relPath).getOrElse(throw AppException.notFound("DOCUMENT_NOT_FOUND", "Fichier introuvable."))
  }

  private def parseDate(raw: String, code: String, msg: String): LocalDate =
    Try(LocalDate.parse(raw.trim)).getOrElse(throw AppException.badRequest(code, msg))

  private def normalizePhone(raw: String): String = {
    val compact = raw.trim.replaceAll("[\\s-]+", "")
    if (compact.startsWith("+")) compact
    else if (compact.startsWith("00") && compact.length > 4) "+" + compact.drop(2)
    else compact
  }
}
