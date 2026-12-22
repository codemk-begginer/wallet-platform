package services

import play.api.Logging
import repositories.AuditRepository

import java.sql.Connection
import javax.inject.{Inject, Singleton}

@Singleton
class AuditService @Inject() (auditRepo: AuditRepository) extends Logging {

  def log(
      userId: Option[Long],
      action: String,
      entityType: Option[String] = None,
      entityId: Option[String] = None,
      details: Option[String] = None,
      ip: Option[String] = None
  )(implicit c: Connection): Unit = {
    logger.info(
      s"[AUDIT] user=${userId.getOrElse("-")} action=$action entity=${entityType.getOrElse("-")}:" +
        s"${entityId.getOrElse("-")} ip=${ip.getOrElse("-")} details=${details.getOrElse("")}"
    )
    auditRepo.insert(userId, action, entityType, entityId, details, ip)
  }
}
