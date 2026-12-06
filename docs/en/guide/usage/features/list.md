# List

The List screen shows your elements with their pictures and attributes. This page covers searching, the layout,
sorting, filtering, selecting elements to run actions on, and presets.

## Search

Under the title, one row holds the controls in three columns: on the left the **Search** field, then
(when the screen offers actions) the selection controls described below, and on the right the icon
buttons **Filter** (a funnel), **Sort** (two arrows), **View** (an eye), **Reset** (a broom) and
**Save preset** (a floppy disk). Each of Filter, Sort, View and Save preset opens a small panel under
its button, which closes when you click elsewhere or press Escape.

Type in the **Search** field to narrow the list as you type. The text is a regular expression,
matched without regard to case against the name: `^b|notes` keeps the elements whose name starts
with a "b" or contains "notes". An invalid expression is flagged under the field and shows no
element.

The button before the field (a magnifying glass, or a person) switches the **search mode**: by name
(the default) or by owner. The tooltip and the field's placeholder say which one is active, and
the mode is kept in the address like the text.

![The List screen with the search "^b|notes": the elements whose name matches](../../images/list-search.png)

![The List screen searching by owner with the person button: "^ada" keeps Ada Example's elements](../../images/list-search-owner.png)

The search is part of the screen's address, so copying it restores the same search.

## Pictures and buttons

Each element is a card with a portrait cover when it has a picture; an element without picture shows
an empty space where the cover would be, so the titles line up. The **Thumbnails** entry of the View menu
shows or hides the pictures. Some elements have one picture, some several, some none. With several, the arrows on
the left and the right of the picture show the previous and the next one, and a counter such as `2/3`
says which one is shown. The table view shows only the first picture, small and without arrows. Each element has two buttons, **Details** and **Archive** (placeholders: they only log,
and **Archive** says it skipped an element that is already archived), and the note under the
toolbar says what they did.

![The List screen's cards with their pictures, tags and buttons](../../images/list-images.png)

## Tags

The size of an element shows as a small tag such as `12.3Mb`, and the archived flag shows as an
`archived` tag only for the elements that are archived.

## View

In the **View** panel, **Mode** switches the same elements between **Grid** (cards) and **List** (a
table with one row per element), and **Fields** lists every attribute with a checkbox: untick one
to hide it from the cards and from the table; the name is always shown.

![The List screen as a grid of cards, with the View menu open and every attribute ticked](../../images/list-view-grid.png)

![The same elements as a table with only Owner and Size ticked in the View menu](../../images/list-view-table.png)

The layout and the shown attributes are part of the screen's address too.

## Sort

The **Sort** panel lists the fields you can sort by. Tick one to use it; the button next to it
flips its direction (worded for the field: A to Z, Low to high, Oldest first, No first), and the
↑ and ↓ buttons move it earlier or later in the order. The first field decides the order, the next
ones only settle ties between elements equal on the earlier ones. Elements without a value for a
field come last. The order starts as the name, A to Z.

![The List screen sorted by owner then by size, high to low, with the Sort menu open](../../images/list-sort.png)

The order is part of the screen's address as well.

## Filters

The **Filter** panel has one collapsible section per filter; a section with something set is open and
its title is highlighted. For a field with a few values (owner, archived), each value is a box that
you click to **include** it (✓), again to **exclude** it (✕) and a third time to clear it. Within a section, an element stays when it has at least one included value and no
excluded one. For a number or a date (size, creation date), type a **Min** and/or a **Max**, both
included. An element must pass every section that has something set. The Filter button is
highlighted while any filter is set, and **Clear filters** removes them all.

![The Filter popover: Ada Example and Grace Sample included, and a minimum size of 2](../../images/list-filter.png)

The filters apply after the search and before the sort, and are part of the screen's address.

## Multi-selection and actions

When the application offers actions on elements, each card and each table row has a checkbox.
**Select all** selects every element currently shown and becomes **Unselect all** as soon as one is
selected; in the table, the checkbox of the header does the same and shows a dash while only some
rows are selected. An element that a search or a filter hides is no longer selected, and switching
between Grid and List clears the selection.

With a selection, the bar under the header shows how many elements are selected, a menu of actions and a **Run**
button. After a run, a note under the bar says it is done, or which elements the action skipped
or failed on, and why.

![Two elements selected in the table, and the note after running the placeholder action](../../images/list-actions.png)

The example action only logs how many elements are selected: it changes nothing.

## Presets

A preset is a name for a whole arrangement of the List screen: its search, filters, sort, layout and
shown attributes.

- **Save:** on the List screen, open the floppy-disk panel, type a name and press **Save**.
  Saving under a name that already exists replaces that preset. The preset appears under **List**
  in the menu (while it is expanded) and survives restarts.
- **Open:** choose it in the menu. Its own screen, titled with its name, opens with the preset's
  arrangement. What you change there is not saved unless you update the preset, and the List
  screen keeps its own arrangement, whatever you did in a preset.
- **Update and delete:** on a preset's screen only, the floppy-disk button updates the preset with the
  current arrangement and the bin button opens a confirmation panel to delete it. A deleted preset
  disappears from the menu, and cannot be restored.
- **Reset:** on the List screen only, the broom button (**Reset**) clears the search and the filters and puts
  back the default sort, layout and attributes.

![The List screen with the menu showing two presets, and the name of a new preset being typed](../../images/list-presets-save.png)

![The screen of the preset "Ada by size", with the update and delete buttons](../../images/list-presets-page.png)
