// Print the package's certificate-reset wrapper around a stand-in command (JSON).
import { withCertReset } from '../../startos/lib/lego.ts'

process.stdout.write(
  JSON.stringify(withCertReset(['echo', 'lego-would-run'], '/data/acme/lego')),
)
