export function writer(version: number, write: (version: number, text: string) => Promise<number>) {
  let tail = Promise.resolve()
  let latest = ''
  return {
    push(text: string) {
      latest = text
      tail = tail.then(async () => {
        version = await write(version, text)
      })
      return tail
    },
    retry() {
      tail = tail.catch(async (reason) => {
        if (String(reason).includes('Workspace changed')) throw reason
        version = await write(version, latest)
      })
      return tail
    },
    async drain() {
      let current
      do {
        current = tail
        await current
      } while (current !== tail)
    },
  }
}
