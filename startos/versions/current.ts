import { IMPOSSIBLE, VersionInfo } from '@start9labs/start-sdk'

// Headscale migrates its own database; this package has no data of its own to
// migrate (versions.md: migrations are only for data the upstream service does
// not migrate itself). Headscale's 0.30 migration cannot be reversed, hence
// `down: IMPOSSIBLE` and the backup advice below.
export const current = VersionInfo.of({
  version: '0.30.0-alpha.0:0',
  releaseNotes: {
    en_US:
      'Pre-release: Headscale built from a pinned commit of its main branch, ahead of the 0.30 release, for node certificates. The new Node Certificates action lets devices get TLS certificates for their MagicDNS names (tailscale cert, HTTPS with tailscale serve) through your DNS provider. Take a StartOS backup first: the 0.30 database migration cannot be undone. See https://github.com/juanfont/headscale/blob/main/CHANGELOG.md.',
    es_ES:
      'Versión preliminar: Headscale compilado desde un commit fijado de su rama principal, antes de la versión 0.30, para los certificados de dispositivos. La nueva acción Certificados de dispositivos permite que los dispositivos obtengan certificados TLS para sus nombres MagicDNS (tailscale cert, HTTPS con tailscale serve) a través de su proveedor DNS. Haga antes una copia de seguridad de StartOS: la migración de la base de datos a 0.30 no se puede deshacer. Consulte https://github.com/juanfont/headscale/blob/main/CHANGELOG.md.',
    de_DE:
      'Vorabversion: Headscale, gebaut aus einem festgelegten Commit seines Hauptzweigs, vor der Version 0.30, für Gerätezertifikate. Mit der neuen Aktion Gerätezertifikate erhalten Geräte über Ihren DNS-Anbieter TLS-Zertifikate für ihre MagicDNS-Namen (tailscale cert, HTTPS mit tailscale serve). Erstellen Sie zuerst ein StartOS-Backup: Die Datenbankmigration auf 0.30 kann nicht rückgängig gemacht werden. Siehe https://github.com/juanfont/headscale/blob/main/CHANGELOG.md.',
    pl_PL:
      'Wersja przedpremierowa: Headscale zbudowany z ustalonego commita głównej gałęzi, przed wydaniem 0.30, dla certyfikatów urządzeń. Nowa akcja Certyfikaty urządzeń pozwala urządzeniom uzyskać certyfikaty TLS dla ich nazw MagicDNS (tailscale cert, HTTPS z tailscale serve) przez Twojego dostawcę DNS. Najpierw wykonaj kopię zapasową StartOS: migracji bazy danych do 0.30 nie można cofnąć. Zobacz https://github.com/juanfont/headscale/blob/main/CHANGELOG.md.',
    fr_FR:
      "Préversion : Headscale compilé depuis un commit figé de sa branche principale, avant la version 0.30, pour les certificats des appareils. La nouvelle action Certificats des appareils permet aux appareils d'obtenir des certificats TLS pour leurs noms MagicDNS (tailscale cert, HTTPS avec tailscale serve) via votre fournisseur DNS. Faites d'abord une sauvegarde StartOS : la migration de la base de données vers 0.30 est irréversible. Voir https://github.com/juanfont/headscale/blob/main/CHANGELOG.md.",
  },
  migrations: {
    up: async () => {},
    down: IMPOSSIBLE,
  },
})
