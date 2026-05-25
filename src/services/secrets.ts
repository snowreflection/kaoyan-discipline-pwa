const passphraseKey = 'kaoyan-discipline-passphrase'

export const loadRememberedPassphrase = () => localStorage.getItem(passphraseKey) ?? ''

export const saveRememberedPassphrase = (passphrase: string) => {
  localStorage.setItem(passphraseKey, passphrase)
}

export const clearRememberedPassphrase = () => {
  localStorage.removeItem(passphraseKey)
}
