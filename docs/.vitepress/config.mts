/**
 * The repository's VitePress configuration of the documentation site, generated from the Markdown
 * files of `docs/en/`: the template's settings (`gorfou/vitepress/config.ts`) and the repository's
 * own, here its menus and their sidebars, which name its pages.
 *
 * Add or replace settings in the object passed to `mergeSiteConfig`: a value replaces the
 * template's, and a list is appended to it.
 *
 * The setup of a new repository (gorfou/scripts/template-setup.mjs) removes what is between the
 * `gorfou-section` comments, with the pages of `docs/en/gorfou/`: keep every entry about them there.
 *
 * Used by the `docs:dev`, `docs:build` and `docs:preview` scripts. Exports the configuration
 * function as the default.
 */
import { defineConfig } from 'vitepress'
import { mergeSiteConfig, templateSiteConfig } from '../../gorfou/vitepress/config'

// A function rather than an object, for Vite to pass it the mode.
export default ({ mode }: { mode: string }) =>
  defineConfig(
    mergeSiteConfig(templateSiteConfig(mode), {
      themeConfig: {
        nav: [
          // gorfou-section:start
          { text: 'Gorfou', link: '/gorfou/', activeMatch: '/gorfou/' },
          // gorfou-section:end
          { text: 'Usage', link: '/guide/', activeMatch: '/guide/' },
          { text: 'Contributing', link: '/contributing/', activeMatch: '/contributing/' }
        ],
        sidebar: {
          // gorfou-section:start
          '/gorfou/': [
            {
              text: 'Gorfou',
              base: '/gorfou/',
              items: [
                { text: 'Introduction', link: 'index' },
                { text: 'Creating a repository', link: 'new-repository' },
                { text: 'Starting a new project', link: 'new-project' },
                { text: 'Ownership', link: 'ownership' },
                { text: 'Customizing', link: 'customizing' },
                { text: 'Updating', link: 'updating' },
                { text: 'Pages and settings', link: 'pages' },
                { text: 'Backend commands', link: 'backend' },
                { text: 'List page and data', link: 'list' },
                { text: 'Themes', link: 'themes' },
                { text: 'Saving data', link: 'storage' },
                { text: 'Encryption and data folder', link: 'encryption' },
                { text: 'Sync', link: 'sync' },
                { text: 'About page', link: 'about' },
                { text: 'Logging', link: 'logging' },
                { text: 'Tauri and window title', link: 'tauri' },
                { text: 'Icons', link: 'icons' },
                { text: 'Configuration', link: 'configuration' },
                { text: 'Make targets', link: 'make' },
                { text: 'Workflows and releases', link: 'workflows' }
              ]
            }
          ],
          // gorfou-section:end
          '/guide/': [
            {
              text: 'Usage',
              base: '/guide/usage/',
              items: [
                { text: 'Installation', link: 'installation' },
                { text: 'Quickstart', link: 'quickstart' },
                {
                  text: 'Features',
                  collapsed: false,
                  base: '/guide/usage/features/',
                  items: [
                    { text: 'Home', link: 'home' },
                    { text: 'List', link: 'list' },
                    {
                      text: 'Settings',
                      collapsed: false,
                      items: [
                        { text: 'General', link: 'general' },
                        { text: 'Presets', link: 'presets' },
                        { text: 'Themes', link: 'themes' },
                        { text: 'Import/Export', link: 'import-export' },
                        { text: 'Sync', link: 'sync' },
                        { text: 'Notifications', link: 'notifications' },
                        { text: 'Background Tasks', link: 'background-tasks' },
                        { text: 'Logs', link: 'logs' }
                      ]
                    },
                    { text: 'About', link: 'about' }
                  ]
                }
              ]
            }
          ],
          '/contributing/': [
            {
              text: 'Contributing',
              base: '/contributing/',
              items: [
                { text: 'Introduction', link: 'index' },
                { text: 'The template', link: 'template' },
                { text: 'Local usage', link: 'local-usage' },
                { text: 'Workflow', link: 'dev-workflow' },
                { text: 'Architecture', link: 'architecture' },
                { text: 'Roadmap', link: 'roadmap' }
              ]
            }
          ]
        }
      }
    })
  )
