package repositories

import anorm.SqlParser._
import anorm._
import models._

import java.sql.Connection
import java.time.Instant
import javax.inject.Singleton

case class AdminTxFilters(
    q: Option[String],
    txType: Option[String],
    status: Option[String],
    currency: Option[String],
    userId: Option[Long],
    fromDate: Option[String],
    toDate: Option[String]
)

case class PlatformBalance(currency: String, total: BigDecimal, walletCount: Long)
case class PlatformDayPoint(day: String, currency: String, volume: BigDecimal, successCount: Long, failedCount: Long)
case class PlatformCounters(
    users: Long,
    kycPending: Long,
    kycVerified: Long,
    kycRejected: Long,
    wallets: Long,
    blockedWallets: Long,
    transactionsToday: Long,
    failedToday: Long
)
case class PlatformCurrencyStats(
    currency: String,
    deposits: BigDecimal,
    withdrawals: BigDecimal,
    transfers: BigDecimal,
    successCount: Long,
    failedCount: Long
)

@Singleton
class AdminRepository {

  private val txParser: RowParser[WalletTransaction] =
    (long("id") ~ str("reference") ~ str("tx_type") ~ get[Option[Long]]("source_wallet_id") ~
      get[Option[Long]]("target_wallet_id") ~ get[BigDecimal]("amount") ~ str("currency") ~ str("status") ~
      get[Option[String]]("failure_reason") ~ get[Option[String]]("description") ~ long("initiated_by") ~
      get[Instant]("created_at")).map {
      case id ~ ref ~ txType ~ src ~ tgt ~ amount ~ currency ~ status ~ reason ~ desc ~ by ~ at =>
        WalletTransaction(id, ref, txType, src, tgt, amount, currency, status, reason, desc, by, at)
    }

  private def partyParser(prefix: String): RowParser[Option[TxParty]] =
    (get[Option[Long]](s"${prefix}_wallet_id") ~ get[Option[String]](s"${prefix}_wallet_name") ~
      get[Option[Long]](s"${prefix}_owner_id") ~ get[Option[String]](s"${prefix}_owner_name") ~
      get[Option[String]](s"${prefix}_owner_email")).map {
      case Some(wid) ~ Some(wname) ~ Some(oid) ~ Some(oname) ~ Some(oemail) => Some(TxParty(wid, wname, oid, oname, oemail))
      case _                                                                => None
    }

  private val adminTxParser: RowParser[AdminTransactionView] =
    (txParser ~ partyParser("src") ~ partyParser("tgt") ~ long("init_id") ~ str("init_name") ~ str("init_email")).map {
      case tx ~ src ~ tgt ~ iid ~ iname ~ iemail => AdminTransactionView(tx, src, tgt, TxInitiator(iid, iname, iemail))
    }

  private val txFrom =
    """FROM wallet_transactions t
       LEFT JOIN wallets sw ON sw.id = t.source_wallet_id
       LEFT JOIN app_users su ON su.id = sw.user_id
       LEFT JOIN wallets tw ON tw.id = t.target_wallet_id
       LEFT JOIN app_users tu ON tu.id = tw.user_id
       JOIN app_users iu ON iu.id = t.initiated_by"""

  private val txColumns =
    """t.*,
       sw.id AS src_wallet_id, sw.name AS src_wallet_name, su.id AS src_owner_id, su.full_name AS src_owner_name, su.email AS src_owner_email,
       tw.id AS tgt_wallet_id, tw.name AS tgt_wallet_name, tu.id AS tgt_owner_id, tu.full_name AS tgt_owner_name, tu.email AS tgt_owner_email,
       iu.id AS init_id, iu.full_name AS init_name, iu.email AS init_email"""

  private val txWhere =
    """WHERE ({q} IS NULL
              OR UPPER(t.reference) LIKE {qUpper}
              OR LOWER(su.email) LIKE {qLower} OR LOWER(tu.email) LIKE {qLower}
              OR LOWER(su.full_name) LIKE {qLower} OR LOWER(tu.full_name) LIKE {qLower}
              OR LOWER(t.description) LIKE {qLower})
       AND ({txType} IS NULL OR t.tx_type = {txType})
       AND ({status} IS NULL OR t.status = {status})
       AND ({currency} IS NULL OR t.currency = {currency})
       AND ({userId} IS NULL OR su.id = {userId} OR tu.id = {userId} OR t.initiated_by = {userId})
       AND ({fromDate} IS NULL OR t.created_at >= TO_DATE({fromDate}, 'YYYY-MM-DD'))
       AND ({toDate} IS NULL OR t.created_at < TO_DATE({toDate}, 'YYYY-MM-DD') + 1)"""

  private def txParams(f: AdminTxFilters): Seq[NamedParameter] = {
    val q = f.q.map(_.trim).filter(_.nonEmpty)
    Seq(
      "q"        -> q,
      "qUpper"   -> q.map(v => s"%${v.toUpperCase}%"),
      "qLower"   -> q.map(v => s"%${v.toLowerCase}%"),
      "txType"   -> f.txType,
      "status"   -> f.status,
      "currency" -> f.currency,
      "userId"   -> f.userId,
      "fromDate" -> f.fromDate,
      "toDate"   -> f.toDate
    )
  }

  def transactions(f: AdminTxFilters, page: Int, size: Int)(implicit c: Connection): (List[AdminTransactionView], Long) = {
    val params = txParams(f)
    val items = SQL(s"""SELECT $txColumns $txFrom $txWhere
                        ORDER BY t.created_at DESC, t.id DESC
                        OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY""")
      .on(params ++ Seq[NamedParameter]("offset" -> page * size, "size" -> size): _*)
      .as(adminTxParser.*)
    val total = SQL(s"SELECT COUNT(*) $txFrom $txWhere").on(params: _*).as(scalar[Long].single)
    (items, total)
  }

  /** Volume réussi par devise pour le filtre courant (les devises ne sont pas additionnées entre elles). */
  def transactionVolumes(f: AdminTxFilters)(implicit c: Connection): List[(String, BigDecimal, Long)] =
    SQL(s"""SELECT t.currency, NVL(SUM(CASE WHEN t.status = 'SUCCESS' THEN t.amount END), 0) AS volume, COUNT(*) AS cnt
            $txFrom $txWhere GROUP BY t.currency ORDER BY t.currency""")
      .on(txParams(f): _*)
      .as((str("currency") ~ get[BigDecimal]("volume") ~ long("cnt")).map { case a ~ b ~ n => (a, b, n) }.*)

  def counters()(implicit c: Connection): PlatformCounters =
    SQL"""SELECT
            (SELECT COUNT(*) FROM app_users WHERE role = 'USER') AS users,
            (SELECT COUNT(*) FROM app_users WHERE role = 'USER' AND kyc_status = 'PENDING') AS kyc_pending,
            (SELECT COUNT(*) FROM app_users WHERE role = 'USER' AND kyc_status = 'VERIFIED') AS kyc_verified,
            (SELECT COUNT(*) FROM app_users WHERE role = 'USER' AND kyc_status = 'REJECTED') AS kyc_rejected,
            (SELECT COUNT(*) FROM wallets) AS wallets,
            (SELECT COUNT(*) FROM wallets WHERE status = 'BLOCKED') AS blocked_wallets,
            (SELECT COUNT(*) FROM wallet_transactions WHERE created_at >= TRUNC(SYSDATE)) AS tx_today,
            (SELECT COUNT(*) FROM wallet_transactions WHERE created_at >= TRUNC(SYSDATE) AND status = 'FAILED') AS failed_today
          FROM DUAL""".as(
      (long("users") ~ long("kyc_pending") ~ long("kyc_verified") ~ long("kyc_rejected") ~ long("wallets") ~
        long("blocked_wallets") ~ long("tx_today") ~ long("failed_today")).map {
        case u ~ kp ~ kv ~ kr ~ w ~ bw ~ tt ~ ft => PlatformCounters(u, kp, kv, kr, w, bw, tt, ft)
      }.single
    )

  def balances()(implicit c: Connection): List[PlatformBalance] =
    SQL"""SELECT currency, NVL(SUM(balance), 0) AS total, COUNT(*) AS cnt
          FROM wallets GROUP BY currency ORDER BY currency""".as(
      (str("currency") ~ get[BigDecimal]("total") ~ long("cnt")).map { case cur ~ t ~ n => PlatformBalance(cur, t, n) }.*
    )

  def currencyStats(days: Int)(implicit c: Connection): List[PlatformCurrencyStats] =
    SQL"""SELECT currency,
            NVL(SUM(CASE WHEN status = 'SUCCESS' AND tx_type = 'DEPOSIT' THEN amount END), 0) AS deposits,
            NVL(SUM(CASE WHEN status = 'SUCCESS' AND tx_type = 'WITHDRAWAL' THEN amount END), 0) AS withdrawals,
            NVL(SUM(CASE WHEN status = 'SUCCESS' AND tx_type = 'TRANSFER' THEN amount END), 0) AS transfers,
            COUNT(CASE WHEN status = 'SUCCESS' THEN 1 END) AS ok_count,
            COUNT(CASE WHEN status = 'FAILED' THEN 1 END) AS ko_count
          FROM wallet_transactions
          WHERE created_at >= SYSDATE - $days
          GROUP BY currency ORDER BY currency""".as(
      (str("currency") ~ get[BigDecimal]("deposits") ~ get[BigDecimal]("withdrawals") ~ get[BigDecimal]("transfers") ~
        long("ok_count") ~ long("ko_count")).map { case cur ~ d ~ w ~ t ~ ok ~ ko =>
        PlatformCurrencyStats(cur, d, w, t, ok, ko)
      }.*
    )

  def dailySeries(days: Int)(implicit c: Connection): List[PlatformDayPoint] =
    SQL"""SELECT TO_CHAR(TRUNC(created_at), 'YYYY-MM-DD') AS day, currency,
            NVL(SUM(CASE WHEN status = 'SUCCESS' THEN amount END), 0) AS volume,
            COUNT(CASE WHEN status = 'SUCCESS' THEN 1 END) AS ok_count,
            COUNT(CASE WHEN status = 'FAILED' THEN 1 END) AS ko_count
          FROM wallet_transactions
          WHERE created_at >= TRUNC(SYSDATE) - ($days - 1)
          GROUP BY TRUNC(created_at), currency
          ORDER BY day""".as(
      (str("day") ~ str("currency") ~ get[BigDecimal]("volume") ~ long("ok_count") ~ long("ko_count")).map {
        case d ~ cur ~ v ~ ok ~ ko => PlatformDayPoint(d, cur, v, ok, ko)
      }.*
    )

  private val userRowParser: RowParser[AdminUserRow] =
    (long("id") ~ str("email") ~ str("full_name") ~ str("role") ~ str("kyc_status") ~ get[Option[String]]("phone") ~
      get[Option[String]]("country") ~ get[Option[String]]("city") ~ get[Instant]("created_at") ~
      long("wallet_count") ~ long("blocked_count") ~ long("tx_count") ~ get[Option[Instant]]("last_tx")).map {
      case id ~ email ~ name ~ role ~ kyc ~ phone ~ country ~ city ~ at ~ wc ~ bc ~ tc ~ last =>
        AdminUserRow(id, email, name, role, kyc, phone, country, city, at, wc, bc, tc, last)
    }

  def users(q: Option[String], kyc: Option[String], role: Option[String], page: Int, size: Int)(implicit
      c: Connection
  ): (List[AdminUserRow], Long) = {
    val term = q.map(_.trim.toLowerCase).filter(_.nonEmpty)
    val where =
      """WHERE ({q} IS NULL OR LOWER(u.email) LIKE {qLike} OR LOWER(u.full_name) LIKE {qLike} OR u.phone LIKE {qLike})
         AND ({kyc} IS NULL OR u.kyc_status = {kyc})
         AND ({role} IS NULL OR u.role = {role})"""
    val params: Seq[NamedParameter] =
      Seq("q" -> term, "qLike" -> term.map(t => s"%$t%"), "kyc" -> kyc, "role" -> role)
    val items = SQL(s"""
      SELECT u.id, u.email, u.full_name, u.role, u.kyc_status, u.phone, u.country, u.city, u.created_at,
        (SELECT COUNT(*) FROM wallets w WHERE w.user_id = u.id) AS wallet_count,
        (SELECT COUNT(*) FROM wallets w WHERE w.user_id = u.id AND w.status = 'BLOCKED') AS blocked_count,
        (SELECT COUNT(*) FROM wallet_transactions t WHERE t.initiated_by = u.id) AS tx_count,
        (SELECT MAX(t.created_at) FROM wallet_transactions t WHERE t.initiated_by = u.id) AS last_tx
      FROM app_users u $where
      ORDER BY CASE WHEN u.kyc_status = 'PENDING' THEN 0 ELSE 1 END, u.created_at DESC, u.id DESC
      OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY""")
      .on(params ++ Seq[NamedParameter]("offset" -> page * size, "size" -> size): _*)
      .as(userRowParser.*)
    val total = SQL(s"SELECT COUNT(*) FROM app_users u $where").on(params: _*).as(scalar[Long].single)
    (items, total)
  }

  private val auditRowParser: RowParser[AdminAuditRow] =
    (long("id") ~ get[Option[Long]]("user_id") ~ str("action") ~ get[Option[String]]("entity_type") ~
      get[Option[String]]("entity_id") ~ get[Option[String]]("details") ~ get[Option[String]]("ip_address") ~
      get[Instant]("created_at") ~ get[Option[String]]("user_email") ~ get[Option[String]]("user_name")).map {
      case id ~ uid ~ action ~ et ~ eid ~ details ~ ip ~ at ~ email ~ name =>
        AdminAuditRow(AuditLog(id, uid, action, et, eid, details, ip, at), email, name)
    }

  def audit(q: Option[String], action: Option[String], page: Int, size: Int)(implicit
      c: Connection
  ): (List[AdminAuditRow], Long) = {
    val term = q.map(_.trim.toLowerCase).filter(_.nonEmpty)
    val where =
      """WHERE ({q} IS NULL OR LOWER(u.email) LIKE {qLike} OR LOWER(u.full_name) LIKE {qLike}
                OR LOWER(a.details) LIKE {qLike} OR LOWER(a.entity_id) LIKE {qLike})
         AND ({action} IS NULL OR a.action = {action})"""
    val params: Seq[NamedParameter] = Seq("q" -> term, "qLike" -> term.map(t => s"%$t%"), "action" -> action)
    val items = SQL(s"""
      SELECT a.*, u.email AS user_email, u.full_name AS user_name
      FROM audit_logs a LEFT JOIN app_users u ON u.id = a.user_id $where
      ORDER BY a.created_at DESC, a.id DESC
      OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY""")
      .on(params ++ Seq[NamedParameter]("offset" -> page * size, "size" -> size): _*)
      .as(auditRowParser.*)
    val total = SQL(s"SELECT COUNT(*) FROM audit_logs a LEFT JOIN app_users u ON u.id = a.user_id $where")
      .on(params: _*)
      .as(scalar[Long].single)
    (items, total)
  }

  def auditActions()(implicit c: Connection): List[String] =
    SQL"SELECT DISTINCT action FROM audit_logs ORDER BY action".as(str("action").*)
}
