import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'

// The full suite runs ~40 files at once, so a page's first render can take longer than the default 1 s wait.
// A slower wait only matters when a test is about to fail anyway; passing tests finish as fast as before.
configure({ asyncUtilTimeout: 4000 })
