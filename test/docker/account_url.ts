// Parse an account.json read from stdin with the package's accountUrlFrom (F18).
import { accountUrlFrom } from '../../startos/lib/lego.ts'

let input = ''
process.stdin.on('data', (d) => (input += d))
process.stdin.on('end', () => {
  process.stdout.write(`${accountUrlFrom(input) ?? 'null'}\n`)
})
