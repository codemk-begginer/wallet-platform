package services

import models.Role
import org.mindrot.jbcrypt.BCrypt
import play.api.db.Database
import play.api.db.evolutions.ApplicationEvolutions
import play.api.{Configuration, Logging}
import repositories.UserRepository

import javax.inject.{Inject, Singleton}

/** Crée (ou promeut) le compte administrateur défini dans la configuration au démarrage. */
@Singleton
class AdminBootstrap @Inject() (
    evolutions: ApplicationEvolutions,
    db: Database,
    users: UserRepository,
    audit: AuditService,
    config: Configuration
) extends Logging {

  private val email    = config.get[String]("admin.email").trim.toLowerCase
  private val password = config.get[String]("admin.password")
  private val fullName = config.get[String]("admin.fullName")

  if (evolutions.upToDate) {
    db.withTransaction { implicit c =>
      users.findByEmail(email) match {
        case Some(u) if u.role == Role.Admin => ()
        case Some(u) =>
          users.promoteToAdmin(u.id)
          audit.log(Some(u.id), "ADMIN_PROMOTED", Some("USER"), Some(u.id.toString), Some(email), None)
          logger.info(s"Compte $email promu administrateur")
        case None =>
          val admin = users.insertAdmin(email, fullName, BCrypt.hashpw(password, BCrypt.gensalt(10)))
          audit.log(Some(admin.id), "ADMIN_CREATED", Some("USER"), Some(admin.id.toString), Some(email), None)
          logger.info(s"Compte administrateur créé : $email")
      }
    }
  } else logger.warn("Évolutions de base en attente : création du compte administrateur reportée")
}
