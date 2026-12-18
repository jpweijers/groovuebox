import { describe, it, expect } from 'vitest'

import { mount } from '@vue/test-utils'
import App from '../App.vue'

describe('App', () => {
  it('mounts renders properly', () => {
    const wrapper = mount(App)
    expect(wrapper).toBeDefined()
  })

  it('has no Tools details and no BPM Calculator', () => {
    const wrapper = mount(App)
    expect(wrapper.find('details').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Tools')
    expect(wrapper.text()).not.toContain('BPM Calculator')
  })
})
