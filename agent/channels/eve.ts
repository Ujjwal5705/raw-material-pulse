import { localDev, vercelOidc } from 'eve/channels/auth'
import { eveChannel } from 'eve/channels/eve'

// Terminal and HTTP. Open on localhost, closed to strangers once deployed.
export default eveChannel({ auth: [vercelOidc(), localDev()] })
