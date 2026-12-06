/**
 * The frontend's logger: its entries go to the backend's logger (`tauri-plugin-log`), so that both
 * share one timestamped log, at the level of the build flavor (see `logging.rs` of the template's
 * plugin). The levels, from the least to the most detailed, are `error`, `warn`, `info`, `debug`
 * and `verbose`. Never log a password, a secret or the content of the user's data.
 *
 * Outside the Tauri window (tests, the documentation site) the entries only go to the browser's
 * console.
 *
 * Exports the `Logger` type, `createLogger` and `forwardConsole`.
 */
import * as plugin from '@tauri-apps/plugin-log'

/** The five levels, as methods taking a message. */
export interface Logger {
  error(message: string): void
  warn(message: string): void
  info(message: string): void
  debug(message: string): void
  verbose(message: string): void
}

type Level = keyof Logger

type ConsoleMethod = 'error' | 'warn' | 'info' | 'debug'

// The console's methods as they were before `forwardConsole`, so that the logger never loops on
// itself; the console itself until then.
let original: Record<ConsoleMethod, (...args: unknown[]) => void> | null = null

/**
 * Writes to the browser's console, as it was before `forwardConsole`.
 *
 * @param method - the console method.
 * @param args - what to write.
 * @example
 * print('info', '[home] hello')
 */
function print(method: ConsoleMethod, ...args: unknown[]): void {
  if (original) original[method](...args)
  else console[method](...args)
}

/** The plugin's function for each level: `verbose` is its `trace`. */
const SENDERS: Record<Level, (message: string) => Promise<void>> = {
  error: plugin.error,
  warn: plugin.warn,
  info: plugin.info,
  debug: plugin.debug,
  verbose: plugin.trace
}

/**
 * Sends an entry to the backend's logger, and to the browser's console when that fails.
 *
 * @param level - the entry's level.
 * @param message - the entry, source included.
 * @example
 * send('info', '[home] Opened')
 */
function send(level: Level, message: string): void {
  SENDERS[level](message).catch(() => {
    print(level === 'verbose' ? 'debug' : level, message)
  })
}

/**
 * Makes a logger whose entries start with a source.
 *
 * @param source - where the entries come from, such as `home` or `settings`.
 * @returns the logger.
 * @example
 * const log = createLogger('home')
 * log.info('The user opened the page') // "[home] The user opened the page"
 */
export function createLogger(source: string): Logger {
  const entry = (level: Level) => (message: string) => send(level, `[${source}] ${message}`)
  return {
    error: entry('error'),
    warn: entry('warn'),
    info: entry('info'),
    debug: entry('debug'),
    verbose: entry('verbose')
  }
}

/**
 * Writes an argument of a console call as text. An error gives its message, never its stack, and
 * an object only its type: its content may be the user's.
 *
 * @param argument - what was given to the console.
 * @returns the text.
 * @example
 * describe(new Error('boom')) // 'Error: boom'
 */
function describe(argument: unknown): string {
  if (typeof argument === 'string') return argument
  if (argument instanceof Error) return `${argument.name}: ${argument.message}`
  if (typeof argument === 'object' && argument !== null) return `[${argument.constructor.name}]`
  return String(argument)
}

/**
 * Sends what the code writes with `console.error`, `warn`, `info`, `log` and `debug` to the
 * logger too (the console still prints it), so that the existing console calls and the logger's
 * share one log. Call it once, at startup.
 *
 * @returns nothing.
 * @example
 * forwardConsole()
 * console.debug('[application] Calling the greet command') // in the log, at the debug level
 */
export function forwardConsole(): void {
  if (original) return
  original = {
    error: console.error.bind(console),
    warn: console.warn.bind(console),
    info: console.info.bind(console),
    debug: console.debug.bind(console)
  }
  const forward =
    (method: ConsoleMethod, level: Level) =>
    (...args: unknown[]) => {
      print(method, ...args)
      SENDERS[level](args.map(describe).join(' ')).catch(() => undefined)
    }
  console.error = forward('error', 'error')
  console.warn = forward('warn', 'warn')
  console.info = forward('info', 'info')
  console.log = forward('info', 'info')
  console.debug = forward('debug', 'debug')
}
