import com.google.inject.AbstractModule
import services.AdminBootstrap

class Module extends AbstractModule {
  override def configure(): Unit = bind(classOf[AdminBootstrap]).asEagerSingleton()
}
