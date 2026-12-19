// Adapted from modeling-copilot (198b82d).
// License: PolyForm Noncommercial 1.0.0; see the root LICENSE file.
import { fbsOrigin, fbsProviderId } from './config'
import { ref } from 'vue'
import { useBearerToken } from '@/composables/useBearerToken'

// The only place that talks to the Feedbacksystem when the Fragenkatalog runs in its iframe.
// Everything else just reads the token from useBearerToken.

// Local Vite uses vite.config.ts; production uses window.AQC_CONFIG.
const hostOrigin: string | undefined = fbsOrigin
const providerId: string | undefined = fbsProviderId

const RENEW_BEFORE_MS = 60_000
const TOKEN_TIMEOUT_MS = 10_000
// Lower bound between two renewals, in case the host keeps sending a token about to expire.
const MIN_RENEW_DELAY_MS = 10_000

export const isEmbedded = window.self !== window.top
export const fbsConnectionError = ref<string | null>(null)
export const fbsTargetPath = ref('/')

let starting: Promise<string | null> | null = null
let listening = false
let connected = false
let pending: Promise<string | null> | null = null
const waiting = new Set<(token: string | null) => void>()
let renewAt = 0
let renewTimer: ReturnType<typeof setTimeout> | undefined

const post = (type: string, payload: object = {}) => {
  if (hostOrigin) window.parent.postMessage({ source: 'FBS_PROVIDER', type, payload }, hostOrigin)
}

/** Keeps the address of the host in step, so reloading or sharing it opens the same view. */
export const reportFbsRoute = (path: string) => {
  if (isEmbedded && path !== '/login' && path !== '/oauth2/callback') post('FBS_ROUTE_CHANGED', { path })
}

// Taken from the token itself, the expiresIn of the host is not always right.
export const expiresAt = (token: string) => {
  try {
    const { exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}

const nextToken = () =>
  new Promise<string | null>((resolve) => {
    const finish = (token: string | null) => {
      clearTimeout(timer)
      waiting.delete(finish)
      resolve(token)
    }
    const timer = setTimeout(() => finish(null), TOKEN_TIMEOUT_MS)
    waiting.add(finish)
  })

const receiveToken = (token: string) => {
  const { bearerToken, persistToken } = useBearerToken()
  bearerToken.value = token
  // httpClient reads the token from localStorage.
  persistToken()
  connected = true
  waiting.forEach((resolve) => resolve(token))

  clearTimeout(renewTimer)
  const exp = expiresAt(token)
  if (!exp) return
  renewAt = Math.max(Date.now() + MIN_RENEW_DELAY_MS, exp - RENEW_BEFORE_MS)
  renewTimer = setTimeout(requestFbsToken, renewAt - Date.now())
}

const onMessage = (event: MessageEvent) => {
  if (event.source !== window.parent || event.origin !== hostOrigin) return
  if (!event.data || typeof event.data !== 'object') return
  // Depending on the host's version the fields come flat or in payload.
  const data = { ...event.data, ...event.data.payload }
  switch (data.type) {
    case 'FBS_HANDSHAKE_ACK':
      requestFbsToken()
      break
    case 'FBS_AUTH_TOKEN_RESPONSE':
      if (typeof data.accessToken === 'string' && data.accessToken) receiveToken(data.accessToken)
      break
  }
}

// Timers stall while the computer sleeps, so check again when the page comes back.
const onVisible = () => {
  if (document.visibilityState === 'visible' && renewAt && Date.now() >= renewAt) requestFbsToken()
}

const start = async () => {
  fbsConnectionError.value = null
  if (!hostOrigin) {
    fbsConnectionError.value = 'The Feedbacksystem address is not configured.'
    return null
  }
  if (!listening) {
    window.addEventListener('message', onMessage)
    document.addEventListener('visibilitychange', onVisible)
    listening = true
  }
  const first = nextToken()
  const handshake = () => post('FBS_INIT_HANDSHAKE', { providerId, version: '1.0.0' })
  const retry = setInterval(handshake, 2000)
  try {
    handshake()
    const token = await first
    if (!token) fbsConnectionError.value = `No sign-in token was received from the Feedbacksystem. Open the application through ${hostOrigin}.`
    return token
  } finally {
    clearInterval(retry)
  }
}

/** Shares concurrent attempts, but permits a new handshake after failure. */
export const startFbsBridge = (): Promise<string | null> => {
  const token = useBearerToken().bearerToken.value
  if (connected && token && !fbsConnectionError.value) return Promise.resolve(token)
  return (starting ??= start().finally(() => {
    starting = null
  }))
}

/** Asks the host for a fresh token; resolves with it, or with null if the host does not answer. */
export const requestFbsToken = () => {
  if (!hostOrigin) return Promise.resolve(null)
  if (!pending) {
    pending = nextToken().finally(() => {
      pending = null
    })
    post('FBS_REQUEST_AUTH_TOKEN')
  }
  return pending
}
