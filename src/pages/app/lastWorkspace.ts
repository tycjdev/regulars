const KEY = 'regulars:lastWorkspace'

/** Remember which workspace you used last, on this device only. Storage can be blocked, so never rely on it. */
export function rememberWorkspace(id: string) {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    /* private mode or blocked storage: fine */
  }
}

export function lastWorkspace(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}
