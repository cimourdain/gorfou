# Logs

**Settings → Logs** shows what the application's backend recorded: what it did, and what went wrong.
The logs are stored with your data, so they are **encrypted** when you set a [password](./general.md).

![The Logs page with the minimum level set to Warning: only the errors and warnings of the range are listed](../../images/logs-search.png)

## Searching

- **Search** takes a **regular expression**, case-insensitive, matched against each entry's message
  (`error|failed`, `^task`). An empty search shows every entry of the range. An expression that is not
  valid shows nothing and says so.
- **From** and **To** give the range. They default to the **last 10 minutes up to now**, worked out
  when the page opens (they don't move while it stays open); change either one to widen or move the
  window, and **Refresh** to include what was logged since.
- **Minimum level** hides the less severe entries: **Error** shows errors only, **Warning** adds warnings,
  then **Info**, **Debug** and **Trace (all)**, the default. It filters what the search found, at once.
- The newest entries come first, each with its time, its level, the part of the application that logged
  it and its message. When nothing matches, the page says so.

## Clearing

**Clear logs…** opens a dialog with two choices:

- **Delete all logs**, or
- **Delete logs older than** a date and time you choose.

**Continue** asks to confirm: deleting logs **cannot be undone**. Logging goes on while you clear, and
what is logged meanwhile is kept.

The application keeps the 20,000 most recent entries at most: older ones are dropped first.
