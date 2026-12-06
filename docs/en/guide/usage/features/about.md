# About

**About** (the last icon of the sidebar) tells you what the application is, which version you have, and
whether a newer one is out.

![The About page: the icon, the name and the version, the links, and the changelog of two newer releases](../../images/about.png)

## The application

The page shows the application's **icon, name, description and version**, its **author** and its
**license**, and three links that open in your browser: its **repository**, its **releases** and its
**documentation**.

## Updates

The application **checks for a newer release when it starts**, and again **every six hours** while it
stays open. It does so quietly: when you are offline or the check fails, nothing is shown. While a newer
release is known, an **Update** tag follows **About** in the sidebar (a dot while the sidebar is
collapsed), and the page lists it.

**Check for updates** checks at once, and tells you the result right there: you have the latest version,
a newer one was found, or why the check failed.

### What changed

When a newer release is known, the page lists **every release newer than yours**, newest first, each with
its notes. If you are several versions behind, you see everything that changed, not only the last release.

### Installing

- Where the application can replace itself (an installed Windows application, a Linux AppImage or a
  macOS application in a folder you can write to), **Update and restart** downloads the update, checks
  its signature, installs it and restarts the application. Your settings and data are kept.
- Elsewhere, **See the release** opens the release's page in your browser, where you download the new
  version yourself. This is the case on Android, with the Windows portable version, and with a build run
  from its source.
