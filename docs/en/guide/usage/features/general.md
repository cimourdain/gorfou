# General settings

**Settings → General** says where the application keeps your data, lets you move it, and lets you
protect it with a password.

![The General settings: the data folder and its path, and the password form with its warning](../../images/settings-general.png)

## The data folder

The folder's path is shown, with whether its content is encrypted, and **Open the folder** shows it in
your file manager. Presets, themes, the settings and the application's data are files in it.

### Moving it

1. **Change folder…** asks for a folder (an empty or new one).
2. **Restart and move my data** restarts the application, which copies everything to the new folder,
   checks every copy, and starts using it.
3. The old folder is **kept**, so that nothing is lost if something went wrong. **Delete the old
   folder…** removes it, after a confirmation, when you are sure.

A folder that already holds this application's data is **used as it is**: nothing in it is overwritten,
and your current data stays where it was. If the move fails (the disk is full, the folder can't be
written…) the data stays where it was, and General says why.

## The password

The password **encrypts everything the application saves**: the presets, the themes, the settings and
your data. You enter it each time the application starts.

> **This password cannot be recovered. If you forget it, your encrypted data is permanently lost.**
> There is no reset, no recovery question and no backdoor.

The warning is shown before the password is set. **Set a password** takes the password (8 characters at
least) and its confirmation; a confirmation that differs changes nothing. Once it is set, General shows
that the data is encrypted:

![The General settings once a password is set: the data is said to be encrypted, and the form changes or removes it](../../images/settings-general-encrypted.png)

- **Change the password** and **Remove the password** both ask for the current password first; a wrong
  one changes nothing. Removing it decrypts your data again.
- At every start, the application shows nothing but a password prompt until the right password is
  entered. A wrong one says so and you can try again, as often as you like.

![The password prompt shown at start, before any page](../../images/unlock-prompt.png)

### What stays readable

The password protects **what you wrote**: the content of the presets, the themes, the settings and the
titles and attributes of your elements. It does **not** hide:

- the **names** of the files and of the folder, and their sizes and dates;
- the **identifiers** of the elements and the dates they were modified, and how many there are;
- the small file that says a password is set (`security.json`), which holds no secret.

The logs are encrypted with the rest.

The mock data shipped with the application is not secret: anyone can read it in its source. Exports are
not encrypted by this password either; see [Import/Export](./import-export.md) to protect one.
