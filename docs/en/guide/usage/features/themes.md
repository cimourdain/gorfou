# Themes

**Settings → Themes** changes how the application looks. It shows a gallery with one tile per theme,
each previewed on small mock pages (Home, List and Settings, with made-up data): click a tile and the
theme applies at once, and it is remembered the next time you start the application.

![Settings, Themes: the gallery of themes, each shown on three mock pages, Catppuccin Frappé in use](../../images/themes-gallery.png)

The application comes with twelve themes, in this order: Catppuccin Frappé (the default, used when
no choice was saved), Catppuccin Latte, Catppuccin Macchiato, Catppuccin Mocha, Nord Snow Storm,
Nord Frost, Nord Aurora, Gruvbox Material dark, Gruvbox Material light, Tokyo Night, Tokyo Night
Storm and Tokyo Night Light. Themes of the application itself, then the ones you create, follow.

![The Latte theme applied to the List screen](../../images/themes-latte.png)

![The Nord Frost theme applied to the Home screen](../../images/themes-nord-frost.png)

## Creating a theme

**Create a theme** opens a form that starts from the theme in use. Give it a name, choose its color
scheme (light or dark, which sets how the browser's own controls look) and change the colors; the
preview below follows every change.

- **Basic** shows one field per color, with a color picker when the value is a `#rrggbb` color.
- **Advanced** shows the same values as text, one `--token: value;` per line, with a collapsible list
  of the available variables. An invalid line is reported under the text, and the rest of what you
  typed is kept.
- Switching between the modes keeps what you set.

**Create the theme** saves it, applies it and lists it after the other themes.

![The form to create a theme: its name, color scheme, a color per token and the live preview](../../images/themes-editor.png)

## Deleting a theme

A theme you created has a **Delete** button on its tile; the included themes don't. Deleting the theme
in use brings back Catppuccin Frappé.
