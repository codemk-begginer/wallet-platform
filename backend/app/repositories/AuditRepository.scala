package repositories

import anorm.SqlParser._
import anorm._
import models.AuditLog

import java.sql.Connection
import java.time.Instant
import javax.inject.Singleton

@Singleton
class AuditRepository {

  private val parser: RowParser[AuditLog] =
    (long("id") ~ get[Option[Long]]("user_id") ~ str("action") ~ get[Option[String]]("entity_type") ~
      get[Option[String]]("entity_id") ~ get[Option[String]]("details") ~ get[Option[String]]("ip_address") ~
      get[Instant]("created_at")).map { case id ~ userId ~ action ~ entityType ~ entityId ~ details ~ ip ~ at =>
      AuditLog(id, userId, action, entityType, entityId, details, ip, at)
    }

  def insert(
      userId: Option[Long],
      action: String,
      entityType: Option[String],
      entityId: Option[String],
      details: Option[String],
      ip: Option[String]
  )(implicit c: Connection): Unit = {
    val truncated = details.map(_.take(1000))
    SQL"""INSERT INTO audit_logs (id, user_id, action, entity_type, entity_id, details, ip_address)
          VALUES (audit_logs_seq.NEXTVAL, $userId, $action, $entityType, $entityId, $truncated, $ip)"""
      .executeUpdate(): Unit
  }

  def listByUser(userId: Long, page: Int, size: Int)(implicit c: Connection): (List[AuditLog], Long) = {
    val offset = page * size
    val items = SQL"""SELECT * FROM audit_logs WHERE user_id = $userId
                      ORDER BY created_at DESC, id DESC
                      OFFSET $offset ROWS FETCH NEXT $size ROWS ONLY""".as(parser.*)
    val total = SQL"SELECT COUNT(*) FROM audit_logs WHERE user_id = $userId".as(scalar[Long].single)
    (items, total)
  }
}
