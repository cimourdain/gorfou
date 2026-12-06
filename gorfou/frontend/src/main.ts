/**
 * The frontend's entry point, loaded by the template's index.html: starts the template's
 * application (this package) with what the application folder brings (`@application/frontend`,
 * named by its package so that the folder's name doesn't matter here). Exports nothing.
 *
 * A template update replaces it: the application changes what starts through its customization.
 */
import { customization } from '@application/frontend'
import { startApp } from './index'
import { forwardConsole } from './logger'

// The console's calls join the logger's, before anything else logs.
forwardConsole()
startApp(customization)
