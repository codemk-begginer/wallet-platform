package repositories

import anorm.SqlParser._
import anorm._
import models.WalletTransaction

import java.sql.Connection
import java.time.Instant
import javax.inject.Singleton

case class CurrencyStats(
    currency: String,
    deposits: BigDecimal,
    withdrawals: BigDecimal,
    transfersIn: BigDecimal,
    transfersOut: BigDecimal,
    successCount: Long,
    failedCount: Long
)

case class DailyPoint(day: String, currency: String, incoming: BigDecimal, outgoing: BigDecimal)

@Singleton
class TransactionRepository {

  private val parser: RowParser[WalletTransaction] =
    (long("id") ~ str("reference") ~ str("tx_type") ~ get[Option[Long]]("source_wallet_id") ~
      get[Option[Long]]("target_wallet_id") ~ get[BigDecimal]("amount") ~ str("currency") ~ str("status") ~
      get[Option[String]]("failure_reason") ~ get[Option[String]]("description") ~ long("initiated_by") ~
      get[Instant]("created_at")).map {
      case id ~ ref ~ txType ~ src ~ tgt ~ amount ~ currency ~ status ~ reason ~ desc ~ by ~ at =>
        WalletTransaction(id, ref, txType, src, tgt, amount, currency, status, reason, desc, by, at)
    }

  def insert(
      reference: String,
      txType: String,
      sourceWalletId: Option[Long],
      targetWalletId: Option[Long],
      amount: BigDecimal,
      currency: String,
      status: String,
      failureReason: Option[String],
      description: Option[String],
      initiatedBy: Long
  )(implicit c: Connection): WalletTransaction = {
    val id = SQL"SELECT wallet_tx_seq.NEXTVAL FROM DUAL".as(scalar[Long].single)
    SQL"""INSERT INTO wallet_transactions
            (id, reference, tx_type, source_wallet_id, target_wallet_id, amount, currency,
             status, failure_reason, description, initiated_by)
          VALUES ($id, $reference, $txType, $sourceWalletId, $targetWalletId, $amount, $currency,
                  $status, $failureReason, $description, $initiatedBy)""".executeUpdate()
    SQL"SELECT * FROM wallet_transactions WHERE id = $id".as(parser.single)
  }

  /** Total débité aujourd'hui (retraits + transferts sortants réussis), utilisé pour le plafond journalier. */
  def dailyOutgoing(walletId: Long)(implicit c: Connection): BigDecimal =
    SQL"""SELECT NVL(SUM(amount), 0) FROM wallet_transactions
          WHERE source_wallet_id = $walletId AND status = 'SUCCESS'
            AND tx_type IN ('WITHDRAWAL', 'TRANSFER')
            AND created_at >= TRUNC(SYSDATE)""".as(scalar[BigDecimal].single)

  private val visibleToUser =
    """(source_wallet_id IN (SELECT id FROM wallets WHERE user_id = {uid})
        OR target_wallet_id IN (SELECT id FROM wallets WHERE user_id = {uid}))
       AND (status = 'SUCCESS' OR initiated_by = {uid})"""

  def findVisibleByReference(userId: Long, reference: String)(implicit c: Connection): Option[WalletTransaction] =
    SQL(s"SELECT * FROM wallet_transactions WHERE reference = {ref} AND $visibleToUser")
      .on("ref" -> reference, "uid" -> userId)
      .as(parser.singleOpt)

  def search(
      userId: Long,
      walletId: Option[Long],
      txType: Option[String],
      status: Option[String],
      page: Int,
      size: Int
  )(implicit c: Connection): (List[WalletTransaction], Long) = {
    val filters =
      s"""$visibleToUser
          AND ({walletId} IS NULL OR source_wallet_id = {walletId} OR target_wallet_id = {walletId})
          AND ({txType} IS NULL OR tx_type = {txType})
          AND ({status} IS NULL OR status = {status})"""
    val params: Seq[NamedParameter] =
      Seq("uid" -> userId, "walletId" -> walletId, "txType" -> txType, "status" -> status)

    val items = SQL(s"""SELECT * FROM wallet_transactions WHERE $filters
                        ORDER BY created_at DESC, id DESC
                        OFFSET {offset} ROWS FETCH NEXT {size} ROWS ONLY""")
      .on(params ++ Seq[NamedParameter]("offset" -> page * size, "size" -> size): _*)
      .as(parser.*)
    val total = SQL(s"SELECT COUNT(*) FROM wallet_transactions WHERE $filters")
      .on(params: _*)
      .as(scalar[Long].single)
    (items, total)
  }

  def recent(userId: Long, limit: Int)(implicit c: Connection): List[WalletTransaction] =
    search(userId, None, None, None, 0, limit)._1

  def statsByCurrency(userId: Long, days: Int)(implicit c: Connection): List[CurrencyStats] =
    SQL("""
      WITH mine AS (SELECT id FROM wallets WHERE user_id = {uid})
      SELECT t.currency,
        NVL(SUM(CASE WHEN t.status = 'SUCCESS' AND t.tx_type = 'DEPOSIT' THEN t.amount END), 0) AS deposits,
        NVL(SUM(CASE WHEN t.status = 'SUCCESS' AND t.tx_type = 'WITHDRAWAL' THEN t.amount END), 0) AS withdrawals,
        NVL(SUM(CASE WHEN t.status = 'SUCCESS' AND t.tx_type = 'TRANSFER'
                      AND t.target_wallet_id IN (SELECT id FROM mine) THEN t.amount END), 0) AS transfers_in,
        NVL(SUM(CASE WHEN t.status = 'SUCCESS' AND t.tx_type = 'TRANSFER'
                      AND t.source_wallet_id IN (SELECT id FROM mine) THEN t.amount END), 0) AS transfers_out,
        COUNT(CASE WHEN t.status = 'SUCCESS' THEN 1 END) AS success_count,
        COUNT(CASE WHEN t.status = 'FAILED' AND t.initiated_by = {uid} THEN 1 END) AS failed_count
      FROM wallet_transactions t
      WHERE (t.source_wallet_id IN (SELECT id FROM mine) OR t.target_wallet_id IN (SELECT id FROM mine))
        AND t.created_at >= SYSDATE - {days}
      GROUP BY t.currency
      ORDER BY t.currency""")
      .on("uid" -> userId, "days" -> days)
      .as(
        (str("currency") ~ get[BigDecimal]("deposits") ~ get[BigDecimal]("withdrawals") ~
          get[BigDecimal]("transfers_in") ~ get[BigDecimal]("transfers_out") ~ long("success_count") ~
          long("failed_count")).map { case cur ~ dep ~ wd ~ tin ~ tout ~ ok ~ ko =>
          CurrencyStats(cur, dep, wd, tin, tout, ok, ko)
        }.*
      )

  def dailySeries(userId: Long, days: Int)(implicit c: Connection): List[DailyPoint] =
    SQL("""
      WITH mine AS (SELECT id FROM wallets WHERE user_id = {uid})
      SELECT TO_CHAR(TRUNC(t.created_at), 'YYYY-MM-DD') AS day, t.currency,
        NVL(SUM(CASE WHEN t.target_wallet_id IN (SELECT id FROM mine) THEN t.amount END), 0) AS incoming,
        NVL(SUM(CASE WHEN t.source_wallet_id IN (SELECT id FROM mine) THEN t.amount END), 0) AS outgoing
      FROM wallet_transactions t
      WHERE t.status = 'SUCCESS'
        AND (t.source_wallet_id IN (SELECT id FROM mine) OR t.target_wallet_id IN (SELECT id FROM mine))
        AND t.created_at >= TRUNC(SYSDATE) - ({days} - 1)
      GROUP BY TRUNC(t.created_at), t.currency
      ORDER BY day""")
      .on("uid" -> userId, "days" -> days)
      .as((str("day") ~ str("currency") ~ get[BigDecimal]("incoming") ~ get[BigDecimal]("outgoing")).map {
        case day ~ cur ~ in ~ out => DailyPoint(day, cur, in, out)
      }.*)
}
