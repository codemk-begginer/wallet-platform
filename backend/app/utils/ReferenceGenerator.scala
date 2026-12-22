package utils

import java.security.SecureRandom
import java.time.LocalDate
import java.time.format.DateTimeFormatter

object ReferenceGenerator {
  private val random   = new SecureRandom()
  private val alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
  private val datePart = DateTimeFormatter.ofPattern("yyyyMMdd")

  /** Format : TX-20261221-7K3MZQ9A (préfixe, date du jour, 8 caractères aléatoires sans ambiguïté). */
  def next(prefix: String = "TX"): String = {
    val suffix = (1 to 8).map(_ => alphabet.charAt(random.nextInt(alphabet.length))).mkString
    s"$prefix-${LocalDate.now().format(datePart)}-$suffix"
  }
}
