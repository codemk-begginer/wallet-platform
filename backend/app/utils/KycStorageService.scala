package utils

import play.api.Configuration

import java.nio.charset.StandardCharsets
import java.nio.file.{Files, Path, Paths, StandardCopyOption}
import java.util.UUID
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import javax.inject.{Inject, Singleton}
import scala.util.Try

case class StoredKycFile(relativePath: String, contentType: String)

@Singleton
class KycStorageService @Inject() (config: Configuration) {

  private val baseDir: Path = Paths.get(config.get[String]("kyc.storageDir")).toAbsolutePath.normalize()
  private val maxBytes: Long = config.get[Long]("kyc.maxFileBytes")
  private val hmacKey: Array[Byte] = config.get[String]("kyc.hmacSecret").getBytes(StandardCharsets.UTF_8)

  def maxFileBytes: Long = maxBytes

  def hashIdNumber(raw: String): String = {
    val normalized = raw.trim.toUpperCase.replaceAll("[\\s-]+", "")
    val mac        = Mac.getInstance("HmacSHA256")
    mac.init(new SecretKeySpec(hmacKey, "HmacSHA256"))
    mac.doFinal(normalized.getBytes(StandardCharsets.UTF_8)).map(b => f"$b%02x").mkString
  }

  def maskIdNumber(raw: String): String = {
    val clean = raw.trim.toUpperCase.replaceAll("\\s+", "")
    if (clean.length <= 4) "•" * clean.length
    else ("•" * (clean.length - 4)) + clean.takeRight(4)
  }

  def detectImageType(file: Path): Option[(String, String)] = {
    if (!Files.exists(file) || !Files.isRegularFile(file)) return None
    val header = new Array[Byte](12)
    val in     = Files.newInputStream(file)
    val read =
      try in.read(header)
      finally in.close()
    if (read < 12) return None

    def u(i: Int): Int = header(i) & 0xff

    val isJpeg = u(0) == 0xff && u(1) == 0xd8 && u(2) == 0xff
    val isPng  = u(0) == 0x89 && u(1) == 0x50 && u(2) == 0x4e && u(3) == 0x47
    val isWebp =
      u(0) == 0x52 && u(1) == 0x49 && u(2) == 0x46 && u(3) == 0x46 &&
        u(8) == 0x57 && u(9) == 0x45 && u(10) == 0x42 && u(11) == 0x50

    if (isJpeg) Some(("jpg", "image/jpeg"))
    else if (isPng) Some(("png", "image/png"))
    else if (isWebp) Some(("webp", "image/webp"))
    else None
  }

  def validateImage(file: Path, label: String): (String, String) = {
    val size = Try(Files.size(file)).getOrElse(0L)
    if (size <= 0L) throw AppException.badRequest("EMPTY_DOCUMENT", s"Le document $label est vide.")
    if (size > maxBytes)
      throw AppException.badRequest("DOCUMENT_TOO_LARGE", s"Le document $label dépasse la taille maximale de 5 Mo.")
    detectImageType(file).getOrElse(
      throw AppException.badRequest("INVALID_DOCUMENT_TYPE", s"Le document $label doit être une image JPEG, PNG ou WEBP.")
    )
  }

  def store(userId: Long, kind: String, source: Path, ext: String, contentType: String): StoredKycFile = {
    val safeKind = kind match {
      case "front" | "back" | "selfie" => kind
      case _ => throw AppException.badRequest("INVALID_DOCUMENT_KIND", "Type de document invalide")
    }
    val userDir = baseDir.resolve(userId.toString).normalize()
    if (!userDir.startsWith(baseDir)) throw AppException.badRequest("INVALID_PATH", "Chemin de stockage invalide")
    Files.createDirectories(userDir)
    val fileName = s"$safeKind-${UUID.randomUUID().toString}.$ext"
    val target   = userDir.resolve(fileName).normalize()
    if (!target.startsWith(userDir)) throw AppException.badRequest("INVALID_PATH", "Chemin de stockage invalide")
    Files.copy(source, target, StandardCopyOption.REPLACE_EXISTING)
    val rel = baseDir.relativize(target).toString.replace('\\', '/')
    StoredKycFile(rel, contentType)
  }

  def resolveDocument(relativePath: String): Option[(Path, String)] = {
    val target = baseDir.resolve(relativePath).normalize()
    if (!target.startsWith(baseDir) || !Files.isRegularFile(target)) return None
    detectImageType(target).map { case (_, mime) => (target, mime) }
  }

  def deleteQuietly(relativePath: String): Unit = {
    Try {
      val target = baseDir.resolve(relativePath).normalize()
      if (target.startsWith(baseDir)) Files.deleteIfExists(target)
    }
  }
}
