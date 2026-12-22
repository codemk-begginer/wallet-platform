name := "wallet-backend"
organization := "com.wallet"
version := "1.0.0"

scalaVersion := "2.13.15"

lazy val root = (project in file(".")).enablePlugins(PlayScala)

libraryDependencies ++= Seq(
  guice,
  jdbc,
  evolutions,
  filters,
  "org.playframework.anorm" %% "anorm"         % "2.7.0",
  "com.oracle.database.jdbc" % "ojdbc11"       % "23.5.0.24.07",
  "com.auth0"                % "java-jwt"      % "4.4.0",
  "org.mindrot"              % "jbcrypt"       % "0.4",
  "org.scalatestplus.play"  %% "scalatestplus-play" % "7.0.1" % Test
)

scalacOptions ++= Seq("-deprecation", "-feature", "-unchecked")
