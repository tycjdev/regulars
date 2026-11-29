import { isStaleVersionError, reloadOnce } from './freshVersion'

describe('picking up a new version after a deploy', () => {
  beforeEach(() => sessionStorage.clear())

  it('recognises a missing page file from an older build, in Chrome, Firefox and Safari wording', () => {
    expect(isStaleVersionError(new TypeError('Failed to fetch dynamically imported module: https://crm.tycj.dev/assets/AppHome-CPCg402G.js'))).toBe(true)
    expect(isStaleVersionError(new TypeError('error loading dynamically imported module'))).toBe(true)
    expect(isStaleVersionError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isStaleVersionError(new Error('Network down'))).toBe(false)
  })

  it('reloads once, then not again within 30 seconds, so it can never loop', () => {
    const reload = vi.fn()
    expect(reloadOnce(reload)).toBe(true)
    expect(reloadOnce(reload)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
