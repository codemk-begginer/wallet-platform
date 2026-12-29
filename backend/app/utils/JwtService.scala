package utils

import com.auth0.jwt.JWT
import com.auth0.jwt.algorithms.Algorithm
import play.api.Configuration

import java.time.Instant
import java.time.temporal.ChronoUnit
import javax.inject.{Inject, Singleton}
import scala.util.Try

@Singleton
class JwtService @Inject() (config: Configuration) {
  private val algorithm         = Algorithm.HMAC256(config.get[String]("jwt.secret"))
  private val issuer            = config.get[String]("jwt.issuer")
  private val expirationMinutes = config.get[Int]("jwt.expirationMinutes")
  private val verifier          = JWT.require(algorithm).withIssuer(issuer).build()

  def issue(userId: Long, email: String, role: String): String =
    JWT
      .create()
      .withIssuer(issuer)
      .withSubject(userId.toString)
      .withClaim("email", email)
      .withClaim("role", role)
      .withIssuedAt(Instant.now())
      .withExpiresAt(Instant.now().plus(expirationMinutes.toLong, ChronoUnit.MINUTES))
      .sign(algorithm)

  def verify(token: String): Option[Long] =
    Try(verifier.verify(token).getSubject.toLong).toOption
}
