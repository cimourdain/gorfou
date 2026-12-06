# Sync

**Settings → Sync** keeps your **presets**, your **custom themes** and your **data** in step between
your computers. Each computer syncs with one copy, a file kept in a place you choose; the application
merges what changed on each side, item by item, so that nothing you did on either computer is lost.

The theme you are using and the schedules of the [background tasks](./background-tasks.md) stay on each
computer: they are not synchronized.

## Choosing where the copy is kept

Pick a **destination**, fill in what it asks for and press **Save**. **Test the connection** checks it
without changing anything, and **Sync now** syncs at once.

### SFTP (a server over SSH)

![The Sync page with an SFTP server: the server, the user name, the password, the file's password, the last sync and a version set aside](../../images/sync-sftp.png)

Give the server, its port if it is not the usual one, your user name, and the path of the file on the
server (leave it empty to use `gorfou-sync.json` in your home folder on the server). Sign in with a
**password**, or with a **private key file** (and its passphrase if it has one).

The first time, **Test the connection** shows the server's **fingerprint**: compare it with the one your
server's administrator gives you, then press **Trust this server**. The application remembers it. If the
fingerprint ever **changes**, the application refuses to connect and sends nothing, not even your
password: it may not be the same server. If you changed the server yourself, press **Trust the new key**.

### FTP and FTPS

![The Sync page with an FTP server: the encryption option is off and a warning says the password and the data travel readable](../../images/sync-ftp.png)

The connection is **encrypted (FTPS)** unless you untick **Encrypt the connection**. A plain FTP
connection shows a warning: your password and your data then travel readable on the network, so use it
only on a network you trust.

### Google Drive

![The Sync page with Google Drive: signed in, and the file's name in the Drive](../../images/sync-drive.png)

Press **Sign in to Google**: your browser opens on Google's page, where you choose the account and allow
the access. The application only asks to see **the files it creates itself** in your Drive, never the
others. Come back to the application when the page says you are signed in. **Sign out** forgets the
access (you can also remove it from your Google account's security page).

If Google refuses the access or it expires, the page asks you to sign in again; nothing is lost.

Google Drive is only offered when the application was built with its Google client; if you don't see it
in the list, it is not available in your version.

## Protecting the file

Whoever can read your server or your Drive can read the copy of your data unless it is **protected**. A
warning says so under the destination. Tick **Protect the remote file with a password** and choose a
password of at least 8 characters: the file becomes unreadable without it, and every computer that syncs
needs the same one. **It cannot be recovered**: if you forget it, the remote copy is lost (the data on
your computers is not).

## Where your passwords are kept

The passwords you enter here (the server's, the key's passphrase, the file's) and Google's access are
kept with your data, **encrypted** if you set a [password](./general.md), and **readable in the data
folder** otherwise: the page tells which. They are never exported, never written in the logs and never
shown again: a field only says that a value is set, and **Forget** removes it.

## Automatic sync

Once a destination is set, the application syncs **when it starts**, **every hour** (change it in
[Background Tasks](./background-tasks.md): the task is called Sync), and **when you quit** (it waits a
few seconds at most; what does not finish is left for the next start). It never stops you from using
the application. Tick **Pause the automatic sync** to stop all of this; **Sync now** still works.

When a sync fails because of the network, it tries again after 1, 5 and 15 minutes. A failed sync is also
announced by a notification (if you allowed them in [Notifications](./notifications.md)), once per
reason: you are not told again about the same failure.

## What happens when both sides changed

- A new item, a change and a deletion on one side reach the other.
- When the **same item changed on both computers**, the **newest change** is kept and the other version is
  **set aside**: it is listed under **Versions set aside**, where you can **Restore** it (it then counts
  as a new change) or **Forget** it.
- When an item was **deleted on one computer and changed later on the other**, it is kept.
- Before a sync changes the data on your computer, the application keeps a **copy** of it (the last five).
- If a computer's clock is far off, its dates are not trusted beyond the present moment.

A sync that fails changes nothing: neither the copy nor your computer. The remote file is only replaced
once the new one is complete, and **not at all** if another computer changed it while you were syncing:
the sync then ends with an error, and the next one starts again from both sides.

The page shows the **last sync**: when, whether it worked and why not.

A file the application did not make, one from another application, or one made by a newer version is
refused with a message.
