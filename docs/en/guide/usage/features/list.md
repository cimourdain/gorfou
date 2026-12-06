# List

The List screen shows your elements, one row each, with their attributes. This page grows as the
screen does; for now it covers searching.

Will cover next: filtering, sorting and multi-selecting list elements.

## Search

Type in the **Search** field to narrow the list as you type. The text is a regular expression,
matched without regard to case against the name and the owner: `^b|notes` keeps the elements whose
name starts with a "b", or whose name or owner contains "notes". An invalid expression is flagged
under the field and shows no element.

![The List screen with the search "^b|notes": three elements remain](../../images/list-search.png)

The search is part of the screen's address, so copying it restores the same search.

## View

The **Grid** and **List** buttons switch the same elements between cards and a table with one row
per element. The **View** menu lists every attribute with a checkbox: untick one to hide it from the
cards and from the table; the name is always shown.

![The List screen as a grid of cards, with the View menu open and every attribute ticked](../../images/list-view-grid.png)

![The same elements as a table with only Owner and Size ticked in the View menu](../../images/list-view-table.png)

The layout and the shown attributes are part of the screen's address too.
