# Sync

The template provides Settings → Sync: the page, the merge engine, the SFTP, FTP/FTPS and Google Drive
destinations and the sync run itself. The application decides **which destinations it offers**, gives its
**Google client** and declares the **sync task**. What users see is in the
[Sync guide page](../guide/usage/features/sync.md); the decisions are in `DECISIONS.md` (section 4,
"Sync").

## What the application declares

The example is `app/backend/src/sync.rs`:

```rust
use tauri_plugin_template::sync::service::SyncConfig;

pub const SYNC: SyncConfig = SyncConfig {
    app: env!("APP_PACKAGE_NAME"), // set by app/backend/build.rs from app.identity.json
    file_name: concat!(env!("APP_PACKAGE_NAME"), "-sync.json"),
    destinations: &["sftp", "ftp", "drive"],
    google: (
        built(option_env!("GORFOU_GOOGLE_CLIENT_ID")),
        built(option_env!("GORFOU_GOOGLE_CLIENT_SECRET")),
    ),
    task: "sync",
};
```

Then three lines:

1. **Features.** `app/backend/Cargo.toml` enables the destinations on the template dependency:
   `tauri-plugin-template = { path = "…", features = ["sftp", "ftp", "drive"] }`. A destination left out
   builds none of its dependencies, and is not offered whatever `destinations` says.
2. **Start.** In the plugin's setup, after the database and the storage exist:
   `tauri_plugin_template::sync::service::start(app.app_handle(), sync::SYNC, storage.clone())`. Without
   it, the Sync section says the application offers no sync.
3. **Automatic sync.** List the template's run in the tasks:

   ```rust
   BackgroundTask {
       key: "sync",
       label: "Sync",
       description: "Brings the data in step with the remote copy (Settings → Sync).",
       run: tauri_plugin_template::sync::service::run_task,
   }
   ```

   `start` gives the task an hourly schedule when it has none, and requests a run at start once the
   data is unlocked; the host asks for a last run at exit, which waits 5 seconds at most. An application
   that lists no task has on-demand sync only (`task: ""`).

![The Sync section the template provides, set up with an SFTP server](./images/sync-settings.png)

The window code needs nothing: the Sync section is one of the template's settings sections. Hide it with
`settingsSections: { hide: ['sync'] }` (see [Pages and settings](./pages.md)).

## What is synchronized

The sync file is an export (`formatVersion` 2) holding three parts, each a set of items with a stable
identifier, a modification date and the record of its deletions:

| Part           | Holds                          | Where it lives locally                      |
| -------------- | ------------------------------ | ------------------------------------------- |
| `presets`      | the List presets               | the `presets` collection of `AppStorage`    |
| `customThemes` | the custom themes              | the `custom-themes` collection              |
| `data`         | the application's elements     | the application's `Database`                |

A new kind of synchronized data needs an identifier and a modification date from its first version, and
a recorded deletion; it is added to `COLLECTIONS` in `sync/mod.rs` (a collection) or handled like `data`.

## Adding a destination

A destination implements `sync::Destination`:

```rust
pub trait Destination: Send {
    fn test(&mut self) -> Result<(), String>;
    fn read(&mut self) -> Result<Option<Remote>, String>; // bytes + a version
    fn write(&mut self, bytes: &[u8], expected: Option<&str>) -> Result<String, String>;
}
```

`write` must replace the remote file **only once the new content is complete**, and refuse with an error
containing "changed during the sync" when the file's version is no longer `expected`. A test runs the
whole sync against a disposable local server (see `sync/ftp.rs`, `sync/sftp.rs` and `sync/drive.rs`);
none needs a server in CI. Add it to `Service::destination` and to the `offers` match in
`sync/service.rs`.

## Google Drive: the Google client

Each application uses **its own Google client**; the template ships none, and without one Google Drive
is not offered. The owner creates it by hand:

1. In the [Google Cloud console](https://console.cloud.google.com/), create a project, then
   **APIs & Services → Library → Google Drive API → Enable**.
2. **OAuth consent screen**: choose **External**, name the application, add your support address, and
   add the scope `…/auth/drive.file` (access to the files the application creates). While the project
   stays in **Testing**, only the test users you list can sign in, and Google expires their access after
   7 days.
3. To let anyone sign in, **publish** the application. `drive.file` is not a sensitive scope, so it
   needs no security assessment, but Google asks for a **privacy policy** and a verified **home page**
   and may review the consent screen's information before lifting the "unverified" warning.
4. **Credentials → Create credentials → OAuth client ID → Desktop app.** Copy the **client ID** and
   the **client secret** (for an installed application, it is not confidential).
5. Build with `GORFOU_GOOGLE_CLIENT_ID` and `GORFOU_GOOGLE_CLIENT_SECRET` set in the environment (in a
   workflow, from repository secrets that you name; the template's workflows don't set them).
   `app/backend/build.rs` rebuilds when they change.

The sign-in opens the system browser on Google, and Google redirects to a one-time page on
`http://127.0.0.1:<random port>` that the application listens on for up to five minutes. The request
carries a PKCE challenge and a state, which the redirect must return.

## What stays readable

The sync file is only unreadable on the server when the user protects it with a password
(`seal_with_password`, the same as protected exports). Otherwise it holds the presets, the themes and the
elements in clear. The password of the server, the key's passphrase, the file's password and the Google
refresh token are in the `sync-secrets` item: encrypted with the application's password when there is
one, readable in the data folder otherwise (see [Encryption and the data folder](./encryption.md)).
