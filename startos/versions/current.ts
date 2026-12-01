import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

// First release. Headscale migrates its own database; this package has no
// data of its own to migrate (versions.md: migrations are only for data the
// upstream service does not migrate itself).
export const current = VersionInfo.of({
  version: '0.29.8:0',
  releaseNotes: {
    en_US:
      'Initial release of Headscale for StartOS: a self-hosted Tailscale control server with a private-by-default access policy, admin actions, an optional web UI (Headplane), and an optional wildcard certificate mode.',
    es_ES:
      'Primera versión de Headscale para StartOS: un servidor de control de Tailscale autoalojado con una política de acceso privada por defecto, acciones de administración, una interfaz web opcional (Headplane) y un modo opcional de certificado comodín.',
    de_DE:
      'Erste Version von Headscale für StartOS: ein selbst gehosteter Tailscale-Steuerungsserver mit standardmäßig privater Zugriffsrichtlinie, Verwaltungsaktionen, optionaler Weboberfläche (Headplane) und optionalem Wildcard-Zertifikatsmodus.',
    pl_PL:
      'Pierwsze wydanie Headscale dla StartOS: samodzielnie hostowany serwer sterujący Tailscale z domyślnie prywatną polityką dostępu, akcjami administracyjnymi, opcjonalnym interfejsem webowym (Headplane) i opcjonalnym trybem certyfikatu wieloznacznego.',
    fr_FR:
      "Première version de Headscale pour StartOS : un serveur de contrôle Tailscale auto-hébergé avec une politique d'accès privée par défaut, des actions d'administration, une interface web optionnelle (Headplane) et un mode optionnel de certificat générique.",
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
