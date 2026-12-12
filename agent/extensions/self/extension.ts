import selfModification from 'eve/extensions/self-modification/local'

// Off, so a tunnel to the dev server can never be used to edit files on this machine
export default selfModification({ local: { enabled: false } })
