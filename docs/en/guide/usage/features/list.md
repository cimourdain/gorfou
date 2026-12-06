# List

The List screen shows your elements, one row each, with their attributes. This page grows as the
screen does; for now it covers searching.

Will cover next: filtering, sorting, changing the view and multi-selecting list elements.

## Search

Type in the **Search** field to narrow the list as you type. The text is a regular expression,
matched without regard to case against the name and the owner: `^b|notes` keeps the elements whose
name starts with a "b", or whose name or owner contains "notes". An invalid expression is flagged
under the field and shows no element.

![The List screen with the search "^b|notes": three elements remain](../../images/list-search.png)

The search is part of the screen's address, so copying it restores the same search.
