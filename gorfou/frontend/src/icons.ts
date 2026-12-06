/**
 * The icons of the sidebar's entries: small inline SVG components, drawn with the text's color
 * (`currentColor`) so that a theme colors them with the rest. No icon library is needed.
 *
 * Part of the template's frontend package, which a template update replaces.
 *
 * Exports `svgIcon`, the template's icons (`HomeIcon`, `ListIcon`, `SettingsIcon`, `AboutIcon`,
 * `MenuIcon`) and `DefaultIcon`, which an entry without an icon gets.
 */
import { defineComponent, h, type Component } from 'vue'

/**
 * Makes an icon component from the paths of a 24 by 24 drawing, stroked in the text's color.
 *
 * @param name - the icon's name, for the component's name.
 * @param paths - the `d` attribute of each path.
 * @returns the component, to use as `icon` of a page.
 * @example
 * const StarIcon = svgIcon('star', ['M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z'])
 */
export function svgIcon(name: string, paths: readonly string[]): Component {
  return defineComponent({
    name: `${name}-icon`,
    render: () =>
      h(
        'svg',
        {
          class: 'icon',
          viewBox: '0 0 24 24',
          width: 24,
          height: 24,
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 2,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          'aria-hidden': 'true',
          focusable: 'false'
        },
        paths.map((d) => h('path', { d }))
      )
  })
}

/** A house. */
export const HomeIcon = svgIcon('home', ['M3 11l9-8 9 8', 'M5 10v10h5v-6h4v6h5V10'])
/** A bulleted list. */
export const ListIcon = svgIcon('list', [
  'M9 6h12',
  'M9 12h12',
  'M9 18h12',
  'M4 6h.01',
  'M4 12h.01',
  'M4 18h.01'
])
/** A gear. */
export const SettingsIcon = svgIcon('settings', [
  'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'
])
/** A circled "i". */
export const AboutIcon = svgIcon('about', [
  'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  'M12 16v-4',
  'M12 8h.01'
])
/** Three bars: the sidebar's toggle. */
export const MenuIcon = svgIcon('menu', ['M4 6h16', 'M4 12h16', 'M4 18h16'])
/** A circle: what an entry without an icon gets. */
export const DefaultIcon = svgIcon('default', ['M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z'])
