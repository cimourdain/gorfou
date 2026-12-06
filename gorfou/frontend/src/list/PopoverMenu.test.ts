/**
 * Tests of the icon-triggered popover and the filter group. Exports nothing.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import FilterGroup from './FilterGroup.vue'
import PopoverMenu from './PopoverMenu.vue'
import TriStateCheckbox from './TriStateCheckbox.vue'

let attached: ReturnType<typeof mount> | null = null
afterEach(() => attached?.unmount())

/** Mounts a popover in the document, so that outside clicks reach it. */
function mountPopover(active = false) {
  attached = mount(PopoverMenu, {
    attachTo: document.body,
    props: { label: 'Filter', active },
    slots: { icon: '<i>icon</i>', default: '<p class="content">panel</p>' }
  })
  return attached
}

describe('PopoverMenu', () => {
  it('opens on a click of its button and closes on Escape or an outside click', async () => {
    const wrapper = mountPopover()
    expect(wrapper.find('.content').exists()).toBe(false)
    await wrapper.find('button').trigger('click')
    expect(wrapper.find('.content').exists()).toBe(true)
    expect(wrapper.find('button').attributes('aria-expanded')).toBe('true')

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.content').exists()).toBe(false)

    await wrapper.find('button').trigger('click')
    document.body.click()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.content').exists()).toBe(false)
  })

  it('stays open on a click inside, closes through close(), and marks itself active', async () => {
    const wrapper = mountPopover(true)
    expect(wrapper.find('button').attributes('title')).toBe('Filter (active)')
    await wrapper.find('button').trigger('click')
    await wrapper.find('.content').trigger('click')
    expect(wrapper.find('.content').exists()).toBe(true)
    ;(wrapper.vm as unknown as { close(): void }).close()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('.content').exists()).toBe(false)
  })
})

describe('FilterGroup', () => {
  it('starts open only when active, and toggles on a click', async () => {
    const closed = mount(FilterGroup, {
      props: { label: 'Owner', active: false },
      slots: { default: '<b>x</b>' }
    })
    expect(closed.find('b').exists()).toBe(false)
    await closed.find('button').trigger('click')
    expect(closed.find('b').exists()).toBe(true)
    const open = mount(FilterGroup, {
      props: { label: 'Owner', active: true },
      slots: { default: '<b>x</b>' }
    })
    expect(open.find('b').exists()).toBe(true)
  })
})

describe('TriStateCheckbox', () => {
  it('shows its state and asks the parent to cycle it', async () => {
    const wrapper = mount(TriStateCheckbox, { props: { label: 'Ada', state: 'include' } })
    expect(wrapper.text()).toContain('✓')
    expect(wrapper.attributes('aria-label')).toBe('Ada: included')
    await wrapper.trigger('click')
    expect(wrapper.emitted('cycle')).toHaveLength(1)
    await wrapper.setProps({ state: 'exclude' })
    expect(wrapper.text()).toContain('✕')
    await wrapper.setProps({ state: 'unset' })
    expect(wrapper.attributes('aria-label')).toBe('Ada: not set')
  })
})
