# Import/Export

**Settings → Import/Export** moves your presets, themes, settings and data between installs, or backs
them up, as a JSON file.

![Settings, Import/Export: the export options, and an import file read with what it holds](../../images/settings-import-export.png)

## Export

Tick what to include, all on by default, then click **Export settings…** and choose where to save:

- **Include presets**: the List presets.
- **Include custom themes**: the themes you created (the included themes are never exported: they come
  with the application).
- **Include settings**: the theme in use.
- **Include data**: the elements the application holds, with their deletion records.

The file is named `<package-name>-settings-<date>-<time>.json`, so that repeated exports don't overwrite
each other. It holds no password nor secret, and nothing that belongs to this computer, such as the
folder where the data is kept.

### Protect an export with a password

**Protect with a password** (off by default) encrypts the file with a password you choose for it,
twice. It is **not** the application's password, and it is kept nowhere: the file alone and this
password are enough to open it on another computer, and **without the password it can't be opened or
recovered**.

![The export options with "Protect with a password" ticked: a password and its confirmation](../../images/settings-import-export-protect.png)

When your data is encrypted in the application and you export without a password, the page warns that
the file will be readable by anyone who gets it.

## Import

**Choose a file…** reads the file and shows what it holds, for instance "2 preset(s)" and "12
element(s)": **nothing changes yet**. Untick the parts you don't want, then **Import and replace**
replaces the current content of the checked parts with the file's. The presets and the themes follow at
once in the sidebar and the other screens.

A file protected by a password asks for it before showing what it holds; a wrong password says so and
you can try again. A protected file that was damaged or altered is refused whole.

A file that is not valid JSON, is not an export of this application, is of an unknown format version or
has an invalid part is refused whole, with the reason shown, and nothing is changed. The data is checked
against the application's structure before anything is replaced, and an import that fails halfway puts
back what it changed.
