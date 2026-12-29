package repositories

import anorm.SqlParser._
import anorm._
import models.Wallet

import java.sql.Connection
import java.time.Instant
import javax.inject.Singleton

@Singleton
class WalletRepository {

  private val parser: RowParser[Wallet] =
    (long("id") ~ long("user_id") ~ str("name") ~ str("currency") ~ get[BigDecimal]("balance") ~
      get[BigDecimal]("per_transaction_limit") ~ get[BigDecimal]("daily_limit") ~ str("status") ~
      get[Instant]("created_at") ~ int("blocked_by_admin")).map {
      case id ~ userId ~ name ~ currency ~ balance ~ perTx ~ daily ~ status ~ at ~ byAdmin =>
        Wallet(id, userId, name, currency, balance, perTx, daily, status, at, byAdmin == 1)
    }

  def insert(userId: Long, name: String, currency: String, perTxLimit: BigDecimal, dailyLimit: BigDecimal)(implicit
      c: Connection
  ): Wallet = {
    val id = SQL"SELECT wallets_seq.NEXTVAL FROM DUAL".as(scalar[Long].single)
    SQL"""INSERT INTO wallets (id, user_id, name, currency, balance, per_transaction_limit, daily_limit, status)
          VALUES ($id, $userId, $name, $currency, 0, $perTxLimit, $dailyLimit, 'ACTIVE')""".executeUpdate()
    findById(id).get
  }

  def findById(id: Long)(implicit c: Connection): Option[Wallet] =
    SQL"SELECT * FROM wallets WHERE id = $id".as(parser.singleOpt)

  /** Verrou pessimiste : la ligne reste bloquée jusqu'à la fin de la transaction SQL. */
  def findByIdForUpdate(id: Long)(implicit c: Connection): Option[Wallet] =
    SQL"SELECT * FROM wallets WHERE id = $id FOR UPDATE".as(parser.singleOpt)

  def listByUser(userId: Long)(implicit c: Connection): List[Wallet] =
    SQL"SELECT * FROM wallets WHERE user_id = $userId ORDER BY id".as(parser.*)

  def countByUser(userId: Long)(implicit c: Connection): Long =
    SQL"SELECT COUNT(*) FROM wallets WHERE user_id = $userId".as(scalar[Long].single)

  def findDefaultWalletOfUser(email: String, currency: String)(implicit c: Connection): Option[Wallet] =
    SQL"""SELECT w.* FROM wallets w JOIN app_users u ON u.id = w.user_id
          WHERE u.email = $email AND w.currency = $currency AND w.status = 'ACTIVE'
          ORDER BY w.id FETCH FIRST 1 ROWS ONLY""".as(parser.singleOpt)

  def updateBalance(id: Long, balance: BigDecimal)(implicit c: Connection): Unit =
    SQL"UPDATE wallets SET balance = $balance WHERE id = $id".executeUpdate(): Unit

  def updateLimits(id: Long, perTxLimit: BigDecimal, dailyLimit: BigDecimal)(implicit c: Connection): Unit =
    SQL"""UPDATE wallets SET per_transaction_limit = $perTxLimit, daily_limit = $dailyLimit
          WHERE id = $id""".executeUpdate(): Unit

  def updateStatus(id: Long, status: String)(implicit c: Connection): Unit =
    SQL"UPDATE wallets SET status = $status WHERE id = $id".executeUpdate(): Unit

  def updateStatusByAdmin(id: Long, status: String)(implicit c: Connection): Unit = {
    val byAdmin = if (status == "BLOCKED") 1 else 0
    SQL"UPDATE wallets SET status = $status, blocked_by_admin = $byAdmin WHERE id = $id".executeUpdate(): Unit
  }
}
